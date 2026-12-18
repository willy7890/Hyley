"""Idempotent demo data seeder for the Law Suit showcase.

Populates every module described in the SRS / SDD / ERD with realistic records:
institutions, staff of every role, clients, cases, case logs, assignments,
invoices, payments, ledger, meetings, calendar, chat, eOffice documents,
signatures, notifications, support tickets, disbursements, audit and security
events, and verification documents awaiting admin approval.

Run:  python scripts/seed_demo.py
"""
from __future__ import annotations

import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from uuid import uuid4

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy.orm import Session  # noqa: E402

from app.core.database import SessionLocal  # noqa: E402
from app.core.security import get_password_hash  # noqa: E402
from app.models.entities import (  # noqa: E402
    AuditLog, BankAccount, CalendarEvent, Case, CaseAssignment, CaseLog,
    ChatMessage, ChatThread, Client, DisbursementRequest, Document,
    FinancialTransaction, Institution, InstitutionDocument, Invoice, Meeting,
    MeetingParticipant, Notification, NotificationDelivery, Payment, Role,
    SecurityEvent, SignatureRequest, Staff, SupportMessage, SupportTicket,
    User,
)

PW = "Demo1234!"
now = datetime.now(timezone.utc)


def dt(days: int = 0, hours: int = 0) -> datetime:
    return now + timedelta(days=days, hours=hours)


def get_or_create_user(db: Session, email: str, full_name: str, password: str = PW, **extra) -> User:
    u = db.query(User).filter(User.email == email).first()
    if not u:
        u = User(id=uuid4(), email=email, full_name=full_name,
                 password_hash=get_password_hash(password), is_active=True, **extra)
        db.add(u)
        db.flush()
    return u


def get_or_create_institution(db: Session, name: str, crn: str, status: str, tier: str) -> Institution:
    inst = db.query(Institution).filter(Institution.crn == crn).first()
    if not inst:
        inst = Institution(id=uuid4(), name=name, crn=crn, status=status,
                           subscription_tier=tier, email=f"admin@{crn.lower()}.example",
                           phone="+255700000001", address="Dar es Salaam, Tanzania")
        db.add(inst)
        db.flush()
    return inst


def add_once(db: Session, model, key: dict, **fields):
    obj = db.query(model).filter_by(**key).first()
    if obj:
        return obj, False
    obj = model(id=uuid4(), **key, **fields)
    db.add(obj)
    db.flush()
    return obj, True


def seed(db: Session) -> None:
    # ---- Roles -------------------------------------------------------------
    roles = {r.code: r for r in db.query(Role).all()}

    def staff_role(inst, user, code, title):
        add_once(db, Staff, {"institution_id": inst.id, "user_id": user.id},
                 role_id=roles[code].id, title=title, is_active=True)

    # ---- Institutions ------------------------------------------------------
    demo = get_or_create_institution(db, "Demo Legal Partners", "DEMO-2026", "Approved", "ULTIMATE")
    pending = get_or_create_institution(db, "Mwanzo Advocates", "MWA-2026", "Pending Verification", "FREE")
    db.flush()

    # ---- Staff of every role (SRS 2.2) -------------------------------------
    admin = get_or_create_user(db, "admin@demo-legal.example", "Amina Mtemi")
    admin.is_superadmin = False
    staff_role(demo, admin, "INSTITUTION_ADMIN", "Institution Administrator")

    partner = get_or_create_user(db, "partner@demo-legal.example", "Bakari Mzee")
    staff_role(demo, partner, "MANAGING_PARTNER", "Managing Partner")

    associate = get_or_create_user(db, "associate@demo-legal.example", "Chiku Hassan")
    staff_role(demo, associate, "ASSOCIATE_ADVOCATE", "Associate Advocate")

    officer = get_or_create_user(db, "officer@demo-legal.example", "Daudi Kato")
    staff_role(demo, officer, "LEGAL_OFFICER", "Legal Officer")

    reception = get_or_create_user(db, "reception@demo-legal.example", "Esha Mwangi")
    staff_role(demo, reception, "RECEPTIONIST", "Receptionist")

    accountant = get_or_create_user(db, "accountant@demo-legal.example", "Fadhil Salim")
    staff_role(demo, accountant, "ACCOUNTANT", "Accountant")
    db.flush()

    staff = {s.user_id: s for s in db.query(Staff).filter(Staff.institution_id == demo.id).all()}

    # ---- Clients & followers -----------------------------------------------
    c1u = get_or_create_user(db, "client1@example.com", "Hashim Juma", crn="CLI-1001")
    c2u = get_or_create_user(db, "client2@example.com", "Janet Mbweho", crn="CLI-1002")
    c3u = get_or_create_user(db, "client3@example.com", "Kamal Rajab", crn="CLI-1003")
    follower = get_or_create_user(db, "follower@example.com", "Asha Juma")
    with_pin = get_or_create_user(db, "client4@example.com", "Lina Popo", crn="CLI-1004")
    if not with_pin.pin_hash:
        with_pin.pin_hash = get_password_hash("2580")
    db.flush()

    clients = {}
    for u in (c1u, c2u, c3u, with_pin):
        cl, _ = add_once(db, Client, {"institution_id": demo.id, "user_id": u.id}, status="Active")
        clients[u.id] = cl
    db.flush()

    # ---- Cases (litigation, non-litigation, joint, closed) -----------------
    case1, _ = add_once(db, Case, {"case_number": "CIV-2026-001"},
                        institution_id=demo.id, client_id=clients[c1u.id].id,
                        title="Breach of contract — Supply agreement",
                        description="Claim for non-delivery under the 2025 supply contract.",
                        parties=[{"name": "Hashim Juma", "role": "Plaintiff"},
                                 {"name": "Sanaa Ltd", "role": "Defendant"}],
                        category="litigation", status="Open",
                        assigned_to=staff[associate.id].id, created_by=staff[reception.id].id,
                        opened_at=dt(-20))
    case2, _ = add_once(db, Case, {"case_number": "CIV-2026-002"},
                        institution_id=demo.id, client_id=clients[c3u.id].id,
                        title="Joint land dispute — Mbezi plot 14",
                        description="Joint matter with two Clients sharing the same CRN.",
                        parties=[{"name": "Kamal Rajab", "role": "Co-claimant"},
                                 {"name": "Hashim Juma", "role": "Co-claimant"}],
                        category="litigation", status="Open",
                        assigned_to=staff[partner.id].id, created_by=staff[reception.id].id,
                        opened_at=dt(-12))
    case3, _ = add_once(db, Case, {"case_number": "NPC-2026-003"},
                        institution_id=demo.id, client_id=clients[c2u.id].id,
                        title="Will drafting and probate advice",
                        description="Non-litigation succession planning engagement.",
                        category="non_litigation", status="Closed",
                        assigned_to=staff[officer.id].id, created_by=staff[partner.id].id,
                        opened_at=dt(-60), closed_at=dt(-5))
    db.flush()

    # Joint case: second Client and a follower
    if case2 not in clients[c1u.id].cases:
        clients[c1u.id].cases.append(case2)
    if follower not in case1.followers:
        case1.followers.append(follower)

    for case, staff_user, note in [
        (case1, associate, "Assigned for pleadings and court attendance"),
        (case2, partner, "Lead counsel for joint matter"),
        (case3, officer, "Drafting and client meetings"),
    ]:
        add_once(db, CaseAssignment, {"case_id": case.id, "staff_id": staff[staff_user.id].id},
                 assigned_by=staff[admin.id].id, role_note=note, assigned_at=dt(-10))

    for case, author, visibility, kind, title, content in [
        (case1, reception, "published", "update", "Case registered", "Your case has been registered and is under review."),
        (case1, associate, "published", "update", "Filing date proposed", "Please confirm the proposed filing date of 12 January."),
        (case1, associate, "internal", "note", "Internal note", "Client appears cooperative; check the delivery receipts."),
        (case1, associate, "internal", "minute", "Meeting minutes", "Discussed settlement options with the Client."),
        (case2, partner, "published", "hearing", "First hearing", "First hearing scheduled at the High Court."),
        (case3, officer, "published", "update", "Draft sent", "Draft will shared with the Client for review."),
    ]:
        add_once(db, CaseLog, {"case_id": case.id, "title": title, "content": content},
                 author_id=author.id, visibility=visibility, entry_type=kind, created_at=dt(-7))

    # ---- Invoices, payments, ledger ----------------------------------------
    inv1, _ = add_once(db, Invoice, {"institution_id": demo.id, "number": "INV-2026-001"},
                       case_id=case1.id, client_id=clients[c1u.id].id, amount=150000,
                       currency="TZS", status="Paid", description="Legal fees — contract claim",
                       issued_at=dt(-18), due_at=dt(-11), paid_at=dt(-15))
    inv2, _ = add_once(db, Invoice, {"institution_id": demo.id, "number": "INV-2026-002"},
                       case_id=case2.id, client_id=clients[c3u.id].id, amount=250000,
                       currency="TZS", status="Pending", description="Land dispute fees",
                       issued_at=dt(-6), due_at=dt(8))
    inv3, _ = add_once(db, Invoice, {"institution_id": demo.id, "number": "INV-2026-003"},
                       case_id=case3.id, client_id=clients[c2u.id].id, amount=90000,
                       currency="TZS", status="Expired", description="Probate advisory fees",
                       issued_at=dt(-45), due_at=dt(-15))
    add_once(db, Payment, {"invoice_id": inv1.id, "transaction_id": "TXN-DEMO-0001"},
             amount=150000, status="Completed", method="bank_transfer",
             verified_by=accountant.id, verified_at=dt(-15), created_at=dt(-15))
    add_once(db, FinancialTransaction, {"institution_id": demo.id, "reference_type": "payment",
                                        "reference_id": inv1.id},
             kind="institution_funds", direction="credit", amount=150000,
             description="Payment for invoice INV-2026-001", created_at=dt(-15))
    add_once(db, FinancialTransaction, {"institution_id": demo.id, "reference_type": "subscription"},
             kind="platform_revenue", direction="credit", amount=99,
             description="ULTIMATE plan subscription", created_at=dt(-25))

    bank, _ = add_once(db, BankAccount, {"institution_id": demo.id, "account_number": "010123456789"},
                       bank_name="CRDB Bank", account_holder="Demo Legal Partners", is_primary=True)
    add_once(db, DisbursementRequest, {"institution_id": demo.id, "amount": 100000},
             bank_account_id=bank.id, reason="Withdrawal of collected client funds",
             status="Pending", created_at=dt(-2))

    # ---- Meetings, calendar, chat ------------------------------------------
    meet, _ = add_once(db, Meeting, {"institution_id": demo.id, "title": "Case review — CIV-2026-001"},
                       case_id=case1.id, description="Review filed documents and next steps.",
                       starts_at=dt(2), ends_at=dt(2, hours=1), location="Office / Online",
                       meeting_url="https://meet.demo.local/civ-2026-001", created_by=partner.id)
    add_once(db, MeetingParticipant, {"meeting_id": meet.id, "user_id": c1u.id}, status="Accepted")
    add_once(db, MeetingParticipant, {"meeting_id": meet.id, "user_id": associate.id}, status="Accepted")
    add_once(db, CalendarEvent, {"institution_id": demo.id, "user_id": associate.id,
                                 "title": "Court visit — High Court"},
             starts_at=dt(3), ends_at=dt(3, hours=2), event_type="court_visit", related_id=case1.id)

    thread, _ = add_once(db, ChatThread, {"institution_id": demo.id, "case_id": case1.id,
                                          "title": "CIV-2026-001 — Client chat"})
    if associate not in thread.participants:
        thread.participants.append(associate)
    if c1u not in thread.participants:
        thread.participants.append(c1u)
    add_once(db, ChatMessage, {"thread_id": thread.id, "sender_id": c1u.id,
                               "content": "Good morning, any update on the filing?"},
             visibility="published", created_at=dt(-1))
    add_once(db, ChatMessage, {"thread_id": thread.id, "sender_id": associate.id,
                               "content": "Filing is scheduled; I will share the receipt shortly."},
             visibility="published", created_at=dt(-1, hours=-1))

    # ---- eOffice documents & signatures ------------------------------------
    doc, _ = add_once(db, Document, {"institution_id": demo.id, "title": "Filed plaint — CIV-2026-001"},
                      case_id=case1.id, uploader_id=associate.id,
                      storage_key=f"demo/{case1.id}/plaint.pdf", mime_type="application/pdf",
                      size_bytes=248000, visibility="client_visible", category="case_document")
    add_once(db, Document, {"institution_id": demo.id, "title": "eOffice Record — Case archive 2025"},
             uploader_id=partner.id, storage_key="demo/eoffice/records-2025.zip",
             category="eoffice_record", visibility="internal")
    add_once(db, Document, {"institution_id": demo.id, "title": "Library — Citation templates"},
             uploader_id=officer.id, storage_key="demo/eoffice/library-templates.docx",
             category="library", visibility="internal")
    add_once(db, SignatureRequest, {"document_id": doc.id, "institution_id": demo.id,
                                    "signer_email": c1u.email}, status="Pending", created_at=dt(-1))

    # ---- Notifications (SMS/email must not contain case details) -----------
    for user, title, body, read in [
        (associate, "New case assigned", "A case has been assigned to you. Open the app for details.", False),
        (partner, "Meeting confirmed", "A meeting invitee confirmed the proposed time.", True),
        (c1u, "Invoice paid", "Your payment was received. Open the app to view the receipt.", False),
        (c1u, "Case update", "A new update was published to your case.", False),
        (admin, "Institution pending", "A new institution is awaiting verification.", False),
    ]:
        note, created = add_once(db, Notification, {"user_id": user.id, "title": title, "body": body},
                                 institution_id=demo.id, type="in_app", is_read=read, created_at=dt(-1))
        if created:
            for ch in ("in_app", "email", "sms", "push"):
                db.add(NotificationDelivery(id=uuid4(), notification_id=note.id, channel=ch,
                                            status="Delivered", sent_at=dt(-1)))

    # ---- Support tickets & feedback ----------------------------------------
    t1, _ = add_once(db, SupportTicket, {"institution_id": demo.id, "requester_id": c1u.id,
                                         "subject": "Cannot download invoice receipt"},
                     category="payment", priority="High", status="Open", created_at=dt(-1))
    t2, _ = add_once(db, SupportTicket, {"institution_id": demo.id, "requester_id": associate.id,
                                         "subject": "Password reset assistance"},
                     category="technical", priority="Medium", status="Resolved",
                     created_at=dt(-9), resolved_at=dt(-8))
    add_once(db, SupportMessage, {"ticket_id": t1.id, "sender_id": c1u.id,
                                  "content": "The download button shows an error."}, created_at=dt(-1))
    add_once(db, SupportMessage, {"ticket_id": t2.id, "sender_id": admin.id,
                                  "content": "Your password has been reset successfully."}, created_at=dt(-8))

    # ---- Verification documents awaiting approval --------------------------
    add_once(db, InstitutionDocument, {"institution_id": pending.id,
                                       "document_type": "business_licence"},
             storage_key="verification/mwanzo/licence.pdf", file_name="business-licence.pdf",
             status="Pending", created_at=dt(-2))
    add_once(db, InstitutionDocument, {"institution_id": pending.id, "document_type": "nin"},
             storage_key="verification/mwanzo/nin.pdf", file_name="nin.pdf",
             status="Pending", created_at=dt(-2))
    add_once(db, InstitutionDocument, {"institution_id": pending.id,
                                       "document_type": "certificate_of_incorporation"},
             storage_key="verification/mwanzo/cert.pdf", file_name="certificate.pdf",
             status="More Information Required", rejection_reason="Scanned copy is unreadable.",
             created_at=dt(-3))

    # ---- Extra demo clients/users (make system look active) ----------------
    extra_clients = []
    client_names = [
        ("client5@example.com","Neema Mushi","CLI-1005"),
        ("client6@example.com","Omari Jengo","CLI-1006"),
        ("client7@example.com","Prisca Kweka","CLI-1007"),
        ("client8@example.com","Ramadhani Ally","CLI-1008"),
        ("client9@example.com","Sophia Lema","CLI-1009"),
        ("client10@example.com","Tumaini Komba","CLI-1010"),
        ("client11@example.com","Upendo Mollel","CLI-1011"),
        ("client12@example.com","Victor Nyoni","CLI-1012"),
        ("client13@example.com","Wema Chacha","CLI-1013"),
        ("client14@example.com","Yusuph Mfinanga","CLI-1014"),
        ("client15@example.com","Zainab Mrope","CLI-1015"),
        ("client16@example.com","Abel Mwakasege","CLI-1016"),
    ]
    for em, nm, crn in client_names:
        u = get_or_create_user(db, em, nm, crn=crn)
        cl, _ = add_once(db, Client, {"institution_id": demo.id, "user_id": u.id}, status="Active")
        extra_clients.append((u, cl))
    db.flush()

    # ---- More cases --------------------------------------------------------
    more_cases_data = [
        ("CIV-2026-004","Employment termination dispute","Unfair termination claim against former employer.","litigation","Open", associate, reception, extra_clients[0][1], -9),
        ("CIV-2026-005","Commercial debt recovery","Recovery of outstanding invoices from supplier.","litigation","Open", partner, admin, extra_clients[1][1], -14),
        ("CIV-2026-006","Tenancy eviction notice","Landlord seeking lawful eviction order.","litigation","Closed", officer, reception, extra_clients[2][1], -40),
        ("NPC-2026-007","Company registration advisory","Non-litigation advisory for new company setup.","non_litigation","Open", officer, partner, extra_clients[3][1], -6),
        ("CIV-2026-008","Motor accident compensation","Personal injury compensation claim.","litigation","Open", associate, reception, extra_clients[4][1], -3),
        ("FAM-2026-009","Child custody agreement","Custody and maintenance agreement drafting.","non_litigation","Open", partner, admin, extra_clients[5][1], -11),
    ]
    more_cases = []
    for num,title,desc,cat,status,assignee,creator,client_obj,days_ago in more_cases_data:
        c, _ = add_once(db, Case, {"case_number": num},
                        institution_id=demo.id, client_id=client_obj.id, title=title,
                        description=desc, category=cat, status=status,
                        assigned_to=staff[assignee.id].id, created_by=staff[creator.id].id,
                        opened_at=dt(days_ago), closed_at=dt(-2) if status=="Closed" else None)
        more_cases.append(c)
        add_once(db, CaseAssignment, {"case_id": c.id, "staff_id": staff[assignee.id].id},
                 assigned_by=staff[admin.id].id, role_note="Assigned for handling", assigned_at=dt(days_ago+1))
        add_once(db, CaseLog, {"case_id": c.id, "title": "Case registered", "content": f"{title} was registered and assigned."},
                 author_id=creator.id, visibility="published", entry_type="update", created_at=dt(days_ago))
        add_once(db, CaseLog, {"case_id": c.id, "title": "Progress update", "content": "Documents reviewed and next step scheduled."},
                 author_id=assignee.id, visibility="published", entry_type="update", created_at=dt(days_ago+2))
        add_once(db, CaseLog, {"case_id": c.id, "title": "Internal review note", "content": "Internal strategy note for the legal team."},
                 author_id=assignee.id, visibility="internal", entry_type="note", created_at=dt(days_ago+3))
    db.flush()

    # ---- More invoices/payments --------------------------------------------
    inv4, _ = add_once(db, Invoice, {"institution_id": demo.id, "number": "INV-2026-004"},
                       case_id=more_cases[0].id, client_id=extra_clients[0][1].id, amount=180000,
                       currency="TZS", status="Paid", description="Employment dispute filing fees",
                       issued_at=dt(-8), due_at=dt(-1), paid_at=dt(-2))
    inv5, _ = add_once(db, Invoice, {"institution_id": demo.id, "number": "INV-2026-005"},
                       case_id=more_cases[1].id, client_id=extra_clients[1][1].id, amount=320000,
                       currency="TZS", status="Pending", description="Debt recovery retainer",
                       issued_at=dt(-5), due_at=dt(10))
    inv6, _ = add_once(db, Invoice, {"institution_id": demo.id, "number": "INV-2026-006"},
                       case_id=more_cases[4].id, client_id=extra_clients[4][1].id, amount=75000,
                       currency="TZS", status="Pending", description="Accident claim consultation",
                       issued_at=dt(-2), due_at=dt(12))
    add_once(db, Payment, {"invoice_id": inv4.id, "transaction_id": "TXN-DEMO-0002"},
             amount=180000, status="Completed", method="mobile_money",
             verified_by=accountant.id, verified_at=dt(-2), created_at=dt(-2))
    add_once(db, FinancialTransaction, {"institution_id": demo.id, "reference_type": "payment",
                                        "reference_id": inv4.id},
             kind="institution_funds", direction="credit", amount=180000,
             description="Payment for invoice INV-2026-004", created_at=dt(-2))

    # ---- More meetings & calendar ------------------------------------------
    meet2, _ = add_once(db, Meeting, {"institution_id": demo.id, "title": "Client consultation — debt recovery"},
                        case_id=more_cases[1].id, description="Discuss evidence and demand notice.",
                        starts_at=dt(1, hours=2), ends_at=dt(1, hours=3), location="Office Room 2",
                        meeting_url="https://meet.demo.local/debt-2026-005", created_by=partner.id)
    add_once(db, MeetingParticipant, {"meeting_id": meet2.id, "user_id": extra_clients[1][0].id}, status="Invited")
    add_once(db, MeetingParticipant, {"meeting_id": meet2.id, "user_id": partner.id}, status="Accepted")
    meet3, _ = add_once(db, Meeting, {"institution_id": demo.id, "title": "Internal strategy — custody case"},
                        case_id=more_cases[5].id, description="Prepare custody proposal.",
                        starts_at=dt(-1), ends_at=dt(-1, hours=-1), location="Virtual",
                        meeting_url="https://meet.demo.local/fam-2026-009", created_by=partner.id)
    add_once(db, MeetingParticipant, {"meeting_id": meet3.id, "user_id": partner.id}, status="Accepted")
    add_once(db, MeetingParticipant, {"meeting_id": meet3.id, "user_id": officer.id}, status="Accepted")
    for title, evtype, days_ahead, uid in [
        ("Filing deadline — CIV-2026-004", "deadline", 4, associate.id),
        ("Client follow-up call", "reminder", 1, reception.id),
        ("Court mention — CIV-2026-005", "court_visit", 6, partner.id),
        ("Invoice due review", "reminder", 2, accountant.id),
    ]:
        add_once(db, CalendarEvent, {"institution_id": demo.id, "user_id": uid, "title": title},
                 starts_at=dt(days_ahead), ends_at=dt(days_ahead, hours=1), event_type=evtype)

    # ---- More chat threads/messages ----------------------------------------
    thread2, _ = add_once(db, ChatThread, {"institution_id": demo.id, "case_id": more_cases[0].id,
                                           "title": "CIV-2026-004 — Employment case chat"})
    for p in (associate, extra_clients[0][0]):
        if p not in thread2.participants: thread2.participants.append(p)
    chat_msgs = [
        (thread2.id, extra_clients[0][0].id, "Hello, I have uploaded my employment contract.", -2, 0),
        (thread2.id, associate.id, "Thank you, I have received it. We will review today.", -2, 1),
        (thread2.id, extra_clients[0][0].id, "When should we expect the first hearing date?", -1, 2),
        (thread2.id, associate.id, "I will confirm after filing this week.", -1, 3),
        (thread.id, c1u.id, "I also wanted to ask about the invoice receipt.", 0, -5),
        (thread.id, associate.id, "The receipt is available under Invoices. I can resend it too.", 0, -4),
    ]
    for tid, sid, content, day, hour in chat_msgs:
        add_once(db, ChatMessage, {"thread_id": tid, "sender_id": sid, "content": content},
                 visibility="published", created_at=dt(day, hours=hour))

    # ---- More documents & signatures ---------------------------------------
    docs_extra = [
        ("Employment contract — CIV-2026-004", more_cases[0].id, associate.id, "demo/docs/employment-contract.pdf", "case_document", "client_visible"),
        ("Demand notice — CIV-2026-005", more_cases[1].id, partner.id, "demo/docs/demand-notice.pdf", "case_document", "internal"),
        ("Court filing receipt — CIV-2026-001", case1.id, reception.id, "demo/docs/filing-receipt.pdf", "case_document", "client_visible"),
        ("Custody proposal draft", more_cases[5].id, officer.id, "demo/docs/custody-draft.docx", "case_document", "internal"),
        ("eOffice Record — Case archive 2024", None, partner.id, "demo/eoffice/records-2024.zip", "eoffice_record", "internal"),
        ("Library — Limitation periods guide", None, officer.id, "demo/eoffice/limitation-guide.pdf", "library", "internal"),
    ]
    created_docs = []
    for title, cid, uploader, skey, cat, vis in docs_extra:
        d, _ = add_once(db, Document, {"institution_id": demo.id, "title": title},
                        case_id=cid, uploader_id=uploader, storage_key=skey,
                        mime_type="application/pdf", size_bytes=120000, visibility=vis, category=cat)
        created_docs.append(d)

    # more signatures (different statuses)
    sigs = [
        (created_docs[0].id, extra_clients[0][0].email, "Pending", None),
        (created_docs[2].id, c1u.email, "Signed", "Hashim Juma"),
        (doc.id, c2u.email, "Pending", None),
        (created_docs[3].id, extra_clients[5][0].email, "Declined", None),
    ]
    for did, signer, status, sigdata in sigs:
        add_once(db, SignatureRequest, {"document_id": did, "institution_id": demo.id, "signer_email": signer, "status": status},
                 signature_data=sigdata, signed_at=dt(-1) if status=="Signed" else None, created_at=dt(-3))

    # ---- More notifications ------------------------------------------------
    notif_rows = [
        (partner, "Invoice overdue reminder", "An invoice is past due. Open the app for details.", False),
        (accountant, "Payment received", "A client payment was recorded and awaits review.", False),
        (reception, "New client registered", "A new client profile was created.", True),
        (officer, "Document uploaded", "A new document was uploaded to your case.", False),
        (associate, "Meeting reminder", "You have an upcoming meeting. Open the app for details.", False),
        (c2u, "Case status update", "Your case status was updated.", False),
        (c3u, "Meeting invitation", "You were invited to a meeting. Open the app for details.", True),
        (extra_clients[0][0], "Case registered", "Your case has been registered successfully.", False),
        (extra_clients[1][0], "Invoice issued", "A new invoice was issued. Open the app for details.", False),
        (admin, "Support ticket opened", "A new support ticket requires attention.", False),
    ]
    for user, title, body, read in notif_rows:
        note, created = add_once(db, Notification, {"user_id": user.id, "title": title, "body": body},
                                 institution_id=demo.id, type="in_app", is_read=read, created_at=dt(-1))
        if created:
            for ch in ("in_app", "email"):
                db.add(NotificationDelivery(id=uuid4(), notification_id=note.id, channel=ch,
                                            status="Delivered", sent_at=dt(-1)))

    # ---- More support tickets ----------------------------------------------
    t3, _ = add_once(db, SupportTicket, {"institution_id": demo.id, "requester_id": extra_clients[0][0].id,
                                         "subject": "Need help accessing case documents"},
                     category="support", priority="Low", status="In Progress", created_at=dt(-3))
    t4, _ = add_once(db, SupportTicket, {"institution_id": demo.id, "requester_id": partner.id,
                                         "subject": "Request for additional storage"},
                     category="technical", priority="Medium", status="Open", created_at=dt(-2))
    t5, _ = add_once(db, SupportTicket, {"institution_id": demo.id, "requester_id": c2u.id,
                                         "subject": "Invoice amount clarification"},
                     category="billing", priority="High", status="Resolved", created_at=dt(-6), resolved_at=dt(-5))
    for tid, sid, content, days_ago in [
        (t3.id, extra_clients[0][0].id, "I cannot open the shared document link.", -3),
        (t3.id, admin.id, "We are checking your access permissions now.", -2),
        (t4.id, partner.id, "Our eOffice records are growing and we need more space.", -2),
        (t5.id, c2u.id, "The amount seems different from what we agreed.", -6),
        (t5.id, accountant.id, "The invoice was corrected and resent. Thank you.", -5),
    ]:
        add_once(db, SupportMessage, {"ticket_id": tid, "sender_id": sid, "content": content}, created_at=dt(days_ago))

    # ---- More audit & security events --------------------------------------
    audit_rows = [
        (admin.id, "INSTITUTION_APPROVED", "institution", demo.id, -25),
        (partner.id, "CASE_ASSIGNED", "case", case2.id, -12),
        (associate.id, "DOCUMENT_UPLOADED", "document", doc.id, -5),
        (accountant.id, "INVOICE_ISSUED", "invoice", inv2.id, -6),
        (reception.id, "CLIENT_CREATED", "client", extra_clients[0][1].id, -9),
        (officer.id, "CASE_CLOSED", "case", case3.id, -5),
        (admin.id, "USER_ROLE_UPDATED", "user", associate.id, -4),
        (partner.id, "MEETING_CREATED", "meeting", meet2.id, -1),
    ]
    for actor, action, etype, eid, days_ago in audit_rows:
        add_once(db, AuditLog, {"institution_id": demo.id, "action": action, "entity_type": etype, "entity_id": eid, "actor_id": actor},
                 ip_address="192.168.1.20", created_at=dt(days_ago))

    for etype, sev, detail, ip, days_ago in [
        ("LOGIN_SUCCESS", "LOW", {"email": "partner@demo-legal.example"}, "10.0.0.2", -1),
        ("PASSWORD_RESET_REQUESTED", "MEDIUM", {"email": "associate@demo-legal.example"}, "10.0.0.8", -4),
        ("OTP_VERIFIED", "LOW", {"destination": "CLI-1001"}, "10.0.0.6", -1),
        ("PERMISSION_DENIED", "MEDIUM", {"path": "/api/v1/admin/users"}, "10.0.0.9", -2),
    ]:
        add_once(db, SecurityEvent, {"event_type": etype, "severity": sev, "institution_id": demo.id},
                 details=detail, ip_address=ip, created_at=dt(days_ago))

    db.commit()
    print("Demo data seeded successfully.")


if __name__ == "__main__":
    db = SessionLocal()
    try:
        seed(db)
    finally:
        db.close()
