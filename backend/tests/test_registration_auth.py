"""Institution registration duplicates, pending-verification sign-in, /auth/me semantics."""

from uuid import uuid4

from app.models.entities import Institution, Staff, User


def _payload(**over):
    body = {
        "name": "Acme Legal",
        "crn": "CRN-REG-100",
        "email": "office@acmeexample.com",
        "phone": "+255700000001",
        "address": "Dar es Salaam",
        "applicant_full_name": "Acme Admin",
        "applicant_email": "admin@acmeexample.com",
        "applicant_phone": "+255700000002",
        "admin_password": "Password123!",
    }
    body.update(over)
    return body


def test_register_success_pending_and_inactive_admin(client, db):
    r = client.post("/api/v1/institutions/register", json=_payload())
    assert r.status_code == 201, r.text
    body = r.json()
    assert body["status"] == "Pending Verification"
    user = db.query(User).filter(User.email == "admin@acmeexample.com").first()
    assert user is not None
    staff = db.query(Staff).filter(Staff.user_id == user.id).first()
    assert staff is not None and staff.is_active is False  # until approval


def test_registration_token_uploads_documents_and_submits_for_review(client, db, monkeypatch, tmp_path):
    from app.api.v1 import institutions as institutions_api

    monkeypatch.setattr(institutions_api, "STORAGE_DIR", tmp_path)
    registration = client.post("/api/v1/institutions/register", json=_payload(
        applicant_nin="NIN123456789",
        business_licence_details="BL-2026-001",
        company_registration_details="REG-2026-001",
        professional_credentials="Advocate, TLS 12345",
    ))
    assert registration.status_code == 201, registration.text
    body = registration.json()
    institution_id = body["id"]
    headers = {"Authorization": f"Bearer {body['registration_upload_token']}"}

    # The short-lived registration token is intentionally not a workspace login token.
    assert client.get("/api/v1/auth/me", headers=headers).status_code == 401
    wrong_institution = client.post(
        f"/api/v1/institutions/registration/{uuid4()}/documents/upload?document_type=business_licence",
        headers=headers,
        files={"file": ("licence.pdf", b"%PDF-1.4 test", "application/pdf")},
    )
    assert wrong_institution.status_code == 403

    incomplete = client.post(
        f"/api/v1/institutions/registration/{institution_id}/submit",
        headers=headers,
    )
    assert incomplete.status_code == 422

    for document_type in ("business_licence", "nin", "certificate_of_incorporation"):
        uploaded = client.post(
            f"/api/v1/institutions/registration/{institution_id}/documents/upload?document_type={document_type}",
            headers=headers,
            files={"file": (f"{document_type}.pdf", b"%PDF-1.4 test", "application/pdf")},
        )
        assert uploaded.status_code == 201, uploaded.text

    submitted = client.post(
        f"/api/v1/institutions/registration/{institution_id}/submit",
        headers=headers,
    )
    assert submitted.status_code == 200, submitted.text
    assert submitted.json()["status"] == "Submitted"

    upload_after_submission = client.post(
        f"/api/v1/institutions/registration/{institution_id}/documents/upload?document_type=nin",
        headers=headers,
        files={"file": ("nin.pdf", b"%PDF-1.4 test", "application/pdf")},
    )
    assert upload_after_submission.status_code == 403


def test_duplicate_crn_returns_field_specific_409(client, db):
    assert client.post("/api/v1/institutions/register", json=_payload()).status_code == 201
    r = client.post("/api/v1/institutions/register", json=_payload())
    assert r.status_code == 409, r.text
    detail = r.json()["detail"]
    assert detail["code"] == "CRN_ALREADY_REGISTERED" and detail["field"] == "crn"
    # Case-insensitive CRN duplicate is also caught.
    r = client.post("/api/v1/institutions/register", json=_payload(
        crn="crn-reg-100", applicant_email="other@acmeexample.com", applicant_phone="+255700000099"))
    assert r.status_code == 409 and r.json()["detail"]["field"] == "crn"


def test_duplicate_admin_email_and_phone_return_409(client, db):
    assert client.post("/api/v1/institutions/register", json=_payload()).status_code == 201
    r = client.post("/api/v1/institutions/register", json=_payload(
        crn="CRN-REG-200", name="Second Firm"))
    assert r.status_code == 409, r.text
    assert r.json()["detail"]["field"] == "applicant_email"

    r = client.post("/api/v1/institutions/register", json=_payload(
        crn="CRN-REG-300", name="Third Firm", applicant_email="unique@acmeexample.com"))
    assert r.status_code == 409, r.text
    assert r.json()["detail"]["field"] == "applicant_phone"


def test_pending_admin_signin_is_clear_403_and_works_after_approval(client, db):
    assert client.post("/api/v1/institutions/register", json=_payload()).status_code == 201
    # Before approval: password is correct, but no workspace membership is active.
    r = client.post("/api/v1/auth/login", json={"email": "admin@acmeexample.com", "password": "Password123!"})
    assert r.status_code == 403, r.text
    assert r.json()["detail"]["code"] == "ACCOUNT_PENDING_VERIFICATION"
    assert "access_token" not in r.text

    # Approve: institution + staff activation (as verification workflow does).
    inst = db.query(Institution).filter(Institution.crn == "CRN-REG-100").first()
    inst.status = "Approved"
    staff = db.query(Staff).filter(Staff.institution_id == inst.id).first()
    staff.is_active = True
    db.commit()

    r = client.post("/api/v1/auth/login", json={"email": "admin@acmeexample.com", "password": "Password123!"})
    assert r.status_code == 200, r.text
    token = r.json()["access_token"]
    me = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200, me.text
    assert "INSTITUTION_ADMIN" in me.json()["roles"]


def test_invalid_auth_is_401_not_403(client, db):
    assert client.post("/api/v1/institutions/register", json=_payload()).status_code == 201
    r = client.post("/api/v1/auth/login", json={"email": "admin@acmeexample.com", "password": "wrong-password"})
    assert r.status_code == 401
    assert client.get("/api/v1/auth/me").status_code == 401
    assert client.get("/api/v1/auth/me", headers={"Authorization": "Bearer garbage"}).status_code == 401


def test_patch_approval_activates_staff(client, db):
    """Regression: setting Approved via PATCH must activate staff (mirrors review approve)."""
    assert client.post("/api/v1/institutions/register", json=_payload()).status_code == 201
    inst = db.query(Institution).filter(Institution.crn == "CRN-REG-100").first()
    admin = db.query(User).filter(User.email == "admin@acmeexample.com").first()
    # A system admin (superadmin flag) can PATCH the institution.
    from app.core.security import get_password_hash as _gph
    root = User(email="rootpatch@example.com", full_name="Root", password_hash=_gph("Password123!"), is_superadmin=True)
    db.add(root)
    db.commit()
    tok = client.post("/api/v1/auth/login", json={"email": "rootpatch@example.com", "password": "Password123!"}).json()["access_token"]
    r = client.patch(f"/api/v1/institutions/{inst.id}", json={"status": "Approved"}, headers={"Authorization": f"Bearer {tok}"})
    assert r.status_code == 200, r.text
    staff = db.query(Staff).filter(Staff.user_id == admin.id).first()
    assert staff.is_active is True
    login = client.post("/api/v1/auth/login", json={"email": "admin@acmeexample.com", "password": "Password123!"})
    assert login.status_code == 200, login.text


def test_tenant_isolation_between_registered_institutions(client, db):
    assert client.post("/api/v1/institutions/register", json=_payload()).status_code == 201
    assert client.post("/api/v1/institutions/register", json=_payload(
        crn="CRN-REG-400", name="Beta Legal", email="office@betaexample.com",
        applicant_email="admin@betaexample.com", applicant_phone="+255700000003",
        phone="+255700000004")).status_code == 201
    inst_a = db.query(Institution).filter(Institution.crn == "CRN-REG-100").first()
    inst_b = db.query(Institution).filter(Institution.crn == "CRN-REG-400").first()
    for inst in (inst_a, inst_b):
        inst.status = "Approved"
        db.query(Staff).filter(Staff.institution_id == inst.id).first().is_active = True
    db.commit()
    token_a = client.post("/api/v1/auth/login", json={
        "email": "admin@acmeexample.com", "password": "Password123!"}).json()["access_token"]
    headers = {"Authorization": f"Bearer {token_a}"}
    assert client.get(f"/api/v1/institutions/{inst_a.id}", headers=headers).status_code == 200
    assert client.get(f"/api/v1/institutions/{inst_b.id}", headers=headers).status_code == 403
    listing = client.get("/api/v1/institutions", headers=headers).json()
    ids = {item["id"] for item in listing["items"]}
    assert str(inst_a.id) in ids and str(inst_b.id) not in ids
