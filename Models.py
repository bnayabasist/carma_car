"""
CarMa — SQLAlchemy 2.0 ORM Models (MySQL)
==========================================
Schema overview
---------------
  users              – platform accounts  (buyers, uploaders & admins)
  vehicles           – cars keyed by license plate
  inspection_reports – uploaded inspection documents
  purchases          – payment / access records
"""

from __future__ import annotations

import enum
from datetime import date, datetime
from decimal import Decimal
from typing import List, Optional

from sqlalchemy import (
    Date,
    DateTime,
    Enum,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
    func,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


# ══════════════════════════════════════════════════════════════════════════════
# Declarative Base  (SQLAlchemy 2.0)
# ══════════════════════════════════════════════════════════════════════════════

class Base(DeclarativeBase):
    """Shared declarative base inherited by all ORM models."""


# ══════════════════════════════════════════════════════════════════════════════
# Python Enumerations  →  stored as native MySQL ENUM columns
# ══════════════════════════════════════════════════════════════════════════════

class UserRole(str, enum.Enum):
    """Access level assigned to every registered user."""
    buyer = "buyer"
    admin = "admin"


class ReportStatus(str, enum.Enum):
    """Lifecycle state of an inspection report."""
    active   = "active"
    disabled = "disabled"
    pending  = "pending"


class RepairStatus(str, enum.Enum):
    """Review state of an owner-submitted repair proof."""
    pending  = "pending"
    approved = "approved"
    rejected = "rejected"


# ══════════════════════════════════════════════════════════════════════════════
# Shared MySQL table options
# ══════════════════════════════════════════════════════════════════════════════

# InnoDB + utf8mb4 options are MySQL-specific (foreign keys, full Unicode).
# SQLAlchemy silently ignores unknown dialect prefixes on other databases
# (e.g. Postgres), so this dict is safe for both MySQL and PostgreSQL.
_MYSQL_OPTS: dict = {"mysql_engine": "InnoDB", "mysql_charset": "utf8mb4"}


# ══════════════════════════════════════════════════════════════════════════════
# Model: User
# ══════════════════════════════════════════════════════════════════════════════

class User(Base):
    """
    Registered platform account.
    """
    __tablename__ = "users"
    __table_args__ = _MYSQL_OPTS

    id           : Mapped[int]      = mapped_column(Integer,     primary_key=True, autoincrement=True)
    email        : Mapped[str]      = mapped_column(String(255), nullable=False,   unique=True)
    password_hash: Mapped[str]      = mapped_column(String(255), nullable=False)
    full_name    : Mapped[str]      = mapped_column(String(100), nullable=False)
    
    # 🌟 תוקן: הוספת מאזן הקרדיט של המשתמש (לפי דרישה FR-9)
    credit_balance: Mapped[Decimal] = mapped_column(
        Numeric(10, 2), 
        nullable=False, 
        default=Decimal("0.00"),
        server_default="0.00"
    )
    
    role         : Mapped[UserRole] = mapped_column(
        Enum(UserRole, name="user_role"),
        nullable=False,
        default=UserRole.buyer,
        server_default=UserRole.buyer.value,   # DB default: 'buyer'
    )
    created_at   : Mapped[datetime] = mapped_column(
        DateTime,
        nullable=False,
        server_default=func.now(),             # DB default: NOW()
    )

    # ── Relationships ─────────────────────────────────────────────────────
    uploaded_reports: Mapped[List[InspectionReport]] = relationship(
        "InspectionReport",
        back_populates="uploader",
        lazy="select",
    )
    purchases: Mapped[List[Purchase]] = relationship(
        "Purchase",
        back_populates="buyer",
        lazy="select",
    )

    def __repr__(self) -> str:
        return f"<User id={self.id} email={self.email!r} role={self.role.value!r} balance={self.credit_balance}>"


# ══════════════════════════════════════════════════════════════════════════════
# Model: Vehicle
# ══════════════════════════════════════════════════════════════════════════════

class Vehicle(Base):
    """
    A car registered in the system, uniquely identified by its license plate.
    """
    __tablename__ = "vehicles"
    __table_args__ = _MYSQL_OPTS

    id           : Mapped[int]           = mapped_column(Integer,     primary_key=True, autoincrement=True)
    license_plate: Mapped[str]           = mapped_column(String(20),  nullable=False,   unique=True)
    make         : Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    model        : Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    year         : Mapped[Optional[int]] = mapped_column(Integer,     nullable=True)

    # ── Relationships ─────────────────────────────────────────────────────
    inspection_reports: Mapped[List[InspectionReport]] = relationship(
        "InspectionReport",
        back_populates="vehicle",
        lazy="select",
    )

    def __repr__(self) -> str:
        return (
            f"<Vehicle id={self.id} plate={self.license_plate!r} "
            f"{self.make or '?'} {self.model or '?'} ({self.year or '?'})>"
        )


# ══════════════════════════════════════════════════════════════════════════════
# Model: InspectionReport
# ══════════════════════════════════════════════════════════════════════════════

class InspectionReport(Base):
    """
    A vehicle inspection document uploaded by a user for a specific car.
    """
    __tablename__ = "inspection_reports"
    __table_args__ = _MYSQL_OPTS

    id             : Mapped[int]               = mapped_column(Integer,        primary_key=True, autoincrement=True)
    
    # 🌟 תוקן: הוספת index=True לחיפוש מהיר של רכבים (לפי דרישה NFR-2)
    vehicle_id     : Mapped[int]               = mapped_column(
        Integer,
        ForeignKey("vehicles.id", ondelete="RESTRICT"),
        nullable=False,
        index=True
    )
    
    uploader_id    : Mapped[int]               = mapped_column(
        Integer,
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    inspection_date: Mapped[date]              = mapped_column(Date,           nullable=False)
    findings       : Mapped[str]               = mapped_column(Text,           nullable=False)
    score          : Mapped[Optional[Decimal]] = mapped_column(Numeric(5, 2),  nullable=True)   # NULL until scored
    base_price     : Mapped[Decimal]           = mapped_column(Numeric(10, 2), nullable=False)

    # Storage key for the uploaded PDF (filename on local disk / object key in cloud).
    # NULL = report has no attached PDF.
    file_key       : Mapped[Optional[str]]     = mapped_column(String(255),    nullable=True)
    
    # 🌟 תוקן: הוספת index=True לסינון מהיר של דוחות פעילים בלבד
    status         : Mapped[ReportStatus]      = mapped_column(
        Enum(ReportStatus, name="report_status"),
        nullable=False,
        default=ReportStatus.active,
        server_default=ReportStatus.active.value,
        index=True
    )
    
    created_at     : Mapped[datetime]          = mapped_column(
        DateTime,
        nullable=False,
        server_default=func.now(),
    )

    # ── Relationships ─────────────────────────────────────────────────────
    vehicle : Mapped[Vehicle]        = relationship("Vehicle", back_populates="inspection_reports")
    uploader: Mapped[User]           = relationship("User",    back_populates="uploaded_reports")
    purchases: Mapped[List[Purchase]] = relationship(
        "Purchase",
        back_populates="report",
        lazy="select",
    )
    repair_proofs: Mapped[List[RepairProof]] = relationship(
        "RepairProof",
        back_populates="report",
        lazy="select",
        cascade="all, delete-orphan",
    )

    def __repr__(self) -> str:
        return (
            f"<InspectionReport id={self.id} "
            f"vehicle_id={self.vehicle_id} status={self.status.value!r}>"
        )


# ══════════════════════════════════════════════════════════════════════════════
# Model: Purchase
# ══════════════════════════════════════════════════════════════════════════════

class Purchase(Base):
    """
    Records a buyer's payment for full access to an InspectionReport.
    """
    __tablename__ = "purchases"
    __table_args__ = _MYSQL_OPTS

    id             : Mapped[int]      = mapped_column(Integer,        primary_key=True, autoincrement=True)
    report_id      : Mapped[int]      = mapped_column(
        Integer,
        ForeignKey("inspection_reports.id", ondelete="RESTRICT"),
        nullable=False,
    )
    buyer_id       : Mapped[int]      = mapped_column(
        Integer,
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    amount_paid    : Mapped[Decimal]  = mapped_column(Numeric(10, 2), nullable=False)
    uploader_credit: Mapped[Decimal]  = mapped_column(Numeric(10, 2), nullable=False)
    purchased_at   : Mapped[datetime] = mapped_column(
        DateTime,
        nullable=False,
        server_default=func.now(),
    )

    # ── Relationships ─────────────────────────────────────────────────────
    report: Mapped[InspectionReport] = relationship("InspectionReport", back_populates="purchases")
    buyer : Mapped[User]             = relationship("User",             back_populates="purchases")

    def __repr__(self) -> str:
        return (
            f"<Purchase id={self.id} "
            f"report_id={self.report_id} buyer_id={self.buyer_id}>"
        )


# ══════════════════════════════════════════════════════════════════════════════
# Model: RepairProof
# ══════════════════════════════════════════════════════════════════════════════

class RepairProof(Base):
    """
    Evidence uploaded by a vehicle owner showing that the faults found in a
    specific inspection report were repaired. Reviewed by an admin.
    """
    __tablename__ = "repair_proofs"
    __table_args__ = _MYSQL_OPTS

    id           : Mapped[int]                = mapped_column(Integer, primary_key=True, autoincrement=True)
    report_id    : Mapped[int]                = mapped_column(
        Integer,
        ForeignKey("inspection_reports.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    submitter_id : Mapped[int]                = mapped_column(
        Integer,
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    # Owner's national ID (ת.ז): stored only as a salted one-way hash (privacy / FR security).
    owner_id_hash: Mapped[str]                = mapped_column(String(255), nullable=False)
    # License plate entered for verification — must match the report's vehicle.
    license_plate: Mapped[str]                = mapped_column(String(20),  nullable=False)
    # Storage key for the uploaded proof document (local disk / cloud object key).
    file_key     : Mapped[str]                = mapped_column(String(255), nullable=False)
    description  : Mapped[Optional[str]]      = mapped_column(Text,        nullable=True)
    status       : Mapped[RepairStatus]       = mapped_column(
        Enum(RepairStatus, name="repair_status"),
        nullable=False,
        default=RepairStatus.pending,
        server_default=RepairStatus.pending.value,
        index=True,
    )
    created_at   : Mapped[datetime]           = mapped_column(
        DateTime, nullable=False, server_default=func.now(),
    )
    reviewed_at  : Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    reviewer_id  : Mapped[Optional[int]]      = mapped_column(
        Integer,
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )

    # ── Relationships ─────────────────────────────────────────────────────
    report   : Mapped[InspectionReport] = relationship("InspectionReport", back_populates="repair_proofs")
    submitter: Mapped[User]             = relationship("User", foreign_keys=[submitter_id])
    reviewer : Mapped[Optional[User]]   = relationship("User", foreign_keys=[reviewer_id])

    def __repr__(self) -> str:
        return (
            f"<RepairProof id={self.id} report_id={self.report_id} "
            f"status={self.status.value!r}>"
        )