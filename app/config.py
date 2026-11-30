"""Settings, read from environment variables or a .env file in the repo root."""
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # Plain libpq URL, the same one psql uses: postgresql://user:pass@host:5432/metamenu
    database_url: str = "postgresql://metamenu:metamenu@localhost:5432/metamenu"

    # The subcategory taxonomy keywords and labels are mapped to (Target's, for now).
    taxonomy_domain: str = "target.com"
    taxonomy_root: str = "Kitchen Appliances"

    @property
    def sqlalchemy_url(self) -> str:
        """Same database, spelled the way SQLAlchemy wants it (tells it to use psycopg 3)."""
        url = self.database_url
        for prefix in ("postgresql+psycopg://", "postgresql://", "postgres://"):
            if url.startswith(prefix):
                return "postgresql+psycopg://" + url[len(prefix):]
        return url


settings = Settings()
