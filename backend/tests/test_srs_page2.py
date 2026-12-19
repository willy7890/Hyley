"""SRS Page 2 tests: registration workflow, tenant isolation, immutability, visibility."""

from datetime import datetime, timedelta, timezone

from app.core.security import get_password_hash
from app.models.entities import (
    Case, ChatMessage, ChatThread, Client, Document, FinancialTransaction,
    Institution, InstitutionDocument, Role, Staff, User,
)


def _login(client, email, password="Password123!"):
    res = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    return res.json()["access_token"]


def _auth(token):
    return {"Authorization": f"Bearer {token}"}


def _mk_staff(db, email, institution_id, role_code="LEGAL_OFFICER", password="Password123!"):
    role = db.query(Role).filter(Role.code == role_code).first()
    user = User(email=email, full_name=email.split("@")[0], password_hash=get_password_hash(password), is_active=True)
    db.add(user)
    db.flush()
    db.add(Staff(user_id=user.id, institution_id=institution_id, role_id=role.id, is_active=True))
    db.commit()
    return user


def _mk_client(db, email, institution_id, password="Password123!"):
    user = User(email=email, full_name="Client", password_hash=get_password_hash(password), is_active=True)
    db.add(user)
    db.flush()
    c = Client(user_id=user.id, institution_id=institution_id, status="Active")
    db.add(c)
    db.commit()
    return user, c


def test_registration_requires_mandatory_docs_and_fields_before_submit(client, db):
    # create superadmin to call manage endpoints
    admin = User(email="sa@example.com", full_name="SA", password_hash=get_password_hash("Password123!"), is_superadmin=True, is_active=True)
    db.add(admin)
    db.commit()
    token = _login(client, "sa@example.com")

    payload = {
        "name": "Firm X",
        "crn": "CRN-X-001",
        "email": "firmx@example.com",
        "phone": "0700000000",
        "address": "Kampala",
        "applicant_full_name": "Jane Counsel",
        "applicant_phone": "0711111111",
        "applicant_email": "jane@firmx.com",
        "applicant_nin": "NIN123456789",
        "business_licence_details": "BL-2026-001",
        "company_registration_details": "REG-2026-001",
        "professional_credentials": "Advocate",
        "admin_password": "Password123!",
    }
    res = client.post("/api/v1/institutions/register", json=payload)
    assert res.status_code == 201, res.text
    body = res.json()
    inst_id = body["id"]
    # SRS 3.1.1: registration creates the institution in Pending Verification
    # (docs are still uploaded and formally submitted for review below).
    assert body["status"] == "Pending Verification"
    assert body["applicant_nin_masked"].endswith("6789")
    assert "applicant_nin" not in body
    assert "applicant_nin_hash" not in body

    # submit should fail without all 3 docs (FastAPI HTTPException -> {"detail": ...})
    res = client.post(f"/api/v1/institutions/{inst_id}/submit", headers=_auth(token))
    assert res.status_code == 422
    assert "missing_documents" in str(res.json())

    # upload 3 mandatory docs
    for doc_type in ["business_licence", "nin", "certificate_of_incorporation"]:
        files = {"file": ("doc.pdf", b"%PDF-1.4 test", "application/pdf")}
        res = client.post(
            f"/api/v1/institutions/{inst_id}/documents/upload?document_type={doc_type}",
            headers=_auth(token),
            files=files,
        )
        assert res.status_code == 201, res.text

    res = client.post(f"/api/v1/institutions/{inst_id}/submit", headers=_auth(token))
    assert res.status_code == 200, res.text
    assert res.json()["status"] == "Submitted"


def test_cross_tenant_thread_access_denied(client, db):
    inst_a = Institution(name="A", crn="CRN-A-T1", status="Approved")
    inst_b = Institution(name="B", crn="CRN-B-T1", status="Approved")
    db.add_all([inst_a, inst_b])
    db.flush()
    _mk_staff(db, "a1@a.com", inst_a.id)
    thread = ChatThread(institution_id=inst_b.id, title="B thread")
    db.add(thread)
    db.flush()
    db.add(ChatMessage(thread_id=thread.id, sender_id=db.query(User).filter(User.email=="a1@a.com").first().id, content="secret", visibility="internal"))
    db.commit()

    token = _login(client, "a1@a.com")
    res = client.get(f"/api/v1/collaboration/chat/threads/{thread.id}/messages", headers=_auth(token))
    assert res.status_code == 403


def test_client_cannot_see_other_clients_case_documents(client, db):
    inst = Institution(name="D", crn="CRN-DOC-1", status="Approved")
    db.add(inst)
    db.flush()
    u1, c1 = _mk_client(db, "c1@d.com", inst.id)
    u2, c2 = _mk_client(db, "c2@d.com", inst.id)
    case1 = Case(institution_id=inst.id, case_number="C-1", title="Case 1", client_id=c1.id)
    case2 = Case(institution_id=inst.id, case_number="C-2", title="Case 2", client_id=c2.id)
    db.add_all([case1, case2])
    db.flush()
    db.add(Document(institution_id=inst.id, case_id=case2.id, title="Other doc", storage_key="x", visibility="client_visible"))
    db.add(Document(institution_id=inst.id, case_id=case1.id, title="My doc", storage_key="y", visibility="client_visible"))
    db.commit()

    token = _login(client, "c1@d.com")
    res = client.get("/api/v1/collaboration/documents", headers=_auth(token))
    assert res.status_code == 200, res.text
    titles = {i["title"] for i in res.json()["items"]}
    assert "My doc" in titles
    assert "Other doc" not in titles


def test_ledger_reversal_is_append_only(client, db):
    inst = Institution(name="F", crn="CRN-F-1", status="Approved")
    db.add(inst)
    db.flush()
    admin = User(email="fin@example.com", full_name="Fin", password_hash=get_password_hash("Password123!"), is_superadmin=True, is_active=True)
    db.add(admin)
    db.flush()
    tx = FinancialTransaction(institution_id=inst.id, kind="institution_funds", direction="credit", amount=100, description="orig")
    db.add(tx)
    db.commit()

    token = _login(client, "fin@example.com")
    res = client.post(f"/api/v1/finance/ledger/{tx.id}/reverse?reason=mistake", headers=_auth(token))
    assert res.status_code == 201, res.text
    # original still exists
    assert db.query(FinancialTransaction).filter(FinancialTransaction.id == tx.id).first() is not None
    reversals = db.query(FinancialTransaction).filter(FinancialTransaction.kind == "reversal").all()
    assert len(reversals) == 1
    assert reversals[0].reference_id == tx.id
