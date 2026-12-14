"""Turns the team's files into the compact tables the VORTEX server reads.

    python etl.py                 real run: needs the T1, T2 and T3 result files
    python etl.py --allow-missing test run: missing results are marked as placeholders

Raw files:  $VORTEX_RAW          (default ~/vortex/raw, filled by fetch-data.sh)
Output:     $VORTEX_DATA         (default ~/vortex/data)
Results:    $VORTEX_PREDICTIONS  (default ~/cxpulse/submissions:~/cxpulse/outputs:~/vortex/predictions)

Only step names and row counts are printed: customer values never reach the terminal or the logs.
"""
from __future__ import annotations

import datetime as dt
import json
import os
import sys
import time
import unicodedata
from pathlib import Path

import duckdb

HERE = Path(__file__).resolve().parent
RAW = Path(os.environ.get("VORTEX_RAW", "~/vortex/raw")).expanduser()
OUT = Path(os.environ.get("VORTEX_DATA", "~/vortex/data")).expanduser()
PRED_DIRS = [Path(p).expanduser() for p in os.environ.get("VORTEX_PREDICTIONS", os.pathsep.join(["~/cxpulse/submissions", "~/cxpulse/outputs", "~/vortex/predictions"])).split(os.pathsep) if p]
GEO = Path(os.environ.get("VORTEX_GEO", HERE / "geo"))
WORK = Path(os.environ.get("VORTEX_WORK", "~/vortex/work")).expanduser()

RESULT_FILES = {
    "churn": ["t1_final.csv", "submission_t1.csv"],
    "typology": ["t2_final.csv", "submission_t2.csv"],
    "qoe": ["t3_formula.csv", "submission_t3.csv", "submission_t4.csv"],
}
MONTHS = [f"2026{m:02d}" for m in range(1, 10)]  # observed history: January to September
ALLOW_MISSING = "--allow-missing" in sys.argv

con = duckdb.connect()
STARTED = time.time()


def step(name: str, count: int | None = None) -> None:
    print(f"[{time.time() - STARTED:6.1f}s] {name}" + (f": {count:,}" if count is not None else ""), flush=True)


def lit(value: str) -> str:
    return "'" + str(value).replace("'", "''") + "'"


def csv(path: Path | str) -> str:
    full = path if isinstance(path, Path) else RAW / path
    return f"read_csv({lit(full.as_posix())}, header=true, all_varchar=true)"


def write(name: str, payload) -> None:
    (OUT / f"{name}.json").write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def rows(sql: str) -> list[dict]:
    cursor = con.execute(sql)
    names = [d[0] for d in cursor.description]
    return [dict(zip(names, record)) for record in cursor.fetchall()]


def scalar(sql: str):
    return con.execute(sql).fetchone()[0]


# ---------------------------------------------------------------------------------------- geography
def slug(name: str | None) -> str:
    text = unicodedata.normalize("NFKD", name or "").encode("ascii", "ignore").decode().lower()
    return "".join(ch for ch in text if ch.isalnum())


GOVERNORATE_IDS = {slug(g): g for g in [
    "tunis", "ariana", "ben-arous", "manouba", "nabeul", "zaghouan", "bizerte", "beja", "jendouba", "kef", "siliana", "sousse",
    "monastir", "mahdia", "sfax", "kairouan", "kasserine", "sidi-bouzid", "gabes", "medenine", "tataouine", "gafsa", "tozeur", "kebili"]}
GOVERNORATE_IDS.update({"lekef": "kef", "lamanouba": "manouba", "mannouba": "manouba", "gafsa": "gafsa"})


def inside(x: float, y: float, ring: list) -> bool:
    hit = False
    j = len(ring) - 1
    for i in range(len(ring)):
        xi, yi = ring[i][0], ring[i][1]
        xj, yj = ring[j][0], ring[j][1]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            hit = not hit
        j = i
    return hit


def load_delegations() -> list[dict]:
    features = json.loads((GEO / "delegations.json").read_text(encoding="utf-8"))["features"]
    out = []
    for f in features:
        geometry = f["geometry"]
        polygons = [geometry["coordinates"]] if geometry["type"] == "Polygon" else geometry["coordinates"]
        points = [p for poly in polygons for p in poly[0]]
        out.append({"id": f["properties"]["id"], "gov": f["properties"]["gov"], "polygons": polygons,
                    "centre": (sum(p[0] for p in points) / len(points), sum(p[1] for p in points) / len(points))})
    return out


def locate(lon: float, lat: float, governorate: str | None, delegations: list[dict]) -> tuple[str, str]:
    """The delegation containing the point, preferring the inventory's own governorate."""
    own = [d for d in delegations if d["gov"] == governorate]
    for pool in (own, delegations):
        for d in pool:
            for poly in d["polygons"]:
                if inside(lon, lat, poly[0]) and not any(inside(lon, lat, hole) for hole in poly[1:]):
                    if governorate is None or d["gov"] == governorate or pool is delegations:
                        return (governorate or d["gov"]), (d["id"] if d["gov"] == (governorate or d["gov"]) else "")
    pool = own or delegations
    nearest = min(pool, key=lambda d: (d["centre"][0] - lon) ** 2 + (d["centre"][1] - lat) ** 2)
    return (governorate or nearest["gov"]), nearest["id"]


def build_sites() -> None:
    delegations = load_delegations()
    records, skipped = [], 0
    for r in rows(f"SELECT site_code, latitude, longitude, gouvernorat, cellules_2g, cellules_3g, cellules_4g, cellules_5g FROM {csv('lot_teams/inventaire/inventaire_sites.csv')}"):
        try:
            lat, lon = float(r["latitude"]), float(r["longitude"])
        except (TypeError, ValueError):
            skipped += 1
            continue
        governorate, delegation = locate(lon, lat, GOVERNORATE_IDS.get(slug(r["gouvernorat"])), delegations)
        if not delegation:
            delegation = min((d for d in delegations if d["gov"] == governorate), key=lambda d: (d["centre"][0] - lon) ** 2 + (d["centre"][1] - lat) ** 2)["id"]
        technologies = [t for t, col in (("2G", "cellules_2g"), ("3G", "cellules_3g"), ("4G", "cellules_4g"), ("5G", "cellules_5g")) if float(r[col] or 0) > 0]
        records.append({"id": r["site_code"], "governorateId": governorate, "delegationId": delegation, "position": [lon, lat], "technologies": technologies or ["4G"]})
    write("sites", records)
    con.execute("CREATE TEMP TABLE site(id VARCHAR PRIMARY KEY, governorateId VARCHAR, delegationId VARCHAR)")
    con.executemany("INSERT OR IGNORE INTO site VALUES (?, ?, ?)", [(s["id"], s["governorateId"], s["delegationId"]) for s in records])
    step("sites", len(records))
    if skipped:
        step("sites without coordinates, left out", skipped)


# --------------------------------------------------------------------------------------- radio KPIs
KPIS_4G = {
    "dlThroughput": "dl_user_thr_mbps", "ulThroughput": "ul_user_thr_mbps", "prbLoad": "dl_prb_load_pct", "interference": "ul_interference_dbm",
    "dlDelay": "dl_radio_delay_ms", "cqi": "avg_cqi", "setupSuccess": "erab_sr_pct", "dropRate": "drop_rate_pct",
}
KPIS_2G = {"setupSuccess": "cssr_speech_pct", "dropRate": "drop_rate_speech_pct"}


def build_kpis() -> str:
    """Four weekly averages per site (week 0 = the last seven days) and national daily averages."""
    last = scalar(f"SELECT max(TRY_CAST(date AS DATE)) FROM {csv('lot_teams/kpi_radio/kpi_radio_4g_daily.csv')}")
    since = last - dt.timedelta(days=89)
    for tech, path, mapping in (("4g", "lot_teams/kpi_radio/kpi_radio_4g_daily.csv", KPIS_4G), ("2g", "lot_teams/kpi_radio/kpi_radio_2g_daily.csv", KPIS_2G)):
        columns = ", ".join(f"avg(TRY_CAST({col} AS DOUBLE)) AS {name}" for name, col in mapping.items())
        con.execute(f"""CREATE TEMP TABLE daily_{tech} AS
            SELECT upper(substr(cell, 1, 8)) AS site, TRY_CAST(date AS DATE) AS day, {columns}
            FROM {csv(path)} WHERE TRY_CAST(date AS DATE) >= DATE {lit(since)} GROUP BY 1, 2""")
        step(f"{tech.upper()} site-days", scalar(f"SELECT count(*) FROM daily_{tech}"))

    weekly: dict[str, dict] = {}
    for tech, mapping in (("2g", KPIS_2G), ("4g", KPIS_4G)):  # 4G last: it wins over 2G
        columns = ", ".join(f"avg({name}) AS {name}" for name in mapping)
        for r in rows(f"""SELECT site, date_diff('day', day, DATE {lit(last)}) // 7 AS week, {columns} FROM daily_{tech}
                          WHERE site IN (SELECT id FROM site) AND date_diff('day', day, DATE {lit(last)}) < 28 GROUP BY 1, 2"""):
            weeks = weekly.setdefault(r["site"], [{}, {}, {}, {}])
            weeks[r["week"]].update({k: round(v, 3) for k, v in r.items() if k not in ("site", "week") and v is not None})
    write("kpis", weekly)
    step("sites with radio KPIs", len(weekly))

    columns = ", ".join(f"avg({name}) AS {name}" for name in KPIS_4G)
    history = [{**{k: round(v, 3) for k, v in r.items() if k != "date" and v is not None}, "date": r["date"].isoformat()}
               for r in rows(f"SELECT day AS date, {columns} FROM daily_4g WHERE site IN (SELECT id FROM site) GROUP BY 1 ORDER BY 1")]
    write("history", history)
    return last.isoformat()


# ---------------------------------------------------------------------------------------- incidents
SEVERITY = {"critique": "critical", "majeur": "major", "mineur": "minor"}
CRISIS = {"rouge": "red", "jaune": "yellow"}


def cause_of(family: str | None) -> str:
    f = slug(family)
    if f.startswith("env"):
        return "power"
    if f.startswith("transmission"):
        return "transmission"
    if f.startswith("conditions"):
        return "environment"
    if f == "radio" or not f:
        return "radio"
    return "software"


def build_incidents(as_of: dt.datetime) -> None:
    since = as_of - dt.timedelta(days=180)
    links: dict[str, list[str]] = {}
    for r in rows(f"SELECT incident_id, site_code FROM {csv('lot_teams/incidents/incidents_sites_2026.csv')} WHERE site_code IN (SELECT id FROM site)"):
        links.setdefault(r["incident_id"], []).append(r["site_code"])
    where = dict((r["id"], r) for r in rows("SELECT * FROM site"))
    out = []
    for r in rows(f"""SELECT incident_id, type, TRY_CAST(date_debut AS TIMESTAMP) AS start, TRY_CAST(duree_min AS DOUBLE) AS minutes, en_cours, famille, criticite, crise,
                             cellules_2g, cellules_3g, cellules_4g, cellules_5g
                      FROM {csv('lot_teams/incidents/incidents_2026.csv')}
                      WHERE TRY_CAST(date_debut AS TIMESTAMP) >= TIMESTAMP {lit(since)} OR en_cours = '1' ORDER BY start"""):
        sites = links.get(r["incident_id"])
        if not sites or r["start"] is None:
            continue
        running = str(r["en_cours"]).strip() == "1"
        elapsed = max(1, int((as_of - r["start"]).total_seconds() // 60))
        minutes = max(int(r["minutes"] or 0), elapsed + 60 if running else 1)
        place = where[sites[0]]
        out.append({
            "id": r["incident_id"], "siteIds": sites, "governorateId": place["governorateId"], "delegationId": place["delegationId"],
            "type": "service" if slug(r["type"]) == "service" else "site", "severity": SEVERITY.get(slug(r["criticite"]), "minor"),
            "cause": cause_of(r["famille"]),
            "technologies": [t for t, col in (("2G", "cellules_2g"), ("3G", "cellules_3g"), ("4G", "cellules_4g"), ("5G", "cellules_5g"))
                             if str(r[col] or "").strip() not in ("", "0")],
            "start": r["start"].isoformat() + "Z", "durationMinutes": minutes, "status": "open" if running else "resolved",
            "crisis": CRISIS.get(slug(r["crise"]), "none"),
        })
    write("incidents", out)
    step("incidents (180 days)", len(out))


# ----------------------------------------------------------------------------------------- results
def formula_parts() -> tuple[dict, dict | None]:
    """The T3 component notes per customer and the weights used, when the pipeline exported them."""
    folder = next((d for d in PRED_DIRS if (d / "t3_components.parquet").is_file() and (d / "t3_weights.json").is_file()), None)
    if folder is None:
        return {}, None
    parts = {}
    for r in rows(f"SELECT * FROM read_parquet({lit((folder / 't3_components.parquet').as_posix())})"):
        customer = r.pop("msisdn")
        parts[customer] = {k[2:]: round(v, 1) for k, v in r.items() if v is not None and v == v}
    return parts, json.loads((folder / "t3_weights.json").read_text(encoding="utf-8"))


def find_results() -> dict[str, Path]:
    found = {}
    for kind, names in RESULT_FILES.items():
        for folder in PRED_DIRS:
            match = next((folder / n for n in names if (folder / n).is_file()), None)
            if match:
                found[kind] = match
                break
    return found


def load_results(found: dict[str, Path]) -> None:
    con.execute("CREATE TEMP TABLE churn(msisdn VARCHAR, score DOUBLE)")
    con.execute("CREATE TEMP TABLE qoe(msisdn VARCHAR, score DOUBLE)")
    con.execute("CREATE TEMP TABLE typed(contact_id VARCHAR, code VARCHAR)")
    if "churn" in found:
        con.execute(f"INSERT INTO churn SELECT msisdn, TRY_CAST(score AS DOUBLE) FROM {csv(found['churn'])}")
        step("churn scores read", scalar("SELECT count(*) FROM churn WHERE score IS NOT NULL"))
    if "qoe" in found:
        con.execute(f"INSERT INTO qoe SELECT msisdn, TRY_CAST(score AS DOUBLE) FROM {csv(found['qoe'])}")
        step("experience scores read", scalar("SELECT count(*) FROM qoe WHERE score IS NOT NULL"))
    if "typology" in found:
        con.execute(f"INSERT INTO typed SELECT contact_id, upper(trim(split_part(typologie, '-', 1))) FROM {csv(found['typology'])}")
        step("predicted contact codes read", scalar("SELECT count(*) FROM typed"))


def add_training_scores(found: dict[str, Path]) -> bool:
    """Training customers get the churn model's out-of-fold score: predicted by models that never saw their label."""
    oof = next((p for p in [*(d / "t1_oof.parquet" for d in PRED_DIRS), WORK / "staging" / "t1_oof.parquet"] if p.is_file()), None)
    if "churn" not in found or oof is None or not (RAW / "competition/t1_churn/train.csv").is_file():
        return False
    con.execute(f"INSERT INTO churn SELECT CAST(_id AS VARCHAR), oof FROM read_parquet({lit(oof.as_posix())}) WHERE _id NOT IN (SELECT msisdn FROM churn)")
    step("training customers with an out-of-fold score", scalar(f"SELECT count(*) FROM read_parquet({lit(oof.as_posix())})"))
    return True


# ---------------------------------------------------------------------------------------- customers
def build_customers(parts: dict, with_training: bool) -> dict:
    files = ["test", "train"] if with_training else ["test"]
    union = " UNION ".join(f"SELECT msisdn FROM {csv(f'competition/t1_churn/{name}.csv')}" for name in files)
    con.execute(f"CREATE TEMP TABLE population AS {union}")
    total = scalar("SELECT count(*) FROM population")
    union = " UNION ALL BY NAME ".join(
        f"""SELECT msisdn, month, life_time, offer_name, type_offre, ligne_pdt, prgname, churn_mobile, churn_max, localisation, site,
                   usage_voix, total_usage_data, revenu_total
            FROM {csv(f'lot_teams/bss/bss_{p}_2026.csv')} WHERE msisdn IN (SELECT msisdn FROM population) AND month <= {lit(MONTHS[-1])}"""
        for p in ("mobile", "maxbox"))
    con.execute(f"CREATE TEMP TABLE bss AS {union}")
    step("monthly BSS rows kept", scalar("SELECT count(*) FROM bss"))
    flag = "(COALESCE(TRY_CAST(churn_mobile AS DOUBLE), 0) > 0 OR COALESCE(TRY_CAST(churn_max AS DOUBLE), 0) > 0)"
    activity = ", ".join(f"round(COALESCE(sum(TRY_CAST(total_usage_data AS DOUBLE)) FILTER (WHERE month = {lit(m)}), 0) / 1048576.0, 2)" for m in MONTHS)
    churned = ", ".join(f"CASE WHEN bool_or({flag}) FILTER (WHERE month = {lit(m)}) THEN {i} END" for i, m in enumerate(MONTHS))
    con.execute(f"""CREATE TEMP TABLE profile AS
        SELECT msisdn,
               arg_max(life_time, month) AS life_time, arg_max(offer_name, month) AS offer, arg_max(type_offre, month) AS type_offre,
               arg_max(ligne_pdt, month) AS ligne, arg_max(prgname, month) AS prgname, arg_max(site, month) AS site,
               COALESCE(avg(TRY_CAST(usage_voix AS DOUBLE)), 0) AS voice, COALESCE(avg(TRY_CAST(total_usage_data AS DOUBLE)), 0) AS data,
               COALESCE(avg(TRY_CAST(revenu_total AS DOUBLE)), 0) AS revenue,
               [{activity}] AS activity, list_filter([{churned}], x -> x IS NOT NULL) AS churned
        FROM bss GROUP BY msisdn""")
    con.execute("""CREATE TEMP TABLE customer AS
        SELECT p.msisdn AS id,
               CASE WHEN lower(p.ligne) LIKE '%fwa%' OR lower(p.ligne) LIKE '%box%' THEN 'maxbox' ELSE 'mobile' END AS product,
               CASE WHEN upper(p.type_offre) LIKE 'PRE%' THEN 'prepaid' WHEN upper(p.type_offre) LIKE 'HYB%' THEN 'hybrid' ELSE 'postpaid' END AS offerType,
               COALESCE(p.offer, '-') AS offer,
               CASE WHEN lower(p.prgname) LIKE 'pro%' OR lower(p.prgname) LIKE 'pme%' THEN 'pro'
                    WHEN lower(p.prgname) LIKE 'convention%' OR lower(p.prgname) IN ('grand compte', 'entreprise', 'partenaires') THEN 'enterprise'
                    ELSE 'consumer' END AS segment,
               CASE WHEN p.data <= 0 THEN 'voice' WHEN p.voice <= 0 THEN 'data' ELSE 'mixed' END AS usage,
               CASE WHEN p.revenue <= 0 THEN 'medium'
                    ELSE ['low', 'medium', 'high'][ntile(3) OVER (PARTITION BY p.ligne, p.revenue > 0 ORDER BY p.revenue)] END AS value,
               greatest(1, COALESCE(TRY_CAST(p.life_time AS INTEGER), 1)) AS tenureMonths,
               s.id AS siteId, s.governorateId, s.delegationId,
               p.activity, p.churned AS churnedMonths
        FROM profile p JOIN site s ON s.id = upper(p.site)""")
    kept = scalar("SELECT count(*) FROM customer")
    step("customers with a located home site", kept)
    step("customers left out (no located home site)", total - kept)

    # The T1 file holds scores whose order matters, not probabilities: keep each customer's rank.
    records = rows("""
        WITH ranked AS (
            SELECT c.id, percent_rank() OVER (PARTITION BY h.score IS NULL ORDER BY h.score) AS rank, h.score IS NULL AS unscored
            FROM customer c LEFT JOIN churn h ON h.msisdn = c.id)
        SELECT c.*, CASE WHEN r.unscored THEN 0 ELSE round(r.rank, 4) END AS churnProbability,
               CASE WHEN q.score IS NOT NULL THEN round(least(100, greatest(0, q.score)), 1) END AS qoe
        FROM customer c JOIN ranked r ON r.id = c.id
        LEFT JOIN (SELECT msisdn, max(score) AS score FROM qoe GROUP BY 1) q ON q.msisdn = c.id""")
    for r in records:
        r["activity"] = [float(v) for v in r["activity"]]
        r["churnedMonths"] = [int(v) for v in r["churnedMonths"]]
        if r["id"] in parts and r["qoe"] is not None:
            r["components"] = parts[r["id"]]
    write("customers", records)
    step("customers with an experience score", sum(1 for r in records if r["qoe"] is not None))
    return {"population": total, "shown": kept}


# ----------------------------------------------------------------------------------------- contacts
def build_contacts(as_of: dt.datetime) -> None:
    recorded = " UNION ALL ".join(
        f"""SELECT contact_id, msisdn, creation_date, upper(trim(split_part(typologie, '-', 1))) AS code
            FROM {csv(f'lot_teams/reclamations/reclamations_{p}_2026.csv')} WHERE msisdn IN (SELECT id FROM customer)"""
        for p in ("mobile", "maxbox"))
    predicted = f"""SELECT contact_id, msisdn, creation_date, NULL AS code FROM {csv('competition/t2_typology/test.csv')}
                    WHERE msisdn IN (SELECT id FROM customer)"""
    out = rows(f"""
        WITH every AS (SELECT * FROM ({recorded}) UNION ALL SELECT * FROM ({predicted})),
             one AS (SELECT contact_id, any_value(msisdn) AS msisdn, min(TRY_CAST(creation_date AS TIMESTAMP)) AS at,
                            max(NULLIF(code, '')) AS code FROM every GROUP BY 1)
        SELECT o.contact_id AS id, o.msisdn AS customerId, c.siteId, c.governorateId, c.product, o.at,
               COALESCE(o.code, t.code) AS code, CASE WHEN o.code IS NULL THEN 0 ELSE 1 END AS confidence
        FROM one o JOIN customer c ON c.id = o.msisdn
        LEFT JOIN (SELECT contact_id, any_value(code) AS code FROM typed GROUP BY 1) t ON t.contact_id = o.contact_id
        WHERE o.at IS NOT NULL AND o.at >= TIMESTAMP {lit(as_of - dt.timedelta(days=365))} AND o.at < TIMESTAMP {lit(as_of)}
          AND left(COALESCE(o.code, t.code, ''), 3) IN ('RET', 'REC', 'RES')
        ORDER BY o.at""")
    for r in out:
        r["date"] = r.pop("at").isoformat() + "Z"
        r["family"] = {"RET": "technical", "REC": "commercial", "RES": "cancellation"}[r["code"][:3]]
    write("contacts", out)
    step("contacts with a typology", len(out))
    step("of which predicted by T2", sum(1 for r in out if r["confidence"] == 0))


def code_labels() -> dict[str, str]:
    path = RAW / "competition/t2_typology/typologies.csv"
    return {r["code"].strip().upper(): r["libelle"].strip() for r in rows(f"SELECT code, libelle FROM {csv(path)} WHERE code IS NOT NULL AND libelle IS NOT NULL")}


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    os.chmod(OUT, 0o700)
    con.execute("SET memory_limit=?", [os.environ.get("VORTEX_MEMORY", "900MB")])
    con.execute("SET threads=2")
    con.execute("SET preserve_insertion_order=false")
    con.execute(f"SET temp_directory={lit((OUT / 'tmp').as_posix())}")
    found = find_results()
    missing = [k for k in RESULT_FILES if k not in found]
    for kind, path in found.items():
        step(f"{kind} results: {path.name} in {path.parent}")
    if missing and not ALLOW_MISSING:
        names = "; ".join(f"{k}: {' or '.join(RESULT_FILES[k][:2])}" for k in missing)
        sys.exit(f"Missing result files ({names}).\nPut them in {PRED_DIRS[0]} and run again, or use --allow-missing for a test run.")
    build_sites()
    as_of = dt.datetime.fromisoformat(build_kpis()) + dt.timedelta(days=1)
    build_incidents(as_of)
    load_results(found)
    parts, formula = formula_parts()
    counts = build_customers(parts, add_training_scores(found))
    build_contacts(as_of)
    write("meta", {
        "asOf": as_of.isoformat() + "Z",
        "builtAt": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "population": counts["population"],
        "shown": counts["shown"],
        "results": {k: (found[k].name if k in found else None) for k in RESULT_FILES},
        "placeholders": missing,
        "codes": code_labels(),
        "formula": formula,
    })
    step("done")


if __name__ == "__main__":
    try:
        main()
    except SystemExit:
        raise
    except Exception as error:  # messages can quote data values, so only the kind of error is shown
        log = OUT / "etl-error.log"
        import traceback

        log.write_text(traceback.format_exc(), encoding="utf-8")
        os.chmod(log, 0o600)
        print(f"FAILED: {type(error).__name__} at line {error.__traceback__.tb_next.tb_lineno if error.__traceback__.tb_next else error.__traceback__.tb_lineno}. Details (may quote data) are in {log}")
        sys.exit(1)
