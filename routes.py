# routes.py
from typing import List

from fastapi import APIRouter, Depends, HTTPException, Path, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

import Models
import schemas
from database import get_db
from services import AuthService, PricingService, ScoreService, get_current_user, require_admin

router = APIRouter()

UPLOADER_CREDIT_RATE = 0.7  # uploader earns 70% of each sale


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
    payload: schemas.ReportCreate,
    db: Session = Depends(get_db),
    current_user: Models.User = Depends(get_current_user),
):
    # Get or create vehicle by license plate
    plate = payload.license_plate.upper()
    vehicle = db.query(Models.Vehicle).filter(Models.Vehicle.license_plate == plate).first()
    if not vehicle:
        vehicle = Models.Vehicle(
            license_plate=plate,
            make=payload.make,
            model=payload.model,
            year=payload.year,
        )
        db.add(vehicle)
        db.flush()

    score = ScoreService.calculate_score(payload.findings)

    report = Models.InspectionReport(
        vehicle_id=vehicle.id,
        uploader_id=current_user.id,
        inspection_date=payload.inspection_date,
        findings=payload.findings,
        score=score,
        base_price=payload.base_price,
        status=Models.ReportStatus.active,
    )
    db.add(report)
    db.commit()
    db.refresh(report)

    current_price = PricingService.calculate_dynamic_price(report.base_price, report.inspection_date)
    return _build_report_response(report, current_price)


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
        created_at=report.created_at,
    )
