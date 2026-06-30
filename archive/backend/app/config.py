import os
from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    PROJECT_NAME: str = "MCC VEMS Backend"
    API_V1_STR: str = "/api"
    PORT: int = 5001
    
    # Database Settings
    DATABASE_URL: str = os.getenv("DATABASE_URL", "sqlite:///./mcc_mom.sqlite")
    
    # JWT & Auth
    SECRET_KEY: str = os.getenv("SECRET_KEY", "super-secret-key-mcc-vems-2026")
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 days
    
    # API Keys
    DEEPGRAM_API_KEY: str = os.getenv("DEEPGRAM_API_KEY", "")
    OPENAI_API_KEY: str = os.getenv("OPENAI_API_KEY", "")
    AWS_S3_BUCKET: str = os.getenv("AWS_S3_BUCKET", "mcc-vems-recordings")
    
    class Config:
        case_sensitive = True

settings = Settings()
