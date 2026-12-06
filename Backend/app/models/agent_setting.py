from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String
from sqlalchemy.sql import func

from app.db.database import Base


class AgentSetting(Base):
    __tablename__ = "agent_settings"

    id = Column(Integer, primary_key=True, index=True)
    agent_key = Column(String(80), unique=True, nullable=False, index=True)
    agent_name = Column(String(120), nullable=False)
    enabled = Column(Boolean, nullable=False, default=True)
    updated_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
