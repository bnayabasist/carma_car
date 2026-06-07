"""End-to-end integration tests for the critical paths (TestClient + SQLite)."""
import Models


def _register(client, email, name="Test User", password="password123"):
    r = client.post(
        "/api/auth/register",
        json={"email": email, "full_name": name, "password": password},
    )
    assert r.status_code == 201, r.text
    return r.json()


def _login(client, email, password="password123"):
    r = client.post("/api/auth/login", data={"username": email, "password": password})
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


def _auth(token):
    return {"Authorization": f"Bearer {token}"}


def test_full_marketplace_flow(client):
    """register → login → upload → search → purchase → view full report → uploader credited."""
    _register(client, "uploader@test.com")
    _register(client, "buyer@test.com")
    up_token = _login(client, "uploader@test.com")
    buy_token = _login(client, "buyer@test.com")

    # uploader creates a report (no PDF)
    r = client.post(
        "/api/reports",
        data={
            "license_plate": "test123",
            "inspection_date": "2025-01-01",
            "findings": "minor rust on the rear door, otherwise sound",
            "base_price": "100",
        },
        headers=_auth(up_token),
    )
    assert r.status_code == 201, r.text
    report_id = r.json()["id"]
    assert r.json()["score"] is not None

    # public search finds the active report (plate normalised to upper-case)
    r = client.get("/api/vehicles/TEST123")
    assert r.status_code == 200
    reports = r.json()["reports"]
    assert len(reports) == 1 and reports[0]["id"] == report_id

    # buyer is gated out of the full report until purchase
    r = client.get(f"/api/reports/{report_id}", headers=_auth(buy_token))
    assert r.status_code == 403

    # buyer purchases
    r = client.post(f"/api/purchases?report_id={report_id}", headers=_auth(buy_token))
    assert r.status_code == 201, r.text

    # now the buyer can read the full findings
    r = client.get(f"/api/reports/{report_id}", headers=_auth(buy_token))
    assert r.status_code == 200
    assert "rust" in r.json()["findings"]

    # the uploader earned credit from the sale
    me = client.get("/api/auth/me", headers=_auth(up_token)).json()
    assert float(me["credit_balance"]) > 0


def test_cannot_purchase_twice(client):
    _register(client, "u2@test.com")
    _register(client, "b2@test.com")
    up = _login(client, "u2@test.com")
    buy = _login(client, "b2@test.com")
    rid = client.post(
        "/api/reports",
        data={
            "license_plate": "dup123",
            "inspection_date": "2025-01-01",
            "findings": "all good, no issues found here",
            "base_price": "50",
        },
        headers=_auth(up),
    ).json()["id"]
    assert client.post(f"/api/purchases?report_id={rid}", headers=_auth(buy)).status_code == 201
    # second purchase is rejected
    assert client.post(f"/api/purchases?report_id={rid}", headers=_auth(buy)).status_code == 400


def test_repair_approval_flow(client):
    """owner submits repair proof → 🟡 pending → admin approves → 🟢 verified."""
    _register(client, "owner@test.com")
    _register(client, "admin@test.com")

    # promote the admin user directly in the DB
    db = client.SessionLocal()
    admin_user = db.query(Models.User).filter(Models.User.email == "admin@test.com").first()
    admin_user.role = Models.UserRole.admin
    db.commit()
    db.close()

    owner = _login(client, "owner@test.com")
    admin = _login(client, "admin@test.com")

    # report with notable faults → "issues"
    r = client.post(
        "/api/reports",
        data={
            "license_plate": "rep123",
            "inspection_date": "2025-01-01",
            "findings": "engine failure and transmission failure found during inspection",
            "base_price": "200",
        },
        headers=_auth(owner),
    )
    assert r.status_code == 201, r.text
    report_id = r.json()["id"]
    assert r.json()["repair_status"] == "issues"

    # owner uploads repair proof (PDF) → pending
    pdf_bytes = b"%PDF-1.4 minimal test pdf"
    r = client.post(
        "/api/repairs",
        data={"report_id": str(report_id), "license_plate": "REP123", "national_id": "123456789"},
        files={"file": ("repair.pdf", pdf_bytes, "application/pdf")},
        headers=_auth(owner),
    )
    assert r.status_code == 201, r.text
    repair_id = r.json()["id"]
    assert r.json()["status"] == "pending"

    assert client.get("/api/vehicles/REP123").json()["reports"][0]["repair_status"] == "pending"

    # admin approves → verified
    r = client.put(
        f"/api/admin/repairs/{repair_id}",
        json={"status": "approved"},
        headers=_auth(admin),
    )
    assert r.status_code == 200, r.text

    assert client.get("/api/vehicles/REP123").json()["reports"][0]["repair_status"] == "verified"


def test_repair_rejects_plate_mismatch(client):
    _register(client, "owner2@test.com")
    owner = _login(client, "owner2@test.com")
    rid = client.post(
        "/api/reports",
        data={
            "license_plate": "match01",
            "inspection_date": "2025-01-01",
            "findings": "engine failure found, needs work",
            "base_price": "100",
        },
        headers=_auth(owner),
    ).json()["id"]

    # wrong plate → 400
    r = client.post(
        "/api/repairs",
        data={"report_id": str(rid), "license_plate": "WRONG99", "national_id": "123456789"},
        files={"file": ("x.pdf", b"%PDF-1.4 x", "application/pdf")},
        headers=_auth(owner),
    )
    assert r.status_code == 400


def test_owner_can_edit_and_delete_report(client):
    _register(client, "ed@test.com")
    token = _login(client, "ed@test.com")
    rid = client.post(
        "/api/reports",
        data={
            "license_plate": "edit01",
            "inspection_date": "2025-01-01",
            "findings": "initial findings, looks ok overall",
            "base_price": "100",
        },
        headers=_auth(token),
    ).json()["id"]

    # edit → score recomputed for the new findings
    r = client.put(
        f"/api/reports/{rid}",
        json={
            "findings": "engine failure discovered on second look",
            "base_price": "150",
            "inspection_date": "2025-02-02",
        },
        headers=_auth(token),
    )
    assert r.status_code == 200, r.text
    assert float(r.json()["score"]) == 80.0

    # soft delete → no longer listed in public search (vehicle remains, 0 active reports)
    assert client.delete(f"/api/reports/{rid}", headers=_auth(token)).status_code == 204
    assert client.get("/api/vehicles/EDIT01").json()["reports"] == []
