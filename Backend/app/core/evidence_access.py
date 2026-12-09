from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.user import User
from app.models.uploaded_file import UploadedFile
from app.models.evidence_permission import EvidencePermission
from app.models.investigation import Investigation

SHAREABLE_ROLES = {"admin", "analyst"}


def can_view_evidence(db: Session, user: User, evidence: UploadedFile) -> bool:
    if evidence.uploaded_by == user.id:
        return True
    if user.role not in SHAREABLE_ROLES:
        return False
    return db.query(EvidencePermission.id).filter(
        EvidencePermission.evidence_id == evidence.id,
        EvidencePermission.granted_role == user.role,
        EvidencePermission.revoked_at.is_(None),
    ).first() is not None


def require_evidence_view(db: Session, user: User, evidence: UploadedFile) -> None:
    if not can_view_evidence(db, user, evidence):
        raise HTTPException(status_code=403, detail="Evidence access has not been granted by its owner")


def can_view_investigation(db: Session, user: User, investigation: Investigation) -> bool:
    if investigation.created_by == user.id:
        return True
    files = db.query(UploadedFile).filter(
        UploadedFile.investigation_id == investigation.id
    ).all()
    # An investigation with no attached evidence is private to its creator.
    return bool(files) and all(can_view_evidence(db, user, item) for item in files)


def require_investigation_view(db: Session, user: User, investigation: Investigation) -> None:
    if not can_view_investigation(db, user, investigation):
        raise HTTPException(status_code=403, detail="Investigation access has not been granted by its owner")


def require_investigation_owner(user: User, investigation: Investigation) -> None:
    if investigation.created_by != user.id:
        raise HTTPException(status_code=403, detail="Only the evidence owner can modify or analyze this investigation")
