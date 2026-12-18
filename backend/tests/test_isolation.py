"""Tenant isolation and case-level access control tests."""

from uuid import uuid4

from app.core.security import get_password_hash
from app.models.entities import Case, Client, Institution, Role, Staff, User


def _setup(db, email, institution_id, role_code):
    role = db.query(Role).filter(Role.code == role_code).first()
    user = User(email=email, full_name="Test", password_hash=get_password_hash("Password123!"))
    db.add(user)
    db.flush()
    db.add(Staff(user_id=user.id, institution_id=institution_id, role_id=role.id))
    db.commit()
    return user


def _token(client, email):
    return client.post("/api/v1/auth/login", json={
        "email": email, "password": "Password123!",
    }).json()["access_token"]


def test_institution_cannot_see_other_institutions(client, db):
    inst_a = Institution(name="Firm A", crn="CRN-A", status="Approved")
    inst_b = Institution(name="Firm B", crn="CRN-B", status="Approved")
    db.add_all([inst_a, inst_b])
    db.flush()
    user_a = _setup(db, "a@firm.com", inst_a.id, "LEGAL_OFFICER")
    _setup(db, "b@firm.com", inst_b.id, "LEGAL_OFFICER")

    token = _token(client, "a@firm.com")
    response = client.get("/api/v1/institutions", headers={
        "Authorization": f"Bearer {token}"
    })
    assert response.status_code == 200
    ids = {item["id"] for item in response.json()["items"]}
    assert str(inst_a.id) in ids
    assert str(inst_b.id) not in ids


def test_cross_institution_case_access_denied(client, db):
    inst_a = Institution(name="Firm A", crn="CRN-A2", status="Approved")
    inst_b = Institution(name="Firm B", crn="CRN-B2", status="Approved")
    db.add_all([inst_a, inst_b])
    db.flush()
    _setup(db, "officer@firm.com", inst_a.id, "LEGAL_OFFICER")
    case = Case(institution_id=inst_b.id, case_number="CRN-2026-00001", title="Secret case")
    db.add(case)
    db.commit()

    token = _token(client, "officer@firm.com")
    response = client.get(f"/api/v1/cases/{case.id}", headers={
        "Authorization": f"Bearer {token}"
    })
    assert response.status_code == 403


def test_client_sees_only_own_cases(client, db):
    inst = Institution(name="Firm C", crn="CRN-C", status="Approved")
    db.add(inst)
    db.flush()
    role = db.query(Role).filter(Role.code == "CLIENT").first()
    user = User(email="client@firm.com", full_name="Client",
                password_hash=get_password_hash("Password123!"), crn="CLI-C-00001")
    db.add(user)
    db.flush()
    client_record = Client(user_id=user.id, institution_id=inst.id)
    db.add(client_record)
    db.flush()
    other = User(email="other@firm.com", full_name="Other",
                 password_hash=get_password_hash("Password123!"))
    db.add(other)
    db.flush()
    other_client = Client(user_id=other.id, institution_id=inst.id)
    db.add(other_client)
    db.flush()
    db.add(Case(institution_id=inst.id, case_number="CRN-C-1", title="Mine", client_id=client_record.id))
    db.add(Case(institution_id=inst.id, case_number="CRN-C-2", title="Not mine", client_id=other_client.id))
    db.commit()

    token = _token(client, "client@firm.com")
    response = client.get("/api/v1/cases", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 200
    titles = {item["title"] for item in response.json()["items"]}
    assert "Mine" in titles
    assert "Not mine" not in titles


def test_client_cannot_read_internal_notes(client, db):
    inst = Institution(name="Firm D", crn="CRN-D", status="Approved")
    db.add(inst)
    db.flush()
    role = db.query(Role).filter(Role.code == "CLIENT").first()
    user = User(email="clientd@firm.com", full_name="Client",
                password_hash=get_password_hash("Password123!"))
    db.add(user)
    db.flush()
    db.add(Staff(user_id=user.id, institution_id=inst.id, role_id=role.id))
    client_record = Client(user_id=user.id, institution_id=inst.id)
    db.add(client_record)
    db.flush()
    db.add(Case(institution_id=inst.id, case_number="CRN-D-1", title="Case", client_id=client_record.id))
    db.commit()

    token = _token(client, "clientd@firm.com")
    case = db.query(Case).first()
    response = client.get(f"/api/v1/cases/{case.id}/logs", headers={
        "Authorization": f"Bearer {token}"
    })
    assert response.status_code == 200
    assert all(item["visibility"] == "published" for item in response.json())
