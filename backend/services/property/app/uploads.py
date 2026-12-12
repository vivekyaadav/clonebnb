"""Presigned photo uploads: the browser PUTs the file straight to Garage.

The URL is signed for the *public* origin of the request (e.g.
https://clonebnb.viveklabs.in), path-style: <origin>/clonebnb-photos/uploads/....
The gateway routes only `PUT /clonebnb-photos/uploads/*` to Garage and keeps the
Host header, so the SigV4 signature (which covers host + path) still verifies.
Keys are namespaced per host (uploads/<user_id>/...), and listing create/update only
accepts a host's own upload keys.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel

from shared.auth import CurrentUser, Role
from shared.ids import new_id

from .auth import require_role
from .settings import API_PREFIX, Settings, get_settings
from .storage import s3_client

router = APIRouter(prefix=API_PREFIX, tags=["uploads"])

CONTENT_TYPES = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}
EXPIRES_SECONDS = 600


class PresignIn(BaseModel):
    content_type: str


class PresignOut(BaseModel):
    object_key: str
    upload_url: str
    headers: dict[str, str]


@router.post("/uploads/presign", response_model=PresignOut)
def presign_upload(
    body: PresignIn,
    request: Request,
    user: Annotated[CurrentUser, Depends(require_role(Role.HOST))],
    settings: Annotated[Settings, Depends(get_settings)],
):
    ext = CONTENT_TYPES.get(body.content_type)
    if ext is None:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST, "Only JPEG, PNG or WebP images can be uploaded"
        )
    key = f"uploads/{user.id}/{new_id()}.{ext}"
    public_origin = str(request.base_url).rstrip("/")
    url = s3_client(settings, endpoint_url=public_origin).generate_presigned_url(
        "put_object",
        Params={"Bucket": settings.s3_bucket, "Key": key, "ContentType": body.content_type},
        ExpiresIn=EXPIRES_SECONDS,
    )
    return {"object_key": key, "upload_url": url, "headers": {"Content-Type": body.content_type}}
