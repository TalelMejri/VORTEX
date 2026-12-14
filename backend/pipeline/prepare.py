"""Builds what the task scripts read, from the team's files on S3. Everything stays on this instance.

    python prepare.py bss       cleaned monthly BSS of the task customers            (about a minute)
    python prepare.py sessions  SmartCare voice calls and data sessions              (the long one)
    python prepare.py engine    site quality (qos_site) and usage notes (qoe_client)

Finished parts are skipped, so an interrupted run can simply be started again.
"""
from __future__ import annotations

import os
import subprocess
import sys
import time

import numpy as np
import pandas as pd

import config
from cxpulse.db import connect, lit, qi

BUCKET = os.environ.get("VORTEX_BUCKET", "s3://odc-hackathon-tn-2026-assets/Data")
RAW, WORK = config.RAW, config.WORK
STAGING, OUTPUTS = WORK / "staging", WORK / "outputs"
STARTED = time.time()

EXTRA = ["competition/t1_churn/train.csv", "competition/t1_churn/test.csv", "competition/t1_churn/bss_history.csv", "competition/t1_churn/sample_submission.csv",
         "competition/t2_typology/train.csv", "competition/t2_typology/test.csv", "competition/t2_typology/sample_submission.csv",
         "competition/t3_segmentation/customers.csv", "competition/t3_segmentation/sample_submission.csv",
         "lot_teams/bss/bss_mobile_2026.csv", "lot_teams/bss/bss_maxbox_2026.csv",
         "lot_teams/reclamations/reclamations_mobile_2026.csv", "lot_teams/reclamations/reclamations_maxbox_2026.csv",
         "lot_teams/incidents/incidents_sites_2026.csv", "lot_teams/kpi_radio/kpi_radio_2g_daily.csv", "lot_teams/kpi_radio/kpi_radio_4g_daily.csv"]
SESSION_TEXT = ("msisdn", "cell", "xdr_type", "page_browsing_status", "page_response_status", "streaming_success")
SESSION_NUMBERS = ("dl_thr_kbps", "dl_rtt_us", "dl_packet_loss_pct", "initial_buffer_delay_ms", "stall_count", "low_def_duration_ms",
                   "interactive_delay_ms", "dl_traffic_kb", "ul_traffic_kb")


def step(text: str, count: int | None = None) -> None:
    print(f"[{time.time() - STARTED:7.1f}s] {text}" + (f": {count:,}" if count is not None else ""), flush=True)


def csv(path) -> str:
    return f"read_csv({lit(path.as_posix())}, header=true, all_varchar=true, ignore_errors=true)"


def fetch(relative: str, target=None):
    """Downloads one file from the data bucket unless it is already here."""
    target = target or RAW / relative
    if not target.exists() or target.stat().st_size == 0:
        target.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(["aws", "s3", "cp", f"{BUCKET}/{relative}", str(target), "--only-show-errors"], check=True)
    return target


def listing(prefix: str) -> list[str]:
    local = RAW / prefix
    if local.is_dir():  # test runs work on local files
        return sorted(p.name for p in local.glob("*.csv.gz"))
    out = subprocess.run(["aws", "s3", "ls", f"{BUCKET}/{prefix}/"], check=True, capture_output=True, text=True).stdout
    return sorted(line.split()[-1] for line in out.splitlines() if line.endswith(".csv.gz"))


def customers(con) -> None:
    """Every customer any task asks about."""
    parts = " UNION ".join(f"SELECT msisdn FROM {csv(RAW / f'competition/{name}.csv')}"
                           for name in ("t1_churn/train", "t1_churn/test", "t2_typology/train", "t2_typology/test", "t3_segmentation/customers"))
    con.execute(f"CREATE OR REPLACE TEMP TABLE wanted AS {parts}")


def copy(con, query: str, path) -> None:
    """Writes to a temporary name first, so that a half-written file is never taken for a finished one."""
    path.parent.mkdir(parents=True, exist_ok=True)
    partial = path.with_suffix(".part")
    con.execute(f"COPY ({query}) TO {lit(partial.as_posix())} (FORMAT parquet, COMPRESSION zstd)")
    partial.replace(path)


def bss(con) -> None:
    text = ("month", "msisdn", "offer_name", "type_offre", "ligne_pdt", "prgname", "contract_status", "localisation", "site", "entity_name", "entity_type_name")
    for product in ("mobile", "maxbox"):
        out = STAGING / f"bss_{product}.parquet"
        if out.exists():
            continue
        source = RAW / f"lot_teams/bss/bss_{product}_2026.csv"
        names = [r[0] for r in con.execute(f"DESCRIBE SELECT * FROM {csv(source)}").fetchall()]
        columns = ", ".join(qi(n) if n in text else f"TRY_CAST(replace({qi(n)}, ',', '.') AS DOUBLE) AS {qi(n)}" for n in names)
        copy(con, f"SELECT {columns} FROM {csv(source)} WHERE msisdn IN (SELECT msisdn FROM wanted)", out)
        step(f"staged bss_{product}", con.execute(f"SELECT count(*) FROM read_parquet({lit(out.as_posix())})").fetchone()[0])


def sessions(con) -> None:
    out = STAGING / "smartcare_voix.parquet"
    if not out.exists():
        source = fetch("lot_teams/smartcare/smartcare_voix_cdr.csv")
        copy(con, f"""SELECT msisdn, TRY_CAST(start_time AS TIMESTAMP) AS start_time, connection_status, initial_cell,
                             TRY_CAST(alerting_time_ms AS DOUBLE) AS alerting_time_ms, TRY_CAST(wireless_drop_time_ms AS DOUBLE) AS wireless_drop_time_ms, wireless_drop_cause
                      FROM {csv(source)} WHERE msisdn IN (SELECT msisdn FROM wanted)""", out)
        source.unlink()
        step("staged voice calls", con.execute(f"SELECT count(*) FROM read_parquet({lit(out.as_posix())})").fetchone()[0])
    columns = ", ".join([*SESSION_TEXT, "TRY_CAST(start_time AS TIMESTAMP) AS start_time", *[f"TRY_CAST({c} AS DOUBLE) AS {c}" for c in SESSION_NUMBERS]])
    for folder, kind in (("up_mobile", "mobile"), ("up_maxbox", "maxbox")):
        prefix = f"lot_teams/smartcare_userplane/{kind}"
        names = listing(prefix)
        for i, name in enumerate(names, 1):
            out = STAGING / folder / name.replace(".csv.gz", ".parquet")
            if out.exists():
                continue
            local = (RAW / prefix).is_dir() and (RAW / prefix / name).exists()
            source = RAW / prefix / name if local else fetch(f"{prefix}/{name}", WORK / "download" / name)
            copy(con, f"SELECT {columns} FROM {csv(source)} WHERE msisdn IN (SELECT msisdn FROM wanted)", out)
            if not local:
                source.unlink()
            step(f"staged {kind} data sessions, day {i} of {len(names)}", con.execute(f"SELECT count(*) FROM read_parquet({lit(out.as_posix())})").fetchone()[0])


# --------------------------------------------------------------------------- site quality (qos_site)
# (good threshold, bad threshold, best, worst) of each indicator: the same scale as the app.
SCALES = {
    "setup_4g": (98, 97, 100, 88), "drop_4g": (1.5, 2, 0, 8), "prb": (78, 80, 30, 100), "dl": (5, 4, 25, 0), "ul": (1.2, 1, 6, 0),
    "cqi": (7.5, 7, 12, 3), "interference": (-105, -100, -118, -88), "delay": (190, 200, 40, 420), "setup_2g": (98, 97, 100, 88), "drop_2g": (2, 3, 0, 8),
}
WEIGHTS = {"setup_4g": 0.12, "drop_4g": 0.12, "prb": 0.18, "dl": 0.16, "ul": 0.06, "cqi": 0.08, "interference": 0.05, "delay": 0.05, "setup_2g": 0.12, "drop_2g": 0.12}


def note(values: pd.Series, scale) -> np.ndarray:
    good, bad, best, worst = scale
    points = sorted([(best, 100), (good, 80), (bad, 50), (worst, 0)])
    return np.where(values.isna(), np.nan, np.interp(values.fillna(0), [p[0] for p in points], [p[1] for p in points]))


def site_quality(con) -> None:
    out = OUTPUTS / "qos_site.parquet"
    if out.exists():
        return
    mapping = {
        "4g": {"setup_4g": "erab_sr_pct", "drop_4g": "drop_rate_pct", "prb": "dl_prb_load_pct", "dl": "dl_user_thr_mbps", "ul": "ul_user_thr_mbps",
               "cqi": "avg_cqi", "interference": "ul_interference_dbm", "delay": "dl_radio_delay_ms"},
        "2g": {"setup_2g": "cssr_speech_pct", "drop_2g": "drop_rate_speech_pct"},
    }
    frames = []
    for tech, columns in mapping.items():
        selected = ", ".join(f"avg(TRY_CAST({c} AS DOUBLE)) AS {name}" for name, c in columns.items())
        frames.append(con.execute(f"""SELECT upper(substr(cell, 1, 8)) AS site_code, TRY_CAST(date AS DATE) AS day, {selected}
                                      FROM {csv(RAW / f'lot_teams/kpi_radio/kpi_radio_{tech}_daily.csv')} WHERE TRY_CAST(date AS DATE) IS NOT NULL GROUP BY 1, 2""").df())
        step(f"{tech} site-days", len(frames[-1]))
    days = frames[0].merge(frames[1], on=["site_code", "day"], how="outer")
    total, weight = np.zeros(len(days)), np.zeros(len(days))
    for name, scale in SCALES.items():
        if name not in days.columns:
            continue
        # 2G indicators only count where the site has no 4G measurement that day.
        values = days[name].where(days.get("setup_4g").isna()) if name.endswith("_2g") else days[name]
        score = note(values, scale)
        total += np.nan_to_num(score) * WEIGHTS[name]
        weight += ~np.isnan(score) * WEIGHTS[name]
    days["radio"] = np.where(weight > 0, total / np.where(weight > 0, weight, 1), np.nan)

    con.register("radio_days", days[["site_code", "day", "radio"]].dropna())
    # Outage minutes and incidents of each site on each day, from the incident file.
    incidents = f"""
      WITH i AS (SELECT upper(site_code) AS site_code, TRY_CAST(date_debut AS TIMESTAMP) AS a,
                        COALESCE(TRY_CAST(date_fin AS TIMESTAMP), TRY_CAST(date_debut AS TIMESTAMP) + INTERVAL 1 HOUR) AS b
                 FROM {csv(RAW / 'lot_teams/incidents/incidents_sites_2026.csv')}),
      d AS (SELECT site_code, a, b, CAST(unnest(generate_series(date_trunc('day', a), date_trunc('day', least(b, a + INTERVAL 60 DAY)), INTERVAL 1 DAY)) AS DATE) AS day
            FROM i WHERE a IS NOT NULL AND b >= a)
      SELECT site_code, day, count(*) FILTER (WHERE CAST(a AS DATE) = day) AS n_incidents,
             least(1440, sum(date_diff('minute', greatest(a, CAST(day AS TIMESTAMP)), least(b, CAST(day AS TIMESTAMP) + INTERVAL 1 DAY)))) AS outage_min
      FROM d GROUP BY 1, 2"""
    con.execute(f"""CREATE OR REPLACE TEMP TABLE site_days AS
      SELECT r.site_code, r.day,
             0.75 * r.radio + 0.25 * 100 * (1 - least(1.0, COALESCE(i.outage_min, 0) / 720.0)) AS qos_score,
             COALESCE(i.n_incidents, 0) AS n_incidents, COALESCE(i.outage_min, 0) AS outage_min
      FROM radio_days r LEFT JOIN ({incidents}) i ON i.site_code = r.site_code AND i.day = r.day""")
    copy(con, """SELECT site_code, strftime(day, '%Y-%m-%d') AS period, 'day' AS grain, qos_score, n_incidents, outage_min FROM site_days
                 UNION ALL
                 SELECT site_code, strftime(day, '%Y-%m') AS period, 'month' AS grain, avg(qos_score), sum(n_incidents), sum(outage_min) FROM site_days GROUP BY 1, 2""", out)
    step("site quality rows", con.execute(f"SELECT count(*) FROM read_parquet({lit(out.as_posix())})").fetchone()[0])


# -------------------------------------------------------------------------- usage notes (qoe_client)
# The column (or expression) each configured dimension is read from, and which rows are its events.
NAVIGATION = {"success": "to_bool(COALESCE(page_browsing_status, page_response_status))", "latency": "CASE WHEN dl_rtt_us > 0 THEN dl_rtt_us / 1000.0 END",
              "throughput": "CASE WHEN dl_thr_kbps > 0 THEN dl_thr_kbps END", "packet_loss": "dl_packet_loss_pct"}
STREAMING = {"start_success": "to_bool(streaming_success)", "stalls": "stall_count", "start_wait": "initial_buffer_delay_ms", "low_definition": "low_def_duration_ms"}
MESSAGING = {"im_delay": "interactive_delay_ms"}
VOICE = {
    # A call the caller gave up on is not a network failure and is left out.
    "setup_success": "CASE WHEN lower(connection_status) = 'failure' THEN 0 WHEN lower(connection_status) IN ('success', 'handover_out') THEN 1 END",
    "drop": "CASE WHEN lower(connection_status) IN ('success', 'handover_out') THEN (CASE WHEN COALESCE(wireless_drop_time_ms, 0) > 0 OR COALESCE(wireless_drop_cause, '') <> '' THEN 0 ELSE 1 END) END",
    "setup_delay": "CASE WHEN alerting_time_ms > 0 THEN alerting_time_ms END",
}


def counters(usage: str, sources: dict) -> list[str]:
    """For every dimension of a usage: how many events, how many good, how many degraded."""
    out = []
    for name, spec in config.ENGINE["qoe"]["dimensions"][usage].items():
        x = sources[name]
        if spec.get("kind") == "binary":
            good, degraded = f"{x} = 1", "FALSE"
        else:
            good = f"{x} <= {spec['good']}" if spec["dir"] == "down" else f"{x} >= {spec['good']}"
            within = f"{x} <= {spec['bad']}" if spec["dir"] == "down" else f"{x} >= {spec['bad']}"
            degraded = f"({within}) AND NOT ({good})"
        out += [f"count({x}) AS {usage}__{name}__n", f"count(*) FILTER (WHERE {good}) AS {usage}__{name}__good",
                f"count(*) FILTER (WHERE {degraded}) AS {usage}__{name}__mid"]
    return out


def usage_scores(frame: pd.DataFrame, usage: str) -> pd.Series:
    minimum = config.ENGINE["qoe"]["min_events_per_dimension"]
    total, weight = np.zeros(len(frame)), np.zeros(len(frame))
    for name, spec in config.ENGINE["qoe"]["dimensions"][usage].items():
        n = frame.get(f"{usage}__{name}__n")
        if n is None:
            continue
        n = n.fillna(0).to_numpy(dtype=float)
        good = frame[f"{usage}__{name}__good"].fillna(0).to_numpy(dtype=float)
        mid = frame[f"{usage}__{name}__mid"].fillna(0).to_numpy(dtype=float)
        counted = n >= minimum
        total += np.where(counted, 100 * (good + 0.5 * mid) / np.where(n > 0, n, 1), 0) * spec["weight"]
        weight += counted * spec["weight"]
    return pd.Series(np.where(weight > 0, total / np.where(weight > 0, weight, 1), np.nan), index=frame.index).round(2)


def usage_notes(con) -> None:
    out = OUTPUTS / "qoe_client.parquet"
    if out.exists():
        return
    sources = []
    days = [p.as_posix() for folder in ("up_mobile", "up_maxbox") for p in sorted((STAGING / folder).glob("*.parquet"))]
    if days:
        # One day at a time: only the counts are kept, so memory stays small.
        columns = ["msisdn", *counters("navigation", NAVIGATION), *counters("streaming", STREAMING), *counters("messagerie", MESSAGING)]
        for i, day in enumerate(days):
            query = f"SELECT {', '.join(columns)} FROM read_parquet({lit(day)}) GROUP BY msisdn"
            sites = f"SELECT msisdn, upper(substr(cell, 1, 8)) AS site, count(*) AS n FROM read_parquet({lit(day)}) WHERE cell IS NOT NULL GROUP BY 1, 2"
            con.execute(f"CREATE OR REPLACE TEMP TABLE day_counts AS {query}" if i == 0 else f"INSERT INTO day_counts {query}")
            con.execute(f"CREATE OR REPLACE TEMP TABLE day_sites AS {sites}" if i == 0 else f"INSERT INTO day_sites {sites}")
        names = [r[0] for r in con.execute("DESCRIBE day_counts").fetchall()][1:]
        sources.append(con.execute(f"SELECT msisdn, {', '.join(f'sum({n}) AS {n}' for n in names)} FROM day_counts GROUP BY msisdn").df())
        step("customers with data sessions", len(sources[-1]))
    voice = STAGING / "smartcare_voix.parquet"
    if voice.exists():
        sources.append(con.execute(f"SELECT msisdn, {', '.join(counters('voix', VOICE))} FROM read_parquet({lit(voice.as_posix())}) GROUP BY msisdn").df())
        step("customers with voice calls", len(sources[-1]))
    if not sources:
        raise RuntimeError("no staged SmartCare data: run `python prepare.py sessions` first")
    frame = sources[0]
    for other in sources[1:]:
        frame = frame.merge(other, on="msisdn", how="outer")
    for usage in ("voix", "navigation", "streaming", "messagerie"):
        frame[f"score_{usage}"] = usage_scores(frame, usage)

    # The most used site in SmartCare, for customers whose BSS row names none.
    if days:
        main = con.execute("SELECT msisdn, arg_max(site, n) AS site_smartcare FROM (SELECT msisdn, site, sum(n) AS n FROM day_sites GROUP BY 1, 2) GROUP BY 1").df()
        frame = frame.merge(main, on="msisdn", how="left")
    else:
        frame["site_smartcare"] = None
    con.register("notes", frame[["msisdn", "score_voix", "score_navigation", "score_streaming", "score_messagerie", "site_smartcare"]])
    copy(con, "SELECT * FROM notes", out)
    step("usage notes", len(frame))


def home_sites(con) -> None:
    out = OUTPUTS / "cx_client_score.parquet"
    files = [p.as_posix() for p in (STAGING / "bss_mobile.parquet", STAGING / "bss_maxbox.parquet") if p.exists()]
    if out.exists() or not files:
        return
    rel = "read_parquet([" + ", ".join(lit(f) for f in files) + "], union_by_name=true)"
    copy(con, f"SELECT msisdn, arg_max(upper(site), month) AS site_code FROM {rel} WHERE COALESCE(site, '') <> '' GROUP BY 1", out)
    step("home sites", con.execute(f"SELECT count(*) FROM read_parquet({lit(out.as_posix())})").fetchone()[0])


def main(stages: list[str]) -> None:
    for folder in (WORK, STAGING, OUTPUTS):
        folder.mkdir(parents=True, exist_ok=True)
    os.chmod(WORK, 0o700)
    con = connect(WORK / "prepare.duckdb", config.MEMORY, config.THREADS)
    local = os.environ.get("VORTEX_OFFLINE") == "1"
    if not local:
        for relative in EXTRA:
            fetch(relative)
        step("files present")
    if {"bss", "sessions"} & set(stages):
        customers(con)
    if "bss" in stages:
        bss(con)
    if "sessions" in stages:
        sessions(con)
    if "engine" in stages:
        site_quality(con)
        usage_notes(con)
        home_sites(con)
    step("done")


if __name__ == "__main__":
    wanted = sys.argv[1:] or ["bss", "sessions", "engine"]
    try:
        main(wanted)
    except Exception as error:  # messages can quote data, so only the kind and place are shown
        import traceback

        (WORK / "prepare-error.log").write_text(traceback.format_exc(), encoding="utf-8")
        frames = traceback.extract_tb(error.__traceback__)
        print(f"FAILED: {type(error).__name__} at line {' > '.join(str(f.lineno) for f in frames[-3:])}. Details are in {WORK / 'prepare-error.log'}")
        sys.exit(1)
