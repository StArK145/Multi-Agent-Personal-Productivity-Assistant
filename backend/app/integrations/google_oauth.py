import asyncio
from datetime import datetime, timedelta, timezone
from urllib.parse import urlencode
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import RedirectResponse
from google.auth.transport.requests import Request as GoogleAuthRequest
from google.oauth2.credentials import Credentials
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.security import (
    create_access_token,
    decode_access_token,
    decrypt_token,
    encrypt_token,
    get_current_user,
)
from app.config import get_settings
from app.db.database import get_db
from app.db.models import GoogleToken, User

router = APIRouter(prefix="/integrations/google", tags=["google-oauth"])

GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"

GOOGLE_SCOPES = [
    "https://www.googleapis.com/auth/calendar",
    "https://www.googleapis.com/auth/gmail.readonly",
    "https://www.googleapis.com/auth/gmail.compose",
    "openid",
    "https://www.googleapis.com/auth/userinfo.email",
]


class AuthorizeResponse(BaseModel):
    authorization_url: str


class GoogleStatusResponse(BaseModel):
    connected: bool
    scopes: list[str] = []
    expiry: datetime | None = None


def _ensure_google_configured() -> None:
    settings = get_settings()
    if not settings.GOOGLE_CLIENT_ID or not settings.GOOGLE_CLIENT_SECRET:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Google OAuth client credentials are not configured.",
        )


@router.get("/authorize", response_model=AuthorizeResponse)
async def authorize_google(
    current_user: User = Depends(get_current_user),
) -> AuthorizeResponse:
    """Generate a Google OAuth 2.0 authorization URL for the current user."""
    _ensure_google_configured()
    settings = get_settings()

    state_token = create_access_token(
        subject=str(current_user.id),
        expires_delta=timedelta(minutes=15),
        extra_claims={"purpose": "google_oauth"},
    )

    params = {
        "client_id": settings.GOOGLE_CLIENT_ID,
        "redirect_uri": settings.GOOGLE_REDIRECT_URI,
        "response_type": "code",
        "scope": " ".join(GOOGLE_SCOPES),
        "access_type": "offline",
        "prompt": "consent",
        "include_granted_scopes": "true",
        "state": state_token,
    }
    auth_url = f"{GOOGLE_AUTH_URL}?{urlencode(params)}"
    return AuthorizeResponse(authorization_url=auth_url)


@router.get("/callback")
async def google_callback(
    code: str | None = Query(default=None),
    state: str | None = Query(default=None),
    error: str | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
) -> RedirectResponse:
    """Handle Google OAuth callback, encrypt tokens with Fernet, and store them."""
    settings = get_settings()
    if error:
        return RedirectResponse(
            url=f"{settings.FRONTEND_URL}/dashboard?google_error={error}",
            status_code=status.HTTP_302_FOUND,
        )

    if not code or not state:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Missing 'code' or 'state' parameter from Google OAuth callback.",
        )

    state_payload = decode_access_token(state)
    if state_payload.get("purpose") != "google_oauth":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid OAuth state token.",
        )

    try:
        user_id = UUID(state_payload["sub"])
    except (KeyError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid user identifier in OAuth state.",
        ) from exc

    _ensure_google_configured()
    async with httpx.AsyncClient(timeout=15.0) as client:
        token_resp = await client.post(
            GOOGLE_TOKEN_URL,
            data={
                "code": code,
                "client_id": settings.GOOGLE_CLIENT_ID,
                "client_secret": settings.GOOGLE_CLIENT_SECRET,
                "redirect_uri": settings.GOOGLE_REDIRECT_URI,
                "grant_type": "authorization_code",
            },
        )

    if token_resp.status_code != 200:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Failed to exchange Google authorization code: {token_resp.text}",
        )

    token_data = token_resp.json()
    access_token = token_data.get("access_token")
    if not access_token:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Google token response did not include an access_token.",
        )

    refresh_token = token_data.get("refresh_token")
    expires_in = token_data.get("expires_in")
    expiry = (
        datetime.now(timezone.utc) + timedelta(seconds=int(expires_in))
        if expires_in is not None
        else None
    )
    scopes_str = token_data.get("scope") or " ".join(GOOGLE_SCOPES)

    existing_result = await db.execute(
        select(GoogleToken).where(GoogleToken.user_id == user_id)
    )
    google_token = existing_result.scalar_one_or_none()

    if google_token is None:
        google_token = GoogleToken(
            user_id=user_id,
            encrypted_access_token=encrypt_token(access_token),
            encrypted_refresh_token=(
                encrypt_token(refresh_token) if refresh_token else None
            ),
            expiry=expiry,
            scopes=scopes_str,
        )
        db.add(google_token)
    else:
        google_token.encrypted_access_token = encrypt_token(access_token)
        if refresh_token:
            google_token.encrypted_refresh_token = encrypt_token(refresh_token)
        google_token.expiry = expiry
        google_token.scopes = scopes_str

    await db.commit()

    return RedirectResponse(
        url=f"{settings.FRONTEND_URL}/dashboard?google_connected=true",
        status_code=status.HTTP_302_FOUND,
    )


@router.get("/status", response_model=GoogleStatusResponse)
async def google_status(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> GoogleStatusResponse:
    """Return whether the current user has connected Google OAuth."""
    result = await db.execute(
        select(GoogleToken).where(GoogleToken.user_id == current_user.id)
    )
    token_row = result.scalar_one_or_none()
    if token_row is None:
        return GoogleStatusResponse(connected=False)

    scopes = token_row.scopes.split() if token_row.scopes else []
    return GoogleStatusResponse(
        connected=True,
        scopes=scopes,
        expiry=token_row.expiry,
    )


async def get_google_credentials(
    user_id: UUID,
    db: AsyncSession,
) -> Credentials:
    """Load, decrypt, and refresh (if needed) Google OAuth credentials for a user."""
    result = await db.execute(
        select(GoogleToken).where(GoogleToken.user_id == user_id)
    )
    token_row = result.scalar_one_or_none()
    if token_row is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Google account is not connected. Please authorize Google OAuth first.",
        )

    settings = get_settings()
    access_token = decrypt_token(token_row.encrypted_access_token)
    refresh_token = (
        decrypt_token(token_row.encrypted_refresh_token)
        if token_row.encrypted_refresh_token
        else None
    )
    scopes = token_row.scopes.split() if token_row.scopes else GOOGLE_SCOPES

    # google.oauth2.credentials.Credentials expects a naive UTC datetime for expiry
    naive_expiry = (
        token_row.expiry.astimezone(timezone.utc).replace(tzinfo=None)
        if token_row.expiry is not None
        else None
    )

    creds = Credentials(
        token=access_token,
        refresh_token=refresh_token,
        token_uri=GOOGLE_TOKEN_URL,
        client_id=settings.GOOGLE_CLIENT_ID,
        client_secret=settings.GOOGLE_CLIENT_SECRET,
        scopes=scopes,
        expiry=naive_expiry,
    )

    if creds.expired and creds.refresh_token:
        await asyncio.to_thread(creds.refresh, GoogleAuthRequest())
        token_row.encrypted_access_token = encrypt_token(creds.token)
        token_row.expiry = (
            creds.expiry.replace(tzinfo=timezone.utc)
            if creds.expiry is not None
            else None
        )
        await db.commit()

    return creds
