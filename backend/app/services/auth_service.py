from datetime import datetime, timezone
import logging

from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import create_access_token, hash_password, verify_password
from app.models.user import User


logger = logging.getLogger(__name__)


def bootstrap_admin_user(db: Session) -> None:
    """Create an initial admin user only if configured via env and no users exist."""
    if not settings.bootstrap_admin_password:
        return
    existing_count = db.query(User).count()
    if existing_count > 0:
        return

    admin = User(
        username=settings.bootstrap_admin_username,
        email=settings.bootstrap_admin_email,
        full_name="HealOps Administrator",
        hashed_password=hash_password(settings.bootstrap_admin_password),
        role="admin",
        is_active=True,
    )
    db.add(admin)
    db.commit()
    logger.info("Bootstrapped initial admin user '%s'", admin.username)


def authenticate_user(db: Session, username: str, password: str) -> User | None:
    user = db.query(User).filter(User.username == username).first()
    if user is None or not user.is_active:
        return None
    if not verify_password(password, user.hashed_password):
        return None
    user.last_login_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(user)
    return user


def issue_token_for_user(user: User) -> tuple[str, int]:
    token = create_access_token(subject=user.username, role=user.role)
    return token, settings.access_token_expire_minutes * 60
