# routes.py
from fastapi import APIRouter, Depends, HTTPException, Path
from sqlalchemy.orm import Session
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

import Models
import schemas
from services import AuthService


# These imports assume your files are named models.py, schemas.py, services.py
import Models
import schemas
from services import PricingService

# Placeholder for your database dependency injection
from database import get_db 

router = APIRouter()

@router.get("/api/vehicles/{license_plate}", response_model=schemas.VehicleSearchResponse)
def search_vehicle_preview(
    # Validation: Only alphanumeric characters allowed, 5 to 10 chars long
    license_plate: str = Path(..., pattern="^[A-Za-z0-9]+$", min_length=5, max_length=10),
    db: Session = Depends(get_db)
):
    # 1. Fetch the vehicle from the database
    vehicle = db.query(Models.Vehicle).filter(Models.Vehicle.license_plate == license_plate).first()
    
    # Edge Case A: Vehicle not found
    if not vehicle:
        raise HTTPException(status_code=404, detail="Vehicle not found")
    
    # 2. Fetch ONLY active reports for this vehicle
    active_reports = db.query(Models.InspectionReport).filter(
        Models.InspectionReport.vehicle_id == vehicle.id,
        Models.InspectionReport.status == Models.ReportStatus.active
    ).all()
    
    # Edge Case B: Vehicle found, but no active reports (handled implicitly)
    # The list will be empty [], and the loop below will just be skipped.

    # 3. Process reports and calculate dynamic pricing
    report_previews = []
    for report in active_reports:
        # Call the separated business logic
        dynamic_price = PricingService.calculate_dynamic_price(
            base_price=report.base_price, 
            inspection_date=report.inspection_date
        )
        
        # Build the preview object
        report_previews.append(
            schemas.ReportPreview(
                report_id=report.id, 
                inspection_date=report.inspection_date,
                score=report.score,
                current_price=dynamic_price
            )
        )
    
    # 4. Construct and return the final JSON response
    return schemas.VehicleSearchResponse(
        vehicle=vehicle,
        reports=report_previews
    )

# --- הוספה לקובץ routes.py ---

# (הנחה שמוגדר לך router ואת פונקציית ה-get_db בקובץ הזה)
# router = APIRouter()

@router.post("/api/auth/register", response_model=schemas.UserResponse, status_code=status.HTTP_201_CREATED)
def register_user(user: schemas.UserCreate, db: Session = Depends(get_db)):
    # 1. בדיקה אם האימייל כבר קיים במערכת
    existing_user = db.query(Models.User).filter(Models.User.email == user.email).first()
    if existing_user:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    # 2. הצפנת הסיסמה בעזרת ה-Service שלנו
    hashed_password = AuthService.get_password_hash(user.password)
    
    # 3. יצירת האובייקט לשמירה במסד הנתונים
    new_user = Models.User(
        email=user.email,
        password_hash=hashed_password,
        full_name=user.full_name
    )
    
    # 4. שמירה במסד הנתונים
    try:
        db.add(new_user)
        db.commit()
        db.refresh(new_user)
        return new_user
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=400, detail="Database error occurred")


@router.post("/api/auth/login", response_model=schemas.Token)
def login(form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    # 1. שליפת המשתמש לפי האימייל שהזין (FastAPI שומר את זה ב-form_data.username)
    user = db.query(Models.User).filter(Models.User.email == form_data.username).first()
    
    # 2. בדיקה שהמשתמש קיים ושהסיסמה נכונה
    if not user or not AuthService.verify_password(form_data.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    # 3. אם הכל תקין, נייצר טוקן התחברות
    access_token = AuthService.create_access_token(data={"sub": str(user.id)})
    
    # 4. נחזיר את הטוקן למשתמש
    return {"access_token": access_token, "token_type": "bearer"}