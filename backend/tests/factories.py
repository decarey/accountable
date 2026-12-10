"""One-line builders for test records. Each call commits, as a request would."""

from datetime import date, datetime
from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy import Engine, Table, update

from app.context import RequestContext
from app.db.scope import stamp_archived, stamp_new
from app.db.tables import activities, contacts, deal_stage_history, deals, organizations

STAGE_PROBABILITY = {
    "New": 5,
    "Qualified": 10,
    "Proposal": 25,
    "Negotiation": 40,
    "Won": 100,
    "Lost": 0,
}


class Factory:
    def __init__(self, engine: Engine, ctx: RequestContext) -> None:
        self.engine = engine
        self.ctx = ctx

    def _insert(self, table: Table, values: dict[str, Any]) -> int:
        with self.engine.begin() as connection:
            result = connection.execute(table.insert().values(**stamp_new(self.ctx, table, values)))
            assert result.inserted_primary_key is not None
            return int(result.inserted_primary_key[0])

    def org(self, name: str = "Acme Ltd", **fields: Any) -> int:
        return self._insert(organizations, {"name": name, **fields})

    def contact(
        self,
        name: str = "Jo Bloggs",
        org: int | None = None,
        email: str | None = None,
        status: str = "lead",
        **fields: Any,
    ) -> int:
        return self._insert(
            contacts,
            {"name": name, "organization_id": org, "email": email, "status": status, **fields},
        )

    def deal(
        self,
        org: int,
        name: str = "A deal",
        stage: str = "New",
        value_cents: int = 1_000_00,
        close_date: date | None = None,
        contact: int | None = None,
        probability: int | None = None,
        **fields: Any,
    ) -> int:
        deal_id = self._insert(
            deals,
            {
                "name": name,
                "organization_id": org,
                "stage": stage,
                "value_cents": value_cents,
                "probability": STAGE_PROBABILITY[stage] if probability is None else probability,
                "close_date": close_date,
                "contact_id": contact,
                **fields,
            },
        )
        self._insert(
            deal_stage_history,
            {"deal_id": deal_id, "from_stage": None, "to_stage": stage, "changed_at": self.ctx.now},
        )
        return deal_id

    def activity(
        self,
        *,
        contact: int | None = None,
        deal: int | None = None,
        type: str | None = "note",
        description: str = "Spoke today",
        follow_up_date: date | None = None,
        done: bool = False,
        occurred_at: datetime | None = None,
        **fields: Any,
    ) -> int:
        return self._insert(
            activities,
            {
                "kind": "user",
                "type": type,
                "description": description,
                "occurred_at": occurred_at or self.ctx.now,
                "follow_up_date": follow_up_date,
                "done": done,
                "contact_id": contact,
                "deal_id": deal,
                **fields,
            },
        )

    def archive(self, table: Table, row_id: int) -> None:
        with self.engine.begin() as connection:
            connection.execute(
                update(table).where(table.c.id == row_id).values(**stamp_archived(self.ctx, table))
            )


def signed_in(client: TestClient, email: str = "sam@example.com") -> dict[str, str]:
    """Sign a made-up teammate in through A21, and give the header their requests carry."""
    response = client.post("/api/auth/local", json={"email": email, "password": "accountable"})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}
