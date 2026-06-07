# routes.py
from datetime import date, datetime
from decimal import Decimal
from typing import List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Path, Query, UploadFile, status
from fastapi.responses import StreamingResponse
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

import Models
import schemas
from database import get_db
from file_storage import StorageError, storage, validate_pdf
from services import (
    AuthService,
    PricingService,
    ScoreService,
    compute_repair_status,
    get_current_user,
    require_admin,
)

router = APIRouter()

UPLOADER_CREDIT_RATE = Decimal("0.7")  # uploader earns 70% of each sale (Decimal — avoids float×Decimal errors)


# ════════════════════════════════════════════════════════════════════════════════
# Auth routes
# ════════════════════════════════════════════════════════════════════════════════

@router.post(
    "/api/auth/register",
    response_model=schemas.UserResponse,
    status_code=status.HTTP_201_CREATED,
    tags=["auth"],
)
def register_user(user: schemas.UserCreate, db: Session = Depends(get_db)):
    existing = db.query(Models.User).filter(Models.User.email == user.email).first()
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")

    new_user = Models.User(
        email=user.email,
        password_hash=AuthService.get_password_hash(user.password),
        full_name=user.full_name,
    )
    try:
        db.add(new_user)
        db.commit()
        db.refresh(new_user)
        return new_user
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=400, detail="Database error occurred")


@router.post("/api/auth/login", response_model=schemas.Token, tags=["auth"])
def login(form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    user = db.query(Models.User).filter(Models.User.email == form_data.username).first()
    if not user or not AuthService.verify_password(form_data.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    access_token = AuthService.create_access_token(data={"sub": str(user.id)})
    return {"access_token": access_token, "token_type": "bearer"}


@router.get("/api/auth/me", response_model=schemas.UserResponse, tags=["auth"])
def get_me(current_user: Models.User = Depends(get_current_user)):
    return current_user


# ════════════════════════════════════════════════════════════════════════════════
# Vehicle routes
# ════════════════════════════════════════════════════════════════════════════════

@router.get(
    "/api/vehicles/{license_plate}",
    response_model=schemas.VehicleSearchResponse,
    tags=["vehicles"],
)
def search_vehicle_preview(
    license_plate: str = Path(..., pattern="^[A-Za-z0-9-]+$", min_length=2, max_length=20),
    db: Session = Depends(get_db),
):
    vehicle = (
        db.query(Models.Vehicle)
        .filter(Models.Vehicle.license_plate == license_plate.upper())
        .first()
    )
    if not vehicle:
        raise HTTPException(status_code=404, detail="Vehicle not found")

    active_reports = (
        db.query(Models.InspectionReport)
        .filter(
            Models.InspectionReport.vehicle_id == vehicle.id,
            Models.InspectionReport.status == Models.ReportStatus.active,
        )
        .all()
    )

    previews = []
    for report in active_reports:
        dynamic_price = PricingService.calculate_dynamic_price(
            base_price=report.base_price,
            inspection_date=report.inspection_date,
        )
        previews.append(
            schemas.ReportPreview(
                id=report.id,
                inspection_date=report.inspection_date,
                score=report.score,
                current_price=dynamic_price,
                repair_status=compute_repair_status(report),
            )
        )

    return schemas.VehicleSearchResponse(vehicle=vehicle, reports=previews)


# ════════════════════════════════════════════════════════════════════════════════
# Report routes
# ════════════════════════════════════════════════════════════════════════════════

@router.post(
    "/api/reports",
    response_model=schemas.ReportResponse,
    status_code=status.HTTP_201_CREATED,
    tags=["reports"],
)
def upload_report(
    license_plate: str = Form(..., min_length=2, max_length=20),
    inspection_date: date = Form(...),
    findings: str = Form(..., min_length=10),
    base_price: Decimal = Form(..., gt=0),
    make: Optional[str] = Form(None),
    model: Optional[str] = Form(None),
    year: Optional[int] = Form(None),
    file: Optional[UploadFile] = File(None),
    db: Session = Depends(get_db),
    current_user: Models.User = Depends(get_current_user),
):
    # Validate and store the PDF (if provided) before touching the DB.
    file_key = None
    if file is not None:
        data = file.file.read()
        try:
            validate_pdf(data, file.content_type)
            file_key = storage.save(data)
        except StorageError as exc:
            raise HTTPException(status_code=400, detail=str(exc))

    plate = license_plate.upper()
    vehicle = db.query(Models.Vehicle).filter(Models.Vehicle.license_plate == plate).first()
    if not vehicle:
        vehicle = Models.Vehicle(license_plate=plate, make=make, model=model, year=year)
        db.add(vehicle)
        db.flush()

    report = Models.InspectionReport(
        vehicle_id=vehicle.id,
        uploader_id=current_user.id,
        inspection_date=inspection_date,
        findings=findings,
        score=ScoreService.calculate_score(findings),
        base_price=base_price,
        status=Models.ReportStatus.active,
        file_key=file_key,
    )
    db.add(report)
    db.commit()
    db.refresh(report)

    current_price = PricingService.calculate_dynamic_price(report.base_price, report.inspection_date)
    return _build_report_response(report, current_price)


# NOTE: must be declared BEFORE "/api/reports/{report_id}" — otherwise FastAPI
# matches "mine" against the {report_id:int} route and returns a 422.
@router.get("/api/reports/mine", response_model=List[schemas.MyReportItem], tags=["reports"])
def my_reports(
    db: Session = Depends(get_db),
    current_user: Models.User = Depends(get_current_user),
):
    """All reports uploaded by the current user (any status), newest first."""
    reports = (
        db.query(Models.InspectionReport)
        .filter(Models.InspectionReport.uploader_id == current_user.id)
        .order_by(Models.InspectionReport.created_at.desc())
        .all()
    )
    items = []
    for r in reports:
        price = PricingService.calculate_dynamic_price(r.base_price, r.inspection_date)
        items.append(
            schemas.MyReportItem(
                id=r.id,
                license_plate=r.vehicle.license_plate,
                make=r.vehicle.make,
                model=r.vehicle.model,
                year=r.vehicle.year,
                inspection_date=r.inspection_date,
                score=r.score,
                current_price=price,
                status=r.status.value,
                has_file=bool(r.file_key),
                repair_status=compute_repair_status(r),
                created_at=r.created_at,
            )
        )
    return items


@router.get("/api/reports/{report_id}", response_model=schemas.ReportResponse, tags=["reports"])
def get_report(
    report_id: int,
    db: Session = Depends(get_db),
    current_user: Models.User = Depends(get_current_user),
):
    report = db.query(Models.InspectionReport).filter(Models.InspectionReport.id == report_id).first()
    if not report or report.status == Models.ReportStatus.disabled:
        raise HTTPException(status_code=404, detail="Report not found")

    is_uploader = report.uploader_id == current_user.id
    is_admin = current_user.role == Models.UserRole.admin
    has_purchased = (
        db.query(Models.Purchase)
        .filter(
            Models.Purchase.report_id == report_id,
            Models.Purchase.buyer_id == current_user.id,
        )
        .first()
        is not None
    )

    if not (is_uploader or is_admin or has_purchased):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Purchase this report to view full details",
        )

    current_price = PricingService.calculate_dynamic_price(report.base_price, report.inspection_date)
    return _build_report_response(report, current_price)


@router.delete("/api/reports/{report_id}", status_code=status.HTTP_204_NO_CONTENT, tags=["reports"])
def delete_report(
    report_id: int,
    db: Session = Depends(get_db),
    current_user: Models.User = Depends(get_current_user),
):
    report = db.query(Models.InspectionReport).filter(Models.InspectionReport.id == report_id).first()
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")

    is_owner = report.uploader_id == current_user.id
    is_admin = current_user.role == Models.UserRole.admin
    if not (is_owner or is_admin):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized")

    report.status = Models.ReportStatus.disabled
    db.commit()


@router.put("/api/reports/{report_id}", response_model=schemas.ReportResponse, tags=["reports"])
def update_report(
    report_id: int,
    payload: schemas.ReportUpdate,
    db: Session = Depends(get_db),
    current_user: Models.User = Depends(get_current_user),
):
    """Edit a report's findings, price and date (owner or admin). Score is recomputed."""
    report = db.query(Models.InspectionReport).filter(Models.InspectionReport.id == report_id).first()
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")

    is_owner = report.uploader_id == current_user.id
    is_admin = current_user.role == Models.UserRole.admin
    if not (is_owner or is_admin):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized")

    report.findings = payload.findings
    report.base_price = payload.base_price
    report.inspection_date = payload.inspection_date
    report.score = ScoreService.calculate_score(payload.findings)
    db.commit()
    db.refresh(report)

    current_price = PricingService.calculate_dynamic_price(report.base_price, report.inspection_date)
    return _build_report_response(report, current_price)


@router.get("/api/reports/{report_id}/file", tags=["reports"])
def download_report_file(
    report_id: int,
    db: Session = Depends(get_db),
    current_user: Models.User = Depends(get_current_user),
):
    report = db.query(Models.InspectionReport).filter(Models.InspectionReport.id == report_id).first()
    if not report or report.status == Models.ReportStatus.disabled:
        raise HTTPException(status_code=404, detail="Report not found")

    # Same gate as the full report — the PDF is paid content, never part of the preview.
    is_uploader = report.uploader_id == current_user.id
    is_admin = current_user.role == Models.UserRole.admin
    has_purchased = (
        db.query(Models.Purchase)
        .filter(
            Models.Purchase.report_id == report_id,
            Models.Purchase.buyer_id == current_user.id,
        )
        .first()
        is not None
    )
    if not (is_uploader or is_admin or has_purchased):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Purchase this report to download the PDF",
        )

    if not report.file_key:
        raise HTTPException(status_code=404, detail="No PDF attached to this report")

    try:
        stream = storage.open(report.file_key)
    except StorageError:
        raise HTTPException(status_code=404, detail="File not found")

    return StreamingResponse(
        stream,
        media_type="application/pdf",
        headers={"Content-Disposition": f'inline; filename="report_{report_id}.pdf"'},
    )


@router.get("/api/reports/{report_id}/score", response_model=schemas.ScoreResponse, tags=["reports"])
def get_report_score(report_id: int, db: Session = Depends(get_db)):
    report = db.query(Models.InspectionReport).filter(
        Models.InspectionReport.id == report_id,
        Models.InspectionReport.status == Models.ReportStatus.active,
    ).first()
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")

    if report.score is None:
        report.score = ScoreService.calculate_score(report.findings)
        db.commit()

    return schemas.ScoreResponse(report_id=report.id, score=report.score)


@router.get(
    "/api/reports/{report_id}/repairs",
    response_model=List[schemas.RepairProofResponse],
    tags=["reports"],
)
def list_report_repairs(
    report_id: int,
    db: Session = Depends(get_db),
    current_user: Models.User = Depends(get_current_user),
):
    """Repair proofs attached to a report (visible to any logged-in user)."""
    proofs = (
        db.query(Models.RepairProof)
        .filter(Models.RepairProof.report_id == report_id)
        .order_by(Models.RepairProof.created_at.desc())
        .all()
    )
    return [_build_repair_response(p) for p in proofs]


# ════════════════════════════════════════════════════════════════════════════════
# Repair-proof routes  (vehicle owner proves faults were fixed)
# ════════════════════════════════════════════════════════════════════════════════

@router.post(
    "/api/repairs",
    response_model=schemas.RepairProofResponse,
    status_code=status.HTTP_201_CREATED,
    tags=["repairs"],
)
def submit_repair(
    report_id: int = Form(...),
    license_plate: str = Form(..., min_length=2, max_length=20),
    national_id: str = Form(..., min_length=5, max_length=20),
    description: Optional[str] = Form(None),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: Models.User = Depends(get_current_user),
):
    """A logged-in vehicle owner uploads proof that a report's faults were repaired."""
    report = (
        db.query(Models.InspectionReport)
        .filter(
            Models.InspectionReport.id == report_id,
            Models.InspectionReport.status == Models.ReportStatus.active,
        )
        .first()
    )
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")

    # Lightweight ownership check: the plate entered must match the report's vehicle.
    if report.vehicle.license_plate != license_plate.strip().upper():
        raise HTTPException(
            status_code=400,
            detail="License plate does not match this report's vehicle",
        )

    data = file.file.read()
    try:
        validate_pdf(data, file.content_type)
        file_key = storage.save(data)
    except StorageError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    proof = Models.RepairProof(
        report_id=report.id,
        submitter_id=current_user.id,
        # ת.ז is stored only as a salted one-way hash — never in plain text.
        owner_id_hash=AuthService.get_password_hash(national_id.strip()),
        license_plate=license_plate.strip().upper(),
        file_key=file_key,
        description=description,
        status=Models.RepairStatus.pending,
    )
    db.add(proof)
    db.commit()
    db.refresh(proof)
    return _build_repair_response(proof)


@router.get("/api/repairs/{repair_id}/file", tags=["repairs"])
def download_repair_file(
    repair_id: int,
    db: Session = Depends(get_db),
    current_user: Models.User = Depends(get_current_user),
):
    """Stream a repair-proof document. Available to any logged-in user."""
    proof = db.query(Models.RepairProof).filter(Models.RepairProof.id == repair_id).first()
    if not proof:
        raise HTTPException(status_code=404, detail="Repair proof not found")

    try:
        stream = storage.open(proof.file_key)
    except StorageError:
        raise HTTPException(status_code=404, detail="File not found")

    return StreamingResponse(
        stream,
        media_type="application/pdf",
        headers={"Content-Disposition": f'inline; filename="repair_{repair_id}.pdf"'},
    )


# ════════════════════════════════════════════════════════════════════════════════
# Purchase routes
# ════════════════════════════════════════════════════════════════════════════════

@router.post(
    "/api/purchases",
    response_model=schemas.PurchaseResponse,
    status_code=status.HTTP_201_CREATED,
    tags=["purchases"],
)
def purchase_report(
    report_id: int,
    db: Session = Depends(get_db),
    current_user: Models.User = Depends(get_current_user),
):
    report = db.query(Models.InspectionReport).filter(
        Models.InspectionReport.id == report_id,
        Models.InspectionReport.status == Models.ReportStatus.active,
    ).first()
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")

    if report.uploader_id == current_user.id:
        raise HTTPException(status_code=400, detail="Cannot purchase your own report")

    existing = (
        db.query(Models.Purchase)
        .filter(
            Models.Purchase.report_id == report_id,
            Models.Purchase.buyer_id == current_user.id,
        )
        .first()
    )
    if existing:
        raise HTTPException(status_code=400, detail="Already purchased")

    amount_paid = PricingService.calculate_dynamic_price(report.base_price, report.inspection_date)
    uploader_credit = (amount_paid * UPLOADER_CREDIT_RATE).quantize(amount_paid)

    purchase = Models.Purchase(
        report_id=report_id,
        buyer_id=current_user.id,
        amount_paid=amount_paid,
        uploader_credit=uploader_credit,
    )
    db.add(purchase)

    # Credit the uploader
    uploader = db.query(Models.User).filter(Models.User.id == report.uploader_id).first()
    if uploader:
        uploader.credit_balance += uploader_credit

    db.commit()
    db.refresh(purchase)
    return purchase


@router.get(
    "/api/purchases/history",
    response_model=List[schemas.PurchaseResponse],
    tags=["purchases"],
)
def purchase_history(
    db: Session = Depends(get_db),
    current_user: Models.User = Depends(get_current_user),
):
    purchases = (
        db.query(Models.Purchase)
        .filter(Models.Purchase.buyer_id == current_user.id)
        .order_by(Models.Purchase.purchased_at.desc())
        .all()
    )
    return purchases


# ════════════════════════════════════════════════════════════════════════════════
# Admin routes
# ════════════════════════════════════════════════════════════════════════════════

@router.get(
    "/api/admin/reports",
    response_model=List[schemas.ReportResponse],
    tags=["admin"],
)
def admin_list_reports(
    db: Session = Depends(get_db),
    _: Models.User = Depends(require_admin),
):
    reports = db.query(Models.InspectionReport).all()
    result = []
    for r in reports:
        price = PricingService.calculate_dynamic_price(r.base_price, r.inspection_date)
        result.append(_build_report_response(r, price))
    return result


@router.put(
    "/api/admin/reports/{report_id}",
    response_model=schemas.ReportResponse,
    tags=["admin"],
)
def admin_update_report_status(
    report_id: int,
    payload: schemas.ReportStatusUpdate,
    db: Session = Depends(get_db),
    _: Models.User = Depends(require_admin),
):
    report = db.query(Models.InspectionReport).filter(Models.InspectionReport.id == report_id).first()
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")
    report.status = Models.ReportStatus(payload.status)
    db.commit()
    db.refresh(report)
    price = PricingService.calculate_dynamic_price(report.base_price, report.inspection_date)
    return _build_report_response(report, price)


@router.get(
    "/api/admin/users",
    response_model=List[schemas.UserResponse],
    tags=["admin"],
)
def admin_list_users(
    db: Session = Depends(get_db),
    _: Models.User = Depends(require_admin),
):
    return db.query(Models.User).all()


@router.get(
    "/api/admin/repairs",
    response_model=List[schemas.RepairProofResponse],
    tags=["admin"],
)
def admin_list_repairs(
    status_filter: Optional[str] = Query(None, alias="status"),
    db: Session = Depends(get_db),
    _: Models.User = Depends(require_admin),
):
    """List repair-proof submissions, newest first. Optional ?status= filter."""
    query = db.query(Models.RepairProof)
    if status_filter:
        try:
            wanted = Models.RepairStatus(status_filter)
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid status filter")
        query = query.filter(Models.RepairProof.status == wanted)
    proofs = query.order_by(Models.RepairProof.created_at.desc()).all()
    return [_build_repair_response(p) for p in proofs]


@router.put(
    "/api/admin/repairs/{repair_id}",
    response_model=schemas.RepairProofResponse,
    tags=["admin"],
)
def admin_review_repair(
    repair_id: int,
    payload: schemas.RepairReviewRequest,
    db: Session = Depends(get_db),
    admin: Models.User = Depends(require_admin),
):
    """Approve or reject a repair proof. Approval turns the report's badge green."""
    proof = db.query(Models.RepairProof).filter(Models.RepairProof.id == repair_id).first()
    if not proof:
        raise HTTPException(status_code=404, detail="Repair proof not found")

    proof.status = Models.RepairStatus(payload.status)
    proof.reviewer_id = admin.id
    proof.reviewed_at = datetime.utcnow()
    db.commit()
    db.refresh(proof)
    return _build_repair_response(proof)


# ════════════════════════════════════════════════════════════════════════════════
# Helpers
# ════════════════════════════════════════════════════════════════════════════════

def _build_report_response(report: Models.InspectionReport, current_price) -> schemas.ReportResponse:
    return schemas.ReportResponse(
        id=report.id,
        vehicle_id=report.vehicle_id,
        uploader_id=report.uploader_id,
        inspection_date=report.inspection_date,
        findings=report.findings,
        score=report.score,
        base_price=report.base_price,
        current_price=current_price,
        status=report.status.value,
        has_file=bool(report.file_key),
        repair_status=compute_repair_status(report),
        created_at=report.created_at,
    )


def _build_repair_response(proof: Models.RepairProof) -> schemas.RepairProofResponse:
    return schemas.RepairProofResponse(
        id=proof.id,
        report_id=proof.report_id,
        license_plate=proof.license_plate,
        description=proof.description,
        status=proof.status.value,
        created_at=proof.created_at,
        reviewed_at=proof.reviewed_at,
    )
