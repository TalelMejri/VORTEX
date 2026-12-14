"""DuckDB helpers and the SQL macros the task scripts rely on.

Rebuilt for this app: the team's original package was not available. See pipeline/README.md.
"""
from __future__ import annotations

from pathlib import Path

import duckdb


def lit(value) -> str:
    """A value as an SQL string literal."""
    return "'" + str(value).replace("'", "''") + "'"


def qi(name) -> str:
    """A column name as a quoted SQL identifier."""
    return '"' + str(name).replace('"', '""') + '"'


MACROS = (
    # 'YYYYMM', 'YYYY-MM…' or a month number -> 'YYYY-MM'
    """CREATE OR REPLACE TEMP MACRO month_key(m, y) AS (
        CASE WHEN regexp_matches(trim(CAST(m AS VARCHAR)), '^[0-9]{6}$')
                  THEN substr(trim(CAST(m AS VARCHAR)), 1, 4) || '-' || substr(trim(CAST(m AS VARCHAR)), 5, 2)
             WHEN regexp_matches(trim(CAST(m AS VARCHAR)), '^[0-9]{4}-[0-9]{2}') THEN substr(trim(CAST(m AS VARCHAR)), 1, 7)
             WHEN regexp_matches(trim(CAST(m AS VARCHAR)), '^[0-9]{1,2}$') THEN CAST(y AS VARCHAR) || '-' || lpad(trim(CAST(m AS VARCHAR)), 2, '0')
        END)""",
    "CREATE OR REPLACE TEMP MACRO month_idx(m) AS (TRY_CAST(substr(m, 1, 4) AS INTEGER) * 12 + TRY_CAST(substr(m, 6, 2) AS INTEGER))",
    "CREATE OR REPLACE TEMP MACRO norm_txt(x) AS upper(trim(CAST(x AS VARCHAR)))",
    """CREATE OR REPLACE TEMP MACRO to_bool(x) AS (
        CASE WHEN lower(trim(CAST(x AS VARCHAR))) IN ('success', '1', 'true', 'yes') THEN 1
             WHEN lower(trim(CAST(x AS VARCHAR))) IN ('failure', '0', 'false', 'no') THEN 0 END)""",
)


def connect(database: Path, memory: str = "1000MB", threads: int = 2) -> duckdb.DuckDBPyConnection:
    """A connection that spills to disk instead of running out of memory."""
    database.parent.mkdir(parents=True, exist_ok=True)
    con = duckdb.connect(str(database))
    con.execute(f"SET memory_limit={lit(memory)}")
    con.execute(f"SET threads={int(threads)}")
    con.execute("SET preserve_insertion_order=false")
    con.execute(f"SET temp_directory={lit((database.parent / 'spill').as_posix())}")
    for macro in MACROS:
        con.execute(macro)
    return con
