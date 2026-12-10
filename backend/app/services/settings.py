"""Settings (A16, D1, DB2): each person's own named values, kept in the database so they survive a
restart and follow the person to another browser."""

from sqlalchemy import ColumnElement, and_, insert, select, update
from sqlalchemy.engine import Connection

from app.context import RequestContext
from app.db.scope import active, stamp_changed, stamp_new
from app.db.tables import settings
from app.schemas.settings import SettingsRead, SettingsUpdate

WELCOME = "welcome_dismissed"


def _mine(ctx: RequestContext, key: str) -> ColumnElement[bool]:
    return and_(settings.c.user_id == ctx.user_id, settings.c.key == key)


def get_settings(connection: Connection, ctx: RequestContext) -> SettingsRead:
    row = connection.execute(
        select(settings.c.value).where(_mine(ctx, WELCOME), active(settings))
    ).first()
    return SettingsRead(welcome_dismissed=row is not None and row.value == "true")


def update_settings(
    connection: Connection, ctx: RequestContext, data: SettingsUpdate
) -> SettingsRead:
    if data.welcome_dismissed is not None:
        value = "true" if data.welcome_dismissed else "false"
        exists = connection.execute(select(settings.c.key).where(_mine(ctx, WELCOME))).first()
        if exists is None:
            connection.execute(
                insert(settings).values(
                    **stamp_new(
                        ctx, settings, {"user_id": ctx.user_id, "key": WELCOME, "value": value}
                    )
                )
            )
        else:
            connection.execute(
                update(settings)
                .where(_mine(ctx, WELCOME))
                .values(**stamp_changed(ctx, settings, {"value": value}))
            )
    return get_settings(connection, ctx)
