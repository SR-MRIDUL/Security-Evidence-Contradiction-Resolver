from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.db.database import get_db
from app.dependencies.auth import get_current_user
from app.models.user import User
from app.models.agent_setting import AgentSetting

router = APIRouter(prefix="/api/admin", tags=["Administration"])


def require_admin(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Administrator access required")
    return current_user


@router.get("/users")
def list_users(
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    users = db.query(User).order_by(User.created_at.desc()).all()
    return [{
        "id": user.id,
        "full_name": user.full_name,
        "email": user.email,
        "role": user.role,
        "is_active": user.is_active,
        "created_at": user.created_at,
    } for user in users]


@router.patch("/users/{user_id}/role")
def update_user_role(
    user_id: int,
    payload: dict,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    role = payload.get("role")
    if role not in {"user", "analyst", "admin"}:
        raise HTTPException(status_code=422, detail="Role must be user, analyst or admin")
    target = db.query(User).filter(User.id == user_id).first()
    if target is None:
        raise HTTPException(status_code=404, detail="User not found")
    if target.id == admin.id and role != "admin":
        raise HTTPException(status_code=400, detail="You cannot remove your own administrator role")
    if target.role == "admin" and role != "admin":
        active_admins = db.query(User).filter(User.role == "admin", User.is_active.is_(True)).count()
        if active_admins <= 1:
            raise HTTPException(status_code=400, detail="At least one active administrator must remain")
    target.role = role
    db.commit()
    db.refresh(target)
    return {"message": "User role updated", "user_id": target.id, "role": target.role}


@router.patch("/users/{user_id}/status")
def update_user_status(
    user_id: int,
    payload: dict,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    is_active = payload.get("is_active")
    if not isinstance(is_active, bool):
        raise HTTPException(status_code=422, detail="is_active must be true or false")
    target = db.query(User).filter(User.id == user_id).first()
    if target is None:
        raise HTTPException(status_code=404, detail="User not found")
    if target.id == admin.id and not is_active:
        raise HTTPException(status_code=400, detail="You cannot deactivate your own account")
    if target.role == "admin" and not is_active:
        active_admins = db.query(User).filter(User.role == "admin", User.is_active.is_(True)).count()
        if active_admins <= 1:
            raise HTTPException(status_code=400, detail="At least one active administrator must remain")
    target.is_active = is_active
    db.commit()
    return {"message": "User status updated", "user_id": target.id, "is_active": target.is_active}


# The final reconciler remains mandatory so every investigation has a consolidated report.
AGENT_CATALOG = [
    {"key": "log_analyzer", "name": "Log Analyzer", "description": "Normalizes and summarizes uploaded security events."},
    {"key": "evidence_correlator", "name": "Evidence Correlation", "description": "Links records sharing users, IPs and other identifiers."},
    {"key": "contradiction_detector", "name": "Contradiction Detector", "description": "Finds potentially conflicting evidence across events."},
    {"key": "threat_indicator_detector", "name": "Malware & Ransomware Indicator Detector", "description": "Checks event text for configured security indicators."},
    {"key": "timeline_reconstructor", "name": "Timeline Reconstructor", "description": "Orders evidence chronologically."},
    {"key": "evidence_reconciler", "name": "Evidence Reconciliation", "description": "Produces the consolidated report; required for report integrity."},
]


def _ensure_agent_settings(db: Session):
    existing = {row.agent_key for row in db.query(AgentSetting).all()}
    for agent in AGENT_CATALOG:
        if agent["key"] not in existing:
            db.add(AgentSetting(agent_key=agent["key"], agent_name=agent["name"], enabled=True))
    if len(existing) < len(AGENT_CATALOG):
        db.commit()



@router.get("/agents")
def list_agent_settings(
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    _ensure_agent_settings(db)
    settings_by_key = {row.agent_key: row for row in db.query(AgentSetting).all()}
    return [{
        **agent,
        "enabled": settings_by_key[agent["key"]].enabled,
        "required": agent["key"] == "evidence_reconciler",
        "updated_at": settings_by_key[agent["key"]].updated_at,
    } for agent in AGENT_CATALOG]


@router.patch("/agents/{agent_key}")
def update_agent_setting(
    agent_key: str,
    payload: dict,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    catalog_item = next((item for item in AGENT_CATALOG if item["key"] == agent_key), None)
    if catalog_item is None:
        raise HTTPException(status_code=404, detail="Agent not found")
    if agent_key == "evidence_reconciler" and payload.get("enabled") is False:
        raise HTTPException(status_code=400, detail="Evidence Reconciliation must remain enabled to produce a complete report")
    enabled = payload.get("enabled")
    if not isinstance(enabled, bool):
        raise HTTPException(status_code=422, detail="enabled must be true or false")
    _ensure_agent_settings(db)
    setting = db.query(AgentSetting).filter(AgentSetting.agent_key == agent_key).first()
    setting.enabled = enabled
    setting.updated_by = admin.id
    db.commit()
    db.refresh(setting)
    return {"message": "Agent setting updated", "key": setting.agent_key, "enabled": setting.enabled}
