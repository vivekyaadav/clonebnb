"""S3 client for Garage."""

import boto3
from botocore.config import Config

from .settings import Settings


def s3_client(settings: Settings):
    return boto3.client(
        "s3",
        endpoint_url=settings.s3_endpoint,
        region_name=settings.s3_region,
        aws_access_key_id=settings.s3_access_key_id,
        aws_secret_access_key=settings.s3_secret_access_key,
        # Garage serves buckets by path (http://garage:3900/<bucket>/<key>).
        config=Config(s3={"addressing_style": "path"}, signature_version="s3v4"),
    )
