import os
from pydantic import BaseModel


class Settings(BaseModel):
    service_name: str = "scoresaathi-pdf-parser"
    environment: str = os.getenv("ENVIRONMENT", os.getenv("NODE_ENV", "development"))
    service_token: str = os.getenv("PDF_PARSER_SERVICE_TOKEN", "")
    max_file_bytes: int = int(os.getenv("MAX_PDF_UPLOAD_MB", "10")) * 1024 * 1024
    allow_insecure_dev_no_token: bool = os.getenv("ALLOW_DEV_NO_TOKEN", "true").lower() == "true"


settings = Settings()
