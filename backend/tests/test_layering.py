"""The layering rules from AGENTS.md, enforced by reading the imports (PLAN 1.0)."""

import ast
from pathlib import Path

import pytest

APP = Path(__file__).resolve().parents[1] / "app"


def modules(folder: str) -> dict[str, ast.Module]:
    return {
        path.name: ast.parse(path.read_text())
        for path in sorted((APP / folder).glob("*.py"))
        if path.name != "__init__.py"
    }


def imported(tree: ast.AST) -> set[str]:
    """Every module a file imports, as dotted names (`app.db.engine`, `fastapi`)."""
    found: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            found.update(alias.name for alias in node.names)
        elif isinstance(node, ast.ImportFrom) and node.module and node.level == 0:
            found.add(node.module)
            # `from app.services import archive` imports the module app.services.archive.
            found.update(f"{node.module}.{alias.name}" for alias in node.names)
    return found


def starts(names: set[str], *prefixes: str) -> list[str]:
    return sorted(n for n in names if any(n == p or n.startswith(p + ".") for p in prefixes))


def test_services_never_import_the_web_framework_or_routers() -> None:
    for name, tree in modules("services").items():
        bad = starts(imported(tree), "fastapi", "starlette", "app.routers", "app.deps", "app.main")
        assert not bad, f"services/{name} imports {bad}"


def test_routers_never_touch_the_database_directly() -> None:
    for name, tree in modules("routers").items():
        bad = starts(imported(tree), "app.db", "sqlalchemy")
        assert not bad, f"routers/{name} imports {bad}; call a service instead"


def test_db_imports_no_services_routers_or_schemas() -> None:
    for name, tree in modules("db").items():
        bad = starts(imported(tree), "app.services", "app.routers", "app.schemas", "app.deps")
        assert not bad, f"db/{name} imports {bad}"


def test_schemas_import_nothing_from_the_layers_above() -> None:
    for name, tree in modules("schemas").items():
        bad = starts(imported(tree), "app.services", "app.routers", "app.db", "app.deps")
        assert not bad, f"schemas/{name} imports {bad}"


def test_services_do_not_import_each_other_in_a_cycle() -> None:
    graph: dict[str, set[str]] = {}
    for name, tree in modules("services").items():
        mine = f"app.services.{name.removesuffix('.py')}"
        graph[mine] = {m for m in imported(tree) if m.startswith("app.services.") and m != mine}
    state: dict[str, int] = {}

    def visit(node: str, path: list[str]) -> None:
        if state.get(node) == 2:
            return
        if state.get(node) == 1:
            pytest.fail("services import each other in a cycle: " + " -> ".join([*path, node]))
        state[node] = 1
        for nxt in graph.get(node, ()):
            visit(nxt, [*path, node])
        state[node] = 2

    for node in graph:
        visit(node, [])


@pytest.mark.parametrize("folder", ["services", "routers", "db", "schemas"])
def test_only_main_turns_errors_into_http_responses(folder: str) -> None:
    for name, tree in modules(folder).items():
        source = ast.unparse(tree)
        for forbidden in (
            "exception_handler",
            "add_exception_handler",
            "JSONResponse",
            "HTTPException",
        ):
            assert forbidden not in source, f"{folder}/{name} uses {forbidden}; only main.py may"


def test_services_and_routers_use_the_archive_filter_not_their_own() -> None:
    """Every read goes through active() (R3): nothing outside archive.py filters archived_at."""
    for folder in ("services", "routers"):
        for name, tree in modules(folder).items():
            if name == "archive.py":
                continue
            source = ast.unparse(tree)
            assert "archived_at" not in source, f"{folder}/{name} touches archived_at; use active()"
