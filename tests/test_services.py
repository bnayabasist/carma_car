"""Unit tests for the pure business logic (no DB / no HTTP)."""
from datetime import date, timedelta
from decimal import Decimal
from types import SimpleNamespace

import jwt

import Models
from config import ALGORITHM, SECRET_KEY
from services import AuthService, PricingService, ScoreService, compute_repair_status


# ── Pricing ───────────────────────────────────────────────────────────────────

def test_pricing_recent_report_is_full_price():
    assert PricingService.calculate_dynamic_price(Decimal("100"), date.today()) == Decimal("100.00")


def test_pricing_decays_over_time():
    half_year_ago = date.today() - timedelta(days=182)
    price = PricingService.calculate_dynamic_price(Decimal("100"), half_year_ago)
    assert Decimal("49") < price < Decimal("51")  # ~100 * (1 - 182/365)


def test_pricing_never_below_30_percent_floor():
    very_old = date.today() - timedelta(days=4000)
    assert PricingService.calculate_dynamic_price(Decimal("100"), very_old) == Decimal("30.00")


# ── Scoring ─────────────────────────────────────────────────────────────────

def test_score_clean_report_is_100():
    assert ScoreService.calculate_score("vehicle in excellent condition") == Decimal("100.00")


def test_score_major_issue_deducts_20():
    assert ScoreService.calculate_score("engine failure detected") == Decimal("80.00")


def test_score_minor_issue_deducts_7():
    assert ScoreService.calculate_score("light surface rust") == Decimal("93.00")


def test_score_is_clamped_at_zero():
    text = "engine failure transmission failure brake failure frame damage flood damage fire damage"
    assert ScoreService.calculate_score(text) == Decimal("0.00")


# ── Auth ──────────────────────────────────────────────────────────────────────

def test_password_hash_roundtrip():
    h = AuthService.get_password_hash("secret123")
    assert h != "secret123"
    assert AuthService.verify_password("secret123", h)
    assert not AuthService.verify_password("wrong-password", h)


def test_access_token_encodes_subject():
    token = AuthService.create_access_token({"sub": "42"})
    decoded = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
    assert decoded["sub"] == "42"
    assert "exp" in decoded


# ── Repair status (traffic-light) ───────────────────────────────────────────

def _report(score, proofs):
    return SimpleNamespace(score=score, repair_proofs=proofs)


def _proof(status):
    return SimpleNamespace(status=status)


def test_repair_status_clean_when_high_score_no_proof():
    assert compute_repair_status(_report(Decimal("95"), [])) == "clean"


def test_repair_status_issues_when_low_score_no_proof():
    assert compute_repair_status(_report(Decimal("60"), [])) == "issues"


def test_repair_status_pending_when_proof_awaiting_review():
    r = _report(Decimal("60"), [_proof(Models.RepairStatus.pending)])
    assert compute_repair_status(r) == "pending"


def test_repair_status_verified_when_proof_approved():
    r = _report(Decimal("60"), [_proof(Models.RepairStatus.approved)])
    assert compute_repair_status(r) == "verified"
