# schemas.py
try:
    from pydantic import BaseModel, ConfigDict, Field
except ImportError:
    from dataclasses import dataclass, field

    class BaseModel:
        def __init__(self, **data):
            for name in getattr(self, "__annotations__", {}):
                setattr(self, name, data.get(name))

        @classmethod
        def model_validate(cls, data):
            return cls(**data)

    class ConfigDict(dict):
        pass

    def Field(*, alias=None):
        return field(metadata={"alias": alias})
from typing import List, Optional
from datetime import date
from decimal import Decimal

from pydantic import EmailStr

from pydantic import EmailStr

class ReportPreview(BaseModel):
    # Field(alias="id") allows us to read 'id' from the DB but output 'report_id' in the JSON
    report_id: int = Field(alias="id")
    inspection_date: date
    score: Optional[Decimal]
    current_price: Decimal

    # Enables reading data directly from SQLAlchemy ORM objects
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)

class VehiclePreview(BaseModel):
    license_plate: str
    make: Optional[str]
    model: Optional[str]
    year: Optional[int]

    model_config = ConfigDict(from_attributes=True)

class VehicleSearchResponse(BaseModel):
    vehicle: VehiclePreview
    reports: List[ReportPreview]

class UserCreate(BaseModel):
    """Schema for registering a new user"""
    email: EmailStr
    full_name: str = Field(..., min_length=2, max_length=100)
    password: str = Field(..., min_length=8, description="Password must be at least 8 characters")

class UserResponse(BaseModel):
    """Schema for returning user data (NEVER includes password!)"""
    id: int
    email: EmailStr
    full_name: str
    credit_balance: Decimal
    
    model_config = ConfigDict(from_attributes=True)

class Token(BaseModel):
    """Schema for the JWT login token"""
    access_token: str
    token_type: str
