"""The default sample data (SD1) and the `--large` extras (SD2).

Deterministic: the same call always makes the same records. Every date is computed from the
context's "today", so the data always looks current (AMB-35). Stage history is written for every
deal, which is what the funnel and "won by month" read (AMB-36).

Numbers (CON-2): 25 organizations over 8 industries, 60 contacts, 45 deals = 27 open (15 due in
the next weeks, 8 further out, 4 late) + 12 won + 6 lost, about 120 user activities, 6 follow-ups
due this week and 4 overdue.
"""

import random
from datetime import date, datetime, time, timedelta
from typing import Any

from sqlalchemy import Table, func, select
from sqlalchemy.engine import Connection

from app.context import RequestContext
from app.db.tables import (
    OPEN_STAGES,
    activities,
    contacts,
    deal_stage_history,
    deals,
    organizations,
)

SEED = 20261208

STAGE_PROBABILITY = {
    "New": 5,
    "Qualified": 10,
    "Proposal": 25,
    "Negotiation": 40,
    "Won": 100,
    "Lost": 0,
}
STAGE_ORDER = ["New", "Qualified", "Proposal", "Negotiation"]

# (name, industry, domain, notes). Eight industries, a few long names to exercise the layout.
ORGANIZATIONS: list[tuple[str, str, str, str | None]] = [
    ("Brightwave Software", "Software", "brightwave", "Builds scheduling tools for clinics."),
    ("Cloudhaven Systems", "Software", "cloudhaven", None),
    ("Pixelforge Studios", "Software", "pixelforge", "Small team, decides quickly."),
    ("Harborview Clinics", "Healthcare", "harborviewclinics", "Six sites across the region."),
    ("Meridian Health Partners", "Healthcare", "meridianhealth", None),
    ("Willowbrook Pharmacy Group", "Healthcare", "willowbrookpharmacy", None),
    ("Atlas Precision Engineering", "Manufacturing", "atlasprecision", "Long-standing customer."),
    ("Ironbridge Fabrication", "Manufacturing", "ironbridgefab", None),
    ("Kestrel Components", "Manufacturing", "kestrelcomponents", None),
    ("Tidewater Freight", "Logistics", "tidewaterfreight", "Peak season is October to December."),
    ("Northline Logistics", "Logistics", "northlinelogistics", None),
    (
        "Northern Counties Agricultural Cooperative and Supply Society (Trading) Limited",
        "Logistics",
        "northerncounties",
        "Board meets quarterly, so timing matters.",
    ),
    ("Fernhill Garden Centres", "Retail", "fernhillgardens", None),
    ("Copperleaf Home Goods", "Retail", "copperleafhome", "Opening two new stores next spring."),
    ("Marlow & Finch Outfitters", "Retail", "marlowfinch", None),
    ("Stonegate Capital", "Finance", "stonegatecapital", None),
    ("Ledgerline Accountants", "Finance", "ledgerline", "Wants everything in writing."),
    ("Oakmont Insurance Brokers", "Finance", "oakmontinsurance", None),
    (
        "The International Association of Independent Chartered Financial Planners and Advisors",
        "Finance",
        "iaicfpa",
        None,
    ),
    ("Redwood Academy Trust", "Education", "redwoodacademy", "Budget is set each March."),
    ("Summit Learning Institute", "Education", "summitlearning", None),
    ("Lakeside Language School", "Education", "lakesidelanguages", None),
    ("Solstice Renewables", "Energy", "solsticerenewables", "Two solar farms in planning."),
    ("Greenfield Power Co-op", "Energy", "greenfieldpower", None),
    ("Blue Harbour Wind", "Energy", "blueharbourwind", None),
]

FIRST_NAMES = [
    "Maya", "Daniel", "Priya", "Tomás", "Hannah", "Kwame", "Elena", "Samir", "Grace", "Lucas",
    "Aisha", "Oliver", "Mei", "Jonas", "Ruth", "Andre", "Sofia", "Callum", "Nadia", "Felix",
    "Imani", "Henrik", "Leila", "Marcus", "Chloe", "Ravi", "Beatriz", "Owen", "Yuki", "Fatima",
]  # fmt: skip
LAST_NAMES = [
    "Chen", "Okafor", "Patel", "Alvarez", "Whitfield", "Mensah", "Novak", "Haddad", "Sullivan",
    "Ferreira", "Larsen", "Nakamura", "Brennan", "Kowalski", "Osei", "Delgado", "Ashworth",
    "Ibrahim", "Marchetti", "Lindqvist", "Adeyemi", "Fontaine", "Rahman", "Gallagher",
    "Petrov", "Santos", "Whelan", "Tanaka", "Mbeki", "Hartley",
]  # fmt: skip
JOB_TITLES = [
    "Operations Manager", "Head of Procurement", "Finance Director", "IT Lead", "Office Manager",
    "Managing Director", "Product Owner", "Head of Sales", "Purchasing Officer", "Practice Manager",
    "Chief Operating Officer", "Marketing Manager", "Facilities Manager", "Compliance Officer",
]  # fmt: skip
DEAL_THINGS = [
    "annual licence", "platform rollout", "support contract", "pilot programme",
    "expansion phase 2",
    "hardware refresh", "consulting retainer", "training package", "renewal", "integration project",
    "managed service", "equipment upgrade",
]  # fmt: skip

NOTE_TEXTS = [
    "Intro meeting went well. They want to see a short demo.",
    "Walked through the current setup. Main pain is manual re-entry.",
    "Their board has to approve anything over $50k.",
    "Mentioned a competitor quote. Need to stress support and onboarding.",
    "Decision maker is on leave until next month.",
    "Sent the case study they asked for. Waiting to hear back.",
    "Happy with the pilot so far. Asked about volume pricing.",
    "Budget is confirmed for this quarter.",
]
CALL_TEXTS = [
    "Spoke about timing. They'd like to start in the new year.",
    "Called to confirm the budget. Still waiting on sign-off.",
    "Left a voicemail asking for a good time to talk.",
    "Quick catch-up. They're comparing two options and we're one of them.",
    "Went through the proposal line by line. Two small changes asked for.",
    "Talked through the contract terms. Legal will review.",
    "They asked for a revised quote with a longer payment term.",
]
EMAIL_TEXTS = [
    "Sent the proposal and pricing sheet.",
    "Emailed the revised quote with the changes we discussed.",
    "Sent meeting notes and next steps.",
    "Shared two customer references as requested.",
    "Followed up on the contract. No reply yet.",
    "Sent the onboarding plan for review.",
]


def _at(day: date, hour: int = 9, minute: int = 0) -> datetime:
    return datetime.combine(day, time(hour, minute))


def _month_start(today: date, months_back: int) -> date:
    year, month = today.year, today.month - months_back
    while month < 1:
        month += 12
        year -= 1
    return date(year, month, 1)


def _day_in_month(today: date, months_back: int, day: int) -> date:
    """A date in a past month, never later than today."""
    chosen = _month_start(today, months_back) + timedelta(days=day - 1)
    return min(chosen, today)


def _spread(start: date, end: date, count: int) -> list[date]:
    """`count` dates from start to end, in order."""
    if count <= 1:
        return [start]
    span = max((end - start).days, 0)
    return [start + timedelta(days=round(span * i / (count - 1))) for i in range(count)]


def _slug_email(first: str, last: str, domain: str) -> str:
    plain = str.maketrans("áéíóúñ", "aeioun")
    return f"{first}.{last}".lower().translate(plain) + f"@{domain}.example"


class _SampleData:
    """Builds the sample rows in memory, one kind of record at a time, then writes them.

    There is one random generator and every step draws from it in a fixed order, so the same date
    always gives the same data. Keep the steps in the order `insert_sample_data` calls them.
    """

    def __init__(self, ctx: RequestContext) -> None:
        self.rng = random.Random(SEED)
        self.today = ctx.today
        self.now = ctx.now
        self.owner = ctx.user_id
        self.org_rows: list[dict[str, Any]] = []
        self.org_domains: dict[int, str] = {}
        self.contact_rows: list[dict[str, Any]] = []
        self.contacts_by_org: dict[int, list[int]] = {}
        self.deal_rows: list[dict[str, Any]] = []
        self.history_rows: list[dict[str, Any]] = []
        self.stage_activities: list[dict[str, Any]] = []
        self.deal_meta: dict[
            int, dict[str, Any]
        ] = {}  # per deal: created date, stage, org, contact
        self.next_position: dict[str, int] = {stage: 0 for stage in STAGE_ORDER}
        self.activity_rows: list[dict[str, Any]] = []

    def base(self, created: datetime, updated: datetime | None = None) -> dict[str, Any]:
        return {
            "created_at": created,
            "updated_at": updated or created,
            "owner_id": self.owner,
            "archived_at": None,
        }

    # --- Organizations ---------------------------------------------------------------------

    def organizations(self) -> None:
        for index, (name, industry, domain, notes) in enumerate(ORGANIZATIONS, start=1):
            created = _at(self.today - timedelta(days=self.rng.randint(150, 420)))
            self.org_rows.append(
                {
                    "id": index,
                    "name": name,
                    "website": f"https://www.{domain}.example",
                    "industry": industry,
                    "notes": notes,
                    **self.base(created),
                }
            )
            self.org_domains[index] = domain

    # --- Contacts --------------------------------------------------------------------------

    def contacts(self) -> None:
        rng = self.rng
        statuses = ["lead"] * 24 + ["qualified"] * 18 + ["customer"] * 18
        rng.shuffle(statuses)
        pairs = [(first, last) for first in FIRST_NAMES for last in LAST_NAMES]
        rng.shuffle(pairs)
        for k in range(60):
            contact_id = k + 1
            first, last = pairs[k]
            created = _at(self.today - timedelta(days=rng.randint(30, 360)))
            if k >= 56:
                # A few contacts with none of the optional fields (SD1).
                row = {"name": f"{first} {last}", "email": None, "phone": None, "job_title": None}
                org_id = None
            else:
                org_id = (k % len(ORGANIZATIONS)) + 1
                row = self._contact_details(k, first, last, org_id)
                self.contacts_by_org.setdefault(org_id, []).append(contact_id)
            self.contact_rows.append(
                {
                    "id": contact_id,
                    **row,
                    "status": statuses[k],
                    "organization_id": org_id,
                    **self.base(created),
                }
            )

    def _contact_details(self, k: int, first: str, last: str, org_id: int) -> dict[str, Any]:
        no_email_with_org = {13, 41}  # plus the four bare contacts at the end: six in all
        return {
            "name": f"{first} {last}",
            "email": None
            if k in no_email_with_org
            else _slug_email(first, last, self.org_domains[org_id]),
            "phone": f"+1 (415) 555-01{self.rng.randint(0, 99):02d}" if k % 3 else None,
            "job_title": self.rng.choice(JOB_TITLES) if k % 5 else None,
        }

    # --- Deals and their stage history -----------------------------------------------------

    def add_deal(
        self,
        *,
        stage: str,
        org_id: int,
        value: int,
        close: date,
        created: date,
        path: list[str],
        transitions: list[date],
        probability: int | None = None,
        with_contact: bool = True,
    ) -> None:
        deal_id = len(self.deal_rows) + 1
        contact_ids = self.contacts_by_org.get(org_id, [])
        contact_id = self.rng.choice(contact_ids) if contact_ids and with_contact else None
        thing = DEAL_THINGS[(deal_id * 5 + org_id) % len(DEAL_THINGS)]
        last_change = _at(transitions[-1], 14)
        self.deal_rows.append(
            {
                "id": deal_id,
                "name": f"{_short_name(org_id)} {thing}",
                "stage": stage,
                "value_cents": value * 100,
                "probability": STAGE_PROBABILITY[stage] if probability is None else probability,
                "close_date": close,
                "position": self._position(stage),
                "organization_id": org_id,
                "contact_id": contact_id,
                **self.base(_at(created), last_change),
            }
        )
        self.deal_meta[deal_id] = {
            "created": created,
            "stage": stage,
            "org_id": org_id,
            "contact_id": contact_id,
        }
        self._history(deal_id, path, transitions)

    def _position(self, stage: str) -> int:
        """Open deals go last in their column, 1,000 apart (AMB-13). Closed deals have none."""
        if stage not in OPEN_STAGES:
            return 0
        self.next_position[stage] += 1000
        return self.next_position[stage]

    def _history(self, deal_id: int, path: list[str], transitions: list[date]) -> None:
        """A history row for every stage on the path, and a timeline entry for every move."""
        previous: str | None = None
        for step, (to_stage, when) in enumerate(zip(path, transitions, strict=True)):
            changed = _at(when, 14 if step else 9)
            self.history_rows.append(
                {
                    "deal_id": deal_id,
                    "from_stage": previous,
                    "to_stage": to_stage,
                    "changed_at": changed,
                    **self.base(changed),
                }
            )
            if previous is not None:
                self.stage_activities.append(
                    {
                        "kind": "stage_change",
                        "type": None,
                        "description": f"Moved from {previous} to {to_stage}",
                        "occurred_at": changed,
                        "follow_up_date": None,
                        "done": False,
                        "contact_id": None,
                        "deal_id": deal_id,
                        **self.base(changed),
                    }
                )
            previous = to_stage

    def open_deal(
        self, group: int, i: int, close: date, created_days_ago: int, probability: int | None = None
    ) -> None:
        open_values = [
            4_500,
            7_800,
            12_000,
            18_500,
            24_000,
            36_000,
            52_000,
            68_000,
            95_000,
            120_000,
        ]
        stage = STAGE_ORDER[i % 4]
        path = STAGE_ORDER[: STAGE_ORDER.index(stage) + 1]
        created = self.today - timedelta(days=created_days_ago)
        last = self.today - timedelta(days=self.rng.randint(1, 9))
        self.add_deal(
            stage=stage,
            org_id=(group * 7 + i * 3) % len(ORGANIZATIONS) + 1,
            value=self.rng.choice(open_values) + (500 if i % 4 == 1 else 0),
            close=close,
            created=created,
            path=path,
            transitions=_spread(created, max(last, created), len(path)),
            probability=probability,
            with_contact=i % 7 != 5,
        )

    def open_deals(self) -> None:
        rng, today = self.rng, self.today
        # 15 open deals closing in the next weeks, spread over the four stages (4, 4, 4, 3).
        soon = [4, 9, 12, 16, 19, 23, 27, 30, 34, 38, 41, 45, 49, 52, 56]
        hand_set = {2: 20, 7: 35, 11: 60}  # a few probabilities set by hand
        for i, days in enumerate(soon):
            self.open_deal(
                0, i, today + timedelta(days=days), rng.randint(25, 120), hand_set.get(i)
            )
        # 8 open deals with close dates in the coming months.
        for i, days in enumerate([70, 85, 98, 112, 128, 141, 156, 171]):
            self.open_deal(1, i, today + timedelta(days=days), rng.randint(8, 70))
        # 4 late: open and more than 7 days past the close date, one in each stage.
        for i, days_late in enumerate([9, 14, 21, 38]):
            self.open_deal(2, i, today - timedelta(days=days_late), days_late + rng.randint(30, 70))

    def won_deals(self) -> None:
        # 12 won deals over the past 12 months, with a visible upward trend.
        won_schedule = [  # (months back, day of month, value in dollars)
            (11, 14, 6_000), (9, 9, 9_500), (8, 21, 8_000), (6, 12, 14_000),
            (5, 18, 16_500), (4, 7, 21_000), (3, 11, 25_000), (3, 24, 19_000),
            (2, 16, 33_000), (1, 10, 38_000), (0, 3, 45_000), (0, 6, 52_000),
        ]  # fmt: skip
        paths = [
            ["New", "Qualified", "Proposal", "Negotiation", "Won"],
            ["New", "Proposal", "Negotiation", "Won"],
            ["New", "Qualified", "Negotiation", "Won"],
        ]
        for i, (months_back, day, value) in enumerate(won_schedule):
            won_on = _day_in_month(self.today, months_back, day)
            created = won_on - timedelta(days=self.rng.randint(30, 95))
            path = paths[i % 3]
            self.add_deal(
                stage="Won",
                org_id=(i * 5 + 2) % len(ORGANIZATIONS) + 1,
                value=value,
                close=won_on,
                created=created,
                path=path,
                transitions=_spread(created, won_on, len(path)),
            )

    def lost_deals(self) -> None:
        # 6 lost deals, each lost at a different point in the funnel.
        lost_schedule = [  # (months back, day, value, last stage before Lost)
            (10, 16, 11_000, "Qualified"), (7, 8, 24_000, "Proposal"), (5, 22, 9_000, "New"),
            (3, 5, 31_000, "Negotiation"), (2, 19, 15_000, "Proposal"), (0, 2, 18_000, "Qualified"),
        ]  # fmt: skip
        for i, (months_back, day, value, last_stage) in enumerate(lost_schedule):
            lost_on = _day_in_month(self.today, months_back, day)
            created = lost_on - timedelta(days=self.rng.randint(25, 80))
            path = [*STAGE_ORDER[: STAGE_ORDER.index(last_stage) + 1], "Lost"]
            self.add_deal(
                stage="Lost",
                org_id=(i * 4 + 9) % len(ORGANIZATIONS) + 1,
                value=value,
                close=lost_on,
                created=created,
                path=path,
                transitions=_spread(created, lost_on, len(path)),
            )

    # --- User activities -------------------------------------------------------------------

    def add_activity(
        self,
        *,
        kind_type: str,
        text: str,
        when: datetime,
        contact_id: int | None = None,
        deal_id: int | None = None,
        follow_up: date | None = None,
        done: bool = False,
    ) -> None:
        when = min(when, self.now - timedelta(minutes=5))
        self.activity_rows.append(
            {
                "kind": "user",
                "type": kind_type,
                "description": text,
                "occurred_at": when,
                "follow_up_date": follow_up,
                "done": done,
                "contact_id": contact_id,
                "deal_id": deal_id,
                **self.base(when),
            }
        )

    def sample_text(self, kind_type: str) -> str:
        pool = {"note": NOTE_TEXTS, "call": CALL_TEXTS, "email": EMAIL_TEXTS}[kind_type]
        return self.rng.choice(pool)

    def deal_ids(self, *, open_: bool) -> list[int]:
        return [d["id"] for d in self.deal_rows if (d["stage"] in OPEN_STAGES) == open_]

    def follow_ups(self) -> None:
        # Follow-ups that matter on the dashboard: 6 due this week (today to day 6) and 4 overdue.
        # They sit on open deals and on lead or qualified contacts, so the list reads naturally.
        rng, today = self.rng, self.today
        due_this_week = [0, 1, 1, 2, 4, 6]
        overdue_days = [1, 3, 6, 12]
        follow_targets = self.deal_ids(open_=True)[::2][:10]
        follow_texts = [
            ("call", "Called to check on the budget decision."),
            ("email", "Sent the revised quote."),
            ("call", "Spoke with the main contact about timing."),
            ("note", "Waiting on legal to review the contract."),
            ("email", "Shared references and a short case study."),
            ("call", "Intro call went well. Agreed to talk again."),
            ("email", "Sent the onboarding plan for review."),
            ("note", "Decision expected after their board meeting."),
            ("call", "Left a voicemail. Try again."),
            ("email", "Sent meeting notes and next steps."),
        ]
        for n, deal_id in enumerate(follow_targets):
            offset = due_this_week[n] if n < 6 else -overdue_days[n - 6]
            kind_type, text = follow_texts[n]
            logged = _at(today - timedelta(days=rng.randint(1, 8)), rng.randint(9, 16))
            self.add_activity(
                kind_type=kind_type,
                text=text,
                when=logged,
                deal_id=deal_id,
                follow_up=today + timedelta(days=offset),
            )

    def done_follow_ups(self) -> None:
        # Done follow-ups: logged earlier, follow-up date passed and ticked off.
        rng = self.rng
        any_deal = self.deal_ids(open_=True) + self.deal_ids(open_=False)
        for n in range(15):
            deal_id = rng.choice(any_deal)
            kind_type = ACTIVITY_TYPES[n % 3]
            logged = _at(self.today - timedelta(days=rng.randint(10, 70)), rng.randint(9, 16))
            self.add_activity(
                kind_type=kind_type,
                text=self.sample_text(kind_type),
                when=logged,
                deal_id=deal_id,
                follow_up=logged.date() + timedelta(days=rng.randint(2, 7)),
                done=True,
            )

    def other_activities(self) -> None:
        # The rest of the ~120: notes, calls and emails on deals and contacts, most of them recent.
        rng = self.rng
        any_deal = self.deal_ids(open_=True) + self.deal_ids(open_=False)
        while len(self.activity_rows) < 120:
            kind_type = rng.choice(ACTIVITY_TYPES)
            days_ago = rng.choice([0, 0, 1, 1, 2, 3, 4, 6, 9, 14, 21, 30, 45, 60, 80])
            when = _at(
                self.today - timedelta(days=days_ago), rng.randint(8, 17), rng.randint(0, 59)
            )
            deal_id: int | None = None
            contact_id: int | None = None
            if len(self.activity_rows) % 5 < 3:
                deal_id = rng.choice(any_deal)
                when = max(when, _at(self.deal_meta[deal_id]["created"], 10))
            else:
                contact_id = rng.randint(1, 56)
            self.add_activity(
                kind_type=kind_type,
                text=self.sample_text(kind_type),
                when=when,
                deal_id=deal_id,
                contact_id=contact_id,
            )

    # --- Writing it all ----------------------------------------------------------------------

    def write(self, connection: Connection) -> dict[str, int]:
        # Stage-change timeline entries come after the user activities, in time order.
        self.stage_activities.sort(key=lambda row: row["occurred_at"])
        changed_by = {"updated_by_id": self.owner}  # R7: the records also say who last changed them
        connection.execute(organizations.insert(), [{**r, **changed_by} for r in self.org_rows])
        connection.execute(contacts.insert(), [{**r, **changed_by} for r in self.contact_rows])
        connection.execute(deals.insert(), [{**r, **changed_by} for r in self.deal_rows])
        connection.execute(deal_stage_history.insert(), self.history_rows)
        connection.execute(
            activities.insert(),
            [{**r, **changed_by} for r in [*self.activity_rows, *self.stage_activities]],
        )
        return {
            "organizations": len(self.org_rows),
            "contacts": len(self.contact_rows),
            "deals": len(self.deal_rows),
            "deal_stage_history": len(self.history_rows),
            "activities": len(self.activity_rows) + len(self.stage_activities),
        }


ACTIVITY_TYPES = ["note", "call", "email"]


def _short_name(org_id: int) -> str:
    name = ORGANIZATIONS[org_id - 1][0]
    return name.split(" and ")[0].split(" (")[0].replace("The International", "IAICFPA")[:36]


def insert_sample_data(
    connection: Connection, ctx: RequestContext, *, large: bool = False
) -> dict[str, int]:
    """Insert the default sample data, and with `large` about 5,000 more of each main record.
    Returns the number of rows added to each table."""
    sample = _SampleData(ctx)
    sample.organizations()
    sample.contacts()
    sample.open_deals()
    sample.won_deals()
    sample.lost_deals()
    sample.follow_ups()
    sample.done_follow_ups()
    sample.other_activities()
    added = sample.write(connection)
    if large:
        for table, count in insert_large_data(connection, ctx, sample.rng).items():
            added[table] += count
    return added


LARGE_COUNT = 5_000


def _next_id(connection: Connection, table: Table) -> int:
    return (connection.execute(select(func.max(table.c.id))).scalar() or 0) + 1


LARGE_WORDS_A = [
    "Amber", "Bridge", "Cedar", "Delta", "Ember", "Falcon", "Granite", "Harbor", "Indigo",
    "Juniper",
    "Keystone", "Lantern", "Meadow", "Nimbus", "Orchard", "Pioneer", "Quartz", "Ridge", "Summit",
    "Timber", "Union", "Vertex", "Willow", "Zephyr",
]  # fmt: skip
LARGE_WORDS_B = [
    "Systems", "Holdings", "Partners", "Industries", "Group", "Labs", "Works", "Trading",
    "Services",
    "Logistics", "Foods", "Energy", "Media", "Health", "Supply",
]  # fmt: skip
LARGE_INDUSTRIES = sorted({industry for _, industry, _, _ in ORGANIZATIONS})


def insert_large_data(
    connection: Connection, ctx: RequestContext, rng: random.Random | None = None
) -> dict[str, int]:
    """SD2: about 5,000 organizations, contacts and deals for performance checks."""
    rng = rng or random.Random(SEED + 1)
    today = ctx.today
    org_start = _next_id(connection, organizations)
    contact_start = _next_id(connection, contacts)
    deal_start = _next_id(connection, deals)

    def base(created: datetime) -> dict[str, Any]:
        return {
            "created_at": created,
            "updated_at": created,
            "owner_id": ctx.user_id,
            "archived_at": None,
        }

    def record(created: datetime) -> dict[str, Any]:
        return {**base(created), "updated_by_id": ctx.user_id}

    org_rows = []
    for n in range(LARGE_COUNT):
        created = _at(today - timedelta(days=rng.randint(1, 700)))
        a = LARGE_WORDS_A[n % len(LARGE_WORDS_A)]
        b = LARGE_WORDS_B[(n // len(LARGE_WORDS_A)) % len(LARGE_WORDS_B)]
        org_rows.append(
            {
                "id": org_start + n,
                "name": f"{a} {b} {n + 1:04d}",
                "website": f"https://www.bulk{n + 1}.example",
                "industry": rng.choice(LARGE_INDUSTRIES),
                "notes": None,
                **record(created),
            }
        )
    connection.execute(organizations.insert(), org_rows)

    contact_rows = []
    for n in range(LARGE_COUNT):
        created = _at(today - timedelta(days=rng.randint(1, 700)))
        first, last = rng.choice(FIRST_NAMES), rng.choice(LAST_NAMES)
        contact_rows.append(
            {
                "id": contact_start + n,
                "name": f"{first} {last}",
                "email": f"{first}.{last}.{n + 1}@bulk{(n % LARGE_COUNT) + 1}.example".lower(),
                "phone": f"+1 (415) 555-01{rng.randint(0, 99):02d}",
                "job_title": rng.choice(JOB_TITLES),
                "status": rng.choice(["lead", "qualified", "customer"]),
                "organization_id": org_start + rng.randrange(LARGE_COUNT),
                **record(created),
            }
        )
    connection.execute(contacts.insert(), contact_rows)

    deal_rows, history_rows = [], []
    stages = [*STAGE_ORDER, "Won", "Lost"]
    positions = {stage: 1_000_000 for stage in STAGE_ORDER}
    for n in range(LARGE_COUNT):
        created = _at(today - timedelta(days=rng.randint(1, 500)))
        stage = rng.choice(stages)
        if stage in positions:
            positions[stage] += 1000
        deal_id = deal_start + n
        deal_rows.append(
            {
                "id": deal_id,
                "name": f"Bulk deal {n + 1:04d}",
                "stage": stage,
                "value_cents": rng.randint(500, 150_000) * 100,
                "probability": STAGE_PROBABILITY[stage],
                "close_date": today + timedelta(days=rng.randint(-60, 240)),
                "position": positions.get(stage, 0),
                "organization_id": org_start + rng.randrange(LARGE_COUNT),
                "contact_id": None,
                **record(created),
            }
        )
        history_rows.append(
            {
                "deal_id": deal_id,
                "from_stage": None,
                "to_stage": stage,
                "changed_at": created,
                **base(created),
            }
        )
    connection.execute(deals.insert(), deal_rows)
    connection.execute(deal_stage_history.insert(), history_rows)
    return {
        "organizations": len(org_rows),
        "contacts": len(contact_rows),
        "deals": len(deal_rows),
        "deal_stage_history": len(history_rows),
    }
