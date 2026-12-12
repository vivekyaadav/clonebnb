"""S3 client for Garage."""

from collections.abc import Callable
from typing import Annotated

import boto3
from botocore.config import Config
from botocore.exceptions import ClientError
from fastapi import Depends

from .settings import Settings, get_settings


def s3_client(settings: Settings, endpoint_url: str | None = None):
    """Internal client by default (http://garage:3900). Pass `endpoint_url` to sign
    URLs for another origin, e.g. the public gateway for browser uploads."""
    return boto3.client(
        "s3",
        endpoint_url=endpoint_url or settings.s3_endpoint,
        region_name=settings.s3_region,
        aws_access_key_id=settings.s3_access_key_id,
        aws_secret_access_key=settings.s3_secret_access_key,
        # Garage serves buckets by path (http://garage:3900/<bucket>/<key>).
        config=Config(s3={"addressing_style": "path"}, signature_version="s3v4"),
    )


ObjectChecker = Callable[[str], bool]


def get_object_checker(settings: Annotated[Settings, Depends(get_settings)]) -> ObjectChecker:
    """Dependency returning `exists(key) -> bool` for the photo bucket.
    Tests override it so they don't need a running Garage."""
    client = s3_client(settings)

    def exists(key: str) -> bool:
        try:
            client.head_object(Bucket=settings.s3_bucket, Key=key)
            return True
        except ClientError as exc:
            if exc.response["Error"]["Code"] in ("404", "NoSuchKey", "NotFound"):
                return False
            raise

    return exists
