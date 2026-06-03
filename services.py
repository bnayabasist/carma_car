# services.py
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal, ROUND_HALF_UP

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from passlib.context import CryptContext
from sqlalchemy.orm import Session

import Models
from config import ACCESS_TOKEN_EXPIRE_MINUTES, ALGORITHM, SECRET_KEY
from database import get_db

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")


# ── Auth service ──────────────────────────────────────────────────────────────

class AuthService:
    @staticmethod
    def get_password_hash(password: str) -> str:
        return pwd_context.hash(password)

    @staticmethod
    def verify_password(plain_password: str, hashed_password: str) -> bool:
        return pwd_context.verify(plain_password, hashed_password)

    @staticmethod
    def create_access_token(data: dict) -> str:
        to_encode = data.copy()
        expire = datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
        to_encode.update({"exp": expire})
        return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)


def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> Models.User:
    """FastAPI dependency — validates JWT and returns the authenticated User."""
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id: str = payload.get("sub")
        if user_id is None:
            raise credentials_exception
    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token has expired",
            headers={"WWW-Authenticate": "Bearer"},
        )
    except jwt.InvalidTokenError:
        raise credentials_exception

    user = db.query(Models.User).filter(Models.User.id == int(user_id)).first()
    if user is None:
        raise credentials_exception
    return user


def require_admin(current_user: Models.User = Depends(get_current_user)) -> Models.User:
    """FastAPI dependency — allows only admin users through."""
    if current_user.role != Models.UserRole.admin:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin access required")
    return current_user


# ── Pricing service ───────────────────────────────────────────────────────────

class PricingService:
    @staticmethod
    def calculate_dynamic_price(base_price: Decimal, inspection_date: date) -> Decimal:
        today = date.today()
        days_since_inspection = max(0, (today - inspection_date).days)
        days_ratio = Decimal(str(days_since_inspection)) / Decimal("365")
        multiplier = max(Decimal("0.3"), Decimal("1") - days_ratio)
        return (base_price * multiplier).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


# ── Score service ─────────────────────────────────────────────────────────────

_MAJOR_ISSUES = [
    "engine failure", "transmission failure", "brake failure", "frame damage",
    "flood damage", "fire damage", "airbag deployed", "structural damage",
    "major accident", "total loss",
]

_MINOR_ISSUES = [
    "rust", "corrosion", "oil leak", "coolant leak", "crack", "worn",
    "damage", "scratch", "dent", "misfire", "vibration", "noise",
    "leak", "broken", "faulty", "failed", "warning light", "check engine",
]


class ScoreService:
    """
    Rule-based recommendation score (0–100).
    Starts at 100 and deducts points per finding keyword.
    """

    MAJOR_PENALTY = 20
    MINOR_PENALTY = 7

    @classmethod
    def calculate_score(cls, findings: str) -> Decimal:
        text = findings.lower()
        score = 100

        for issue in _MAJOR_ISSUES:
            if issue in text:
                score -= cls.MAJOR_PENALTY

        for issue in _MINOR_ISSUES:
            if issue in text:
                score -= cls.MINOR_PENALTY

        score = max(0, min(100, score))
        return Decimal(str(score)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


# ── Repair status (traffic-light) ───────────────────────────────────────────────

# A report with a score below this (and no repair proof) is flagged with issues.
REPAIR_ISSUE_THRESHOLD = Decimal("80")


def compute_repair_status(report: "Models.InspectionReport") -> str:
    """
    Classify a report's repair state — a separate axis from the numeric score:
      "verified" – an admin-approved repair proof exists            (🟢)
      "pending"  – a repair proof is awaiting admin review          (🟡)
      "issues"   – faults found (score < threshold), no repair yet  (🔴)
      "clean"    – no notable faults, no repair needed              (—)
    """
    proofs = report.repair_proofs or []
    if any(p.status == Models.RepairStatus.approved for p in proofs):
        return "verified"
    if any(p.status == Models.RepairStatus.pending for p in proofs):
        return "pending"
    if report.score is not None and report.score < REPAIR_ISSUE_THRESHOLD:
        return "issues"
    return "clean"
