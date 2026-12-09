from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, UniqueConstraint
from sqlalchemy.sql import func
from app.db.database import Base


class EvidencePermission(Base):
    """Role-based, owner-controlled view access to an individual evidence file."""
    __tablename__ = "evidence_permissions"
    __table_args__ = (
        UniqueConstraint("evidence_id", "granted_role", name="uq_evidence_role_permission"),
    )

    id = Column(Integer, primary_key=True, index=True)
    evidence_id = Column(Integer, ForeignKey("uploaded_files.id", ondelete="CASCADE"), nullable=False, index=True)
    owner_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    granted_role = Column(String(20), nullable=False)
    granted_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    revoked_at = Column(DateTime(timezone=True), nullable=True)
