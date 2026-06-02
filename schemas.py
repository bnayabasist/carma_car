# schemas.py
from datetime import date, datetime
from decimal import Decimal
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field


# ── Vehicle schemas ───────────────────────────────────────────────────────────

class VehiclePreview(BaseModel):
    id: int
    license_plate: str
    make: Optional[str]
    model: Optional[str]
    year: Optional[int]

    model_config = ConfigDict(from_attributes=True)


class VehicleCreate(BaseModel):
    license_plate: str = Field(..., min_length=2, max_length=20)
    make: Optional[str] = None
    model: Optional[str] = None
    year: Optional[int] = Field(None, ge=1900, le=2100)


# ── Report schemas ────────────────────────────────────────────────────────────

class ReportPreview(BaseModel):
    report_id: int = Field(alias="id")
    inspection_date: date
    score: Optional[Decimal]
    current_price: Decimal

    model_config = ConfigDict(from_attributes=True, populate_by_name=True)


class ReportCreate(BaseModel):
    license_plate: str = Field(..., min_length=2, max_length=20)
    inspection_date: date
    findings: str = Field(..., min_length=10)
    base_price: Decimal = Field(..., gt=0, decimal_places=2)
    make: Optional[str] = None
    model: Optional[str] = None
    year: Optional[int] = Field(None, ge=1900, le=2100)


class ReportResponse(BaseModel):
    id: int
    vehicle_id: int
    uploader_id: int
    inspection_date: date
    findings: str
    score: Optional[Decimal]
    base_price: Decimal
    current_price: Decimal
    status: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ReportStatusUpdate(BaseModel):
    status: str = Field(..., pattern="^(active|disabled|pending)$")


# ── Vehicle search response ───────────────────────────────────────────────────

class VehicleSearchResponse(BaseModel):
    vehicle: VehiclePreview
    reports: List[ReportPreview]


# ── Auth schemas ──────────────────────────────────────────────────────────────

class UserCreate(BaseModel):
    email: EmailStr
    full_name: str = Field(..., min_length=2, max_length=100)
    password: str = Field(..., min_length=8)


class UserResponse(BaseModel):
    id: int
    email: EmailStr
    full_name: str
    role: str
    credit_balance: Decimal

    model_config = ConfigDict(from_attributes=True)


class Token(BaseModel):
    access_token: str
    token_type: str


# ── Purchase schemas ──────────────────────────────────────────────────────────

class PurchaseResponse(BaseModel):
    id: int
    report_id: int
    buyer_id: int
    amount_paid: Decimal
    uploader_credit: Decimal
    purchased_at: datetime

    model_config = ConfigDict(from_attributes=True)


# ── Score schema ──────────────────────────────────────────────────────────────

class ScoreResponse(BaseModel):
    report_id: int
    score: Decimal
