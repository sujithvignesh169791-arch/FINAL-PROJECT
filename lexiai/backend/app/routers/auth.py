import hashlib
import logging
import secrets
from datetime import datetime, timedelta
from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.models.user import PasswordResetToken, User
from app.schemas.auth import (
    PasswordChange,
    PasswordResetConfirm,
    PasswordResetRequest,
    UserCreate,
    UserResponse,
    UserUpdate,
    Token,
)
from app.core.security import verify_password, get_password_hash, create_access_token
from app.core.config import settings
from app.services.auth_service import get_current_user

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/auth", tags=["auth"])

def _password_byte_length_ok(password: str) -> bool:
    return len(password.encode("utf-8")) <= 72

def _hash_reset_token(token: str) -> str:
    material = f"{settings.SECRET_KEY}:{token}".encode("utf-8")
    return hashlib.sha256(material).hexdigest()

def _issue_token(user: User) -> Token:
    access_token_expires = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = create_access_token(
        data={"sub": user.email}, expires_delta=access_token_expires
    )
    return Token(access_token=access_token, token_type="bearer")

@router.post("/signup", response_model=UserResponse)
def signup(user: UserCreate, db: Session = Depends(get_db)):
    if not _password_byte_length_ok(user.password):
        raise HTTPException(status_code=422, detail="Password must be 72 bytes or fewer")

    db_user = db.query(User).filter(User.email == user.email).first()
    if db_user:
        raise HTTPException(status_code=400, detail="Email already registered")

    full_name = (user.full_name or "").strip() or None
    new_user = User(
        email=user.email,
        hashed_password=get_password_hash(user.password),
        full_name=full_name,
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    return new_user

@router.post("/login", response_model=Token)
async def login(request: Request, db: Session = Depends(get_db)):
    username = ""
    password = ""
    content_type = request.headers.get("content-type", "")
    if "application/json" in content_type:
        body = await request.json()
        if isinstance(body, dict):
            username = str(body.get("username") or body.get("email") or "").strip()
            password = str(body.get("password") or "")
    else:
        form = await request.form()
        username = str(form.get("username") or form.get("email") or "").strip()
        password = str(form.get("password") or "")

    if not username or not password:
        raise HTTPException(status_code=422, detail="Email and password are required")

    user = db.query(User).filter(User.email == username).first()
    if not user or not verify_password(password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return _issue_token(user)

@router.get("/me", response_model=UserResponse)
def read_users_me(current_user: User = Depends(get_current_user)):
    return current_user

@router.patch("/me", response_model=UserResponse)
def update_profile(
    payload: UserUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        if isinstance(value, str):
            value = value.strip() or None
        setattr(current_user, field, value)
    db.add(current_user)
    db.commit()
    db.refresh(current_user)
    return current_user

@router.post("/change-password")
def change_password(
    payload: PasswordChange,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not _password_byte_length_ok(payload.new_password):
        raise HTTPException(status_code=422, detail="Password must be 72 bytes or fewer")
    if not verify_password(payload.current_password, current_user.hashed_password):
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    current_user.hashed_password = get_password_hash(payload.new_password)
    db.add(current_user)
    db.commit()
    return {"status": "success", "message": "Password updated"}

@router.post("/forgot-password")
def forgot_password(payload: PasswordResetRequest, db: Session = Depends(get_db)):
    """
    Always returns the same message so callers cannot tell whether an email is registered.
    Email delivery is not configured. A usable reset token is returned only outside production
    so local development can complete the flow without exposing tokens on the public API.
    """
    message = (
        "If an account with that email exists, a password reset has been prepared. "
        "This server does not send email. Sign in and change the password from Profile, "
        "or use a reset token issued in a non-production environment."
    )
    response = {"message": message, "delivery": "email_not_configured"}
    user = db.query(User).filter(User.email == payload.email).first()
    if not user:
        return response

    raw_token = secrets.token_urlsafe(32)
    db.query(PasswordResetToken).filter(
        PasswordResetToken.user_id == user.id,
        PasswordResetToken.used.is_(False),
    ).update({"used": True})
    db.add(PasswordResetToken(
        user_id=user.id,
        token_hash=_hash_reset_token(raw_token),
        expires_at=datetime.utcnow() + timedelta(minutes=30),
        used=False,
    ))
    db.commit()
    logger.info("Password reset token issued for user id %s", user.id)

    if settings.ENVIRONMENT.lower() != "production":
        response["reset_token"] = raw_token
    return response

@router.post("/reset-password")
def reset_password(payload: PasswordResetConfirm, db: Session = Depends(get_db)):
    if not _password_byte_length_ok(payload.new_password):
        raise HTTPException(status_code=422, detail="Password must be 72 bytes or fewer")

    token_row = db.query(PasswordResetToken).filter(
        PasswordResetToken.token_hash == _hash_reset_token(payload.token),
        PasswordResetToken.used.is_(False),
    ).first()
    if not token_row or token_row.expires_at < datetime.utcnow():
        raise HTTPException(status_code=400, detail="Reset token is invalid or expired")

    user = db.query(User).filter(User.id == token_row.user_id).first()
    if not user:
        raise HTTPException(status_code=400, detail="Reset token is invalid or expired")

    user.hashed_password = get_password_hash(payload.new_password)
    token_row.used = True
    db.add(user)
    db.add(token_row)
    db.commit()
    return {"status": "success", "message": "Password has been reset. You can sign in."}

@router.post("/logout")
def logout(current_user: User = Depends(get_current_user)):
    """JWT logout is enforced by discarding the token on the client."""
    return {"status": "success", "message": f"Signed out {current_user.email}"}
