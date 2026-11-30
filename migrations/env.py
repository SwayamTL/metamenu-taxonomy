"""Alembic environment: points Alembic at our database and our models."""
from alembic import context
from sqlalchemy import create_engine

from app.config import settings
from app.models import VIEWS, Base

target_metadata = Base.metadata


def include_object(obj, name, type_, reflected, compare_to):
    # Views are built by SQL in migrations/sql/; autogenerate must not try to "create" or "drop" them.
    if type_ == "table" and name in VIEWS:
        return False
    return True


def run_migrations_offline() -> None:
    """`alembic upgrade head --sql`: print the SQL instead of running it."""
    context.configure(url=settings.sqlalchemy_url, target_metadata=target_metadata,
                      literal_binds=True, include_object=include_object)
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    engine = create_engine(settings.sqlalchemy_url)
    with engine.connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata,
                          include_object=include_object, compare_server_default=True)
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
