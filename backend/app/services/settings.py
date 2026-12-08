"""Settings (A16, D1, DB2): a few named values kept in the database, so they survive a restart."""

from sqlalchemy import insert, select, update
from sqlalchemy.engine import Connection

from app.context import RequestContext
from app.db.scope import active, stamp_changed, stamp_new
from app.db.tables import settings
from app.schemas.settings import SettingsRead, SettingsUpdate

WELCOME = "welcome_dismissed"


def get_settings(connection: Connection) -> SettingsRead:
    row = connection.execute(
        select(settings.c.value).where(settings.c.key == WELCOME, active(settings))
    ).first()
    return SettingsRead(welcome_dismissed=row is not None and row.value == "true")


def update_settings(
    connection: Connection, ctx: RequestContext, data: SettingsUpdate
) -> SettingsRead:
    if data.welcome_dismissed is not None:
        value = "true" if data.welcome_dismissed else "false"
        exists = connection.execute(select(settings.c.key).where(settings.c.key == WELCOME)).first()
        if exists is None:
            connection.execute(
                insert(settings).values(**stamp_new(ctx, {"key": WELCOME, "value": value}))
            )
        else:
            connection.execute(
                update(settings)
                .where(settings.c.key == WELCOME)
                .values(**stamp_changed(ctx, {"value": value}))
            )
    return get_settings(connection)
