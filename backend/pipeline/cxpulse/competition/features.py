"""Customer features from the monthly BSS, and the shared contact and site sources.

Rebuilt for this app (see pipeline/README.md). Every feature uses only months up to its cutoff.
"""
from __future__ import annotations

from pathlib import Path

import pandas as pd

from cxpulse.db import lit, qi

CATEGORICAL = ("offer_name", "type_offre", "ligne_pdt", "prgname", "contract_status", "localisation", "site", "entity_name", "entity_type_name")
# Volumes and amounts summarised over time (amounts are masked, so only their movement matters).
MEASURES = ("usage_voix", "total_in", "outgoing_contacts", "incoming_contacts", "total_contacts", "outgoing_messages", "incoming_messages",
            "total_usage_data", "total_option", "total_sos", "total_bonus", "total_transfert", "total_forfait", "total_others", "rev_data",
            "revenu_op_data", "revenu_total", "total_recharge", "montant_achat_sos_data", "montant_remb_sos_data")


def detect_history(ctx, rel: str):
    columns = [r[0] for r in ctx.con.execute(f"DESCRIBE SELECT * FROM {rel}").fetchall()]
    lower = {c.lower(): c for c in columns}
    id_col, month_col = lower["msisdn"], lower["month"]
    cat = [lower[c] for c in CATEGORICAL if c in lower]
    num = [c for c in columns if c not in cat and c not in (id_col, month_col)]
    return id_col, month_col, num, cat


def history_features(ctx, rel: str, cutoff: str, prefix: str = "h_", extra_stats: bool = False) -> pd.DataFrame:
    """One row per customer seen in the nine months ending at `cutoff` ('YYYY-MM')."""
    id_col, month_col, num, cat = detect_history(ctx, rel)
    lower = {c.lower(): c for c in num + cat}
    number = lambda c: f"TRY_CAST(replace(CAST({qi(lower[c])} AS VARCHAR), ',', '.') AS DOUBLE)"
    measures = [c for c in MEASURES if c in lower]
    flags = [c for c in ("churn_mobile", "churn_max") if c in lower]
    churn = "GREATEST(" + ", ".join(f"COALESCE({number(c)}, 0)" for c in flags) + ")" if flags else "0"
    base = [f"CAST({qi(id_col)} AS VARCHAR) AS _id", f"month_idx(month_key({qi(month_col)}, 2026)) AS mi", f"{churn} AS churn"]
    base += [f"{number(c)} AS {c}" for c in measures]
    base += [f"{number(c)} AS {c}" for c in ("life_time", "flag_30", "flag_facturation") if c in lower]
    base += [f"lower(trim(CAST({qi(lower[c])} AS VARCHAR))) AS {c}" for c in ("offer_name", "type_offre", "prgname", "localisation", "contract_status") if c in lower]
    if "site" in lower:
        base.append(f"upper(trim(CAST({qi(lower['site'])} AS VARCHAR))) AS site")

    m = f"month_idx({lit(cutoff)})"
    have = lambda c: c in lower
    out = [
        "_id",
        f"count(*) AS {prefix}months",
        f"{m} - max(mi) AS {prefix}months_since_last",
        f"arg_max(churn, mi) AS {prefix}churn_last",
        f"sum(churn) AS {prefix}churn_n",
        f"sum(churn) FILTER (WHERE mi > {m} - 3) AS {prefix}churn_n3",
        f"{m} - max(mi) FILTER (WHERE churn > 0) AS {prefix}months_since_churn",
    ]
    if have("life_time"):
        out.append(f"arg_max(life_time, mi) AS {prefix}tenure")
    if have("flag_30"):
        out += [f"arg_max(flag_30, mi) AS {prefix}flag_30_last", f"avg(flag_30) FILTER (WHERE mi > {m} - 3) AS {prefix}flag_30_m3", f"avg(flag_30) AS {prefix}flag_30_all"]
    if have("flag_facturation"):
        out.append(f"arg_max(flag_facturation, mi) AS {prefix}billed_last")
    if have("contract_status"):
        out += [f"arg_max(contract_status, mi) AS {prefix}status_last", f"count(*) FILTER (WHERE contract_status = 's') AS {prefix}suspended_n",
                f"count(*) FILTER (WHERE contract_status <> 'a' AND mi > {m} - 3) AS {prefix}not_active_n3"]
    for c in ("offer_name", "type_offre", "prgname", "localisation"):
        if have(c):
            out.append(f"arg_max({c}, mi) AS {prefix}{c}")
    if have("offer_name"):
        out.append(f"count(DISTINCT offer_name) AS {prefix}offers")
    for c in measures:
        out += [f"arg_max({c}, mi) AS {prefix}{c}_last", f"avg({c}) FILTER (WHERE mi > {m} - 3) AS {prefix}{c}_m3"]
        if extra_stats:
            out += [f"avg({c}) FILTER (WHERE mi <= {m} - 3) AS {prefix}{c}_before",
                    f"arg_max({c}, mi) / NULLIF(avg({c}), 0) AS {prefix}{c}_ratio"]
    if have("site"):
        out.append("arg_max(site, mi) AS _site")

    frame = ctx.con.execute(f"""
      WITH h AS (SELECT {", ".join(base)} FROM {rel})
      SELECT {", ".join(out)} FROM h WHERE mi <= {m} AND mi > {m} - 9 GROUP BY _id""").df()
    for column in frame.columns:
        if column in ("_id", "_site"):
            continue
        if pd.api.types.is_numeric_dtype(frame[column]):
            frame[column] = frame[column].astype("float32")
        else:
            frame[column] = frame[column].astype("category")
    return frame


def customer_features(ctx, rel: str, cutoff: str) -> pd.DataFrame:
    """The churn model's features. The home site is not one of them: it would only memorise places."""
    frame = history_features(ctx, rel, cutoff, prefix="h_", extra_stats=True)
    return frame.drop(columns=[c for c in ("_site",) if c in frame.columns])


def site_qos_month(ctx, month: str) -> pd.DataFrame | None:
    path = Path(ctx.engine["paths"]["outputs"]) / "qos_site.parquet"
    if not path.exists():
        return None
    return ctx.con.execute(f"""
      SELECT norm_txt(site_code) AS _site, qos_score AS site_qos, n_incidents AS site_incidents, outage_min AS site_outage_min
      FROM read_parquet({lit(path.as_posix())}) WHERE grain = 'month' AND period = {lit(month)}""").df()


def contacts_rel(ctx) -> str | None:
    """The complaints files (mobile and Maxbox) as one relation: contact_id, msisdn, creation_date."""
    files = [ctx.raw / f"lot_teams/reclamations/reclamations_{p}_2026.csv" for p in ("mobile", "maxbox")]
    parts = [f"SELECT contact_id, msisdn, TRY_CAST(creation_date AS TIMESTAMP) AS creation_date FROM read_csv({lit(f.as_posix())}, header=true, all_varchar=true)"
             for f in files if f.exists()]
    return "(" + " UNION ALL ".join(parts) + ")" if parts else None
