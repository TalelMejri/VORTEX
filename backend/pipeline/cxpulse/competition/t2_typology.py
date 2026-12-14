"""T2 – typology code of a contact (RET632, REC541, ...). Metric: weighted F1 on the code.

Only information dated before `creation_date` is used:
  * the contact itself: product, plusieurs_lignes, site_mentionne, hour / weekday / day /
    month of creation, mois_crm and its lag to the creation month;
  * the customer's earlier contacts (lot_teams réclamations + T2 train/test, de-duplicated by
    contact_id): counts in the last 1 / 7 / 30 / 90 days and days since the previous one.
    Their typologies are NOT used: they are empty for test customers, a model leaning on
    them would not transfer;
  * BSS of the month before the contact (lot_teams BSS staged by the engine, else the T1
    history): same features as T1 (last value, 3-month means, trends, churn and status history);
  * QoS of the customer's home site in that month (engine M2 output, when available).
Validation: 5-fold CV grouped by customer (train and test customers are disjoint, so the
folds must never split a customer). Rare codes (< min_class_count) are merged into the most
frequent code of their family (RET / REC / RES): they weigh almost nothing in weighted F1.
"""
from __future__ import annotations

import json
import logging
from pathlib import Path

import numpy as np
import pandas as pd

from cxpulse.db import lit, qi
from .common import month_key_series, write_submission
from .features import contacts_rel, history_features, site_qos_month
from .models import available, blend_search, cv_fit_predict

log = logging.getLogger("competition")


def code_of(s: pd.Series) -> pd.Series:
    return s.astype("string").str.split("-").str[0].str.strip().str.upper()


def _bss_rel(ctx) -> str | None:
    st = Path(ctx.engine["paths"]["staging"])
    files = [str(st / f"{s}.parquet") for s in ("bss_mobile", "bss_maxbox") if (st / f"{s}.parquet").exists()]
    if files:
        return "read_parquet([" + ", ".join(lit(f) for f in files) + "], union_by_name=true)"
    return ctx.table("t1", "history") if ctx.cfg["tasks"]["t1"].get("history") else None


TS = ("COALESCE(TRY_CAST(NULLIF(trim(CAST({c} AS VARCHAR)), '') AS TIMESTAMP), try_strptime(trim(CAST({c} AS VARCHAR)), '%d/%m/%Y %H:%M:%S'), "
      "try_strptime(trim(CAST({c} AS VARCHAR)), '%d/%m/%Y %H:%M'), try_strptime(trim(CAST({c} AS VARCHAR)), '%Y%m%d%H%M%S'), "
      "CAST(TRY_CAST(NULLIF(trim(CAST({c} AS VARCHAR)), '') AS DATE) AS TIMESTAMP), CAST(try_strptime(trim(CAST({c} AS VARCHAR)), '%d/%m/%Y') AS TIMESTAMP))")


def contact_frame(ctx, key: str) -> pd.DataFrame:
    rel = ctx.table("t2", key)
    cols = {r[0] for r in ctx.con.execute(f"DESCRIBE SELECT * FROM {rel}").fetchall()}
    extra = [c for c in ("product", "plusieurs_lignes", "site_mentionne", "mois_crm", "typologie") if c in cols]
    f = ctx.con.execute(f"SELECT CAST(contact_id AS VARCHAR) AS contact_id, CAST(msisdn AS VARCHAR) AS _id, "
                        f"{TS.format(c='creation_date')} AS _ts{''.join(', ' + c for c in extra)} FROM {rel}").df()
    bad = f["_ts"].isna().mean()
    if bad > 0.01:
        log.warning("T2 %s: creation_date not parsed for %.1f %% of contacts", key, 100 * bad)
    d = pd.to_datetime(f["_ts"])
    out = f[["contact_id", "_id", "_ts"]].copy()
    out["hour"] = d.dt.hour; out["dow"] = d.dt.dayofweek; out["dom"] = d.dt.day; out["month"] = d.dt.month
    for c in ("product", "plusieurs_lignes"):
        if c in f.columns:
            out[c] = f[c].astype("string").str.strip().str.lower()
    if "site_mentionne" in f.columns:
        s_ = f["site_mentionne"].astype("string").str.strip()
        out["site_mentionne_given"] = (s_.notna() & (s_ != "")).astype(int)
        out["_site_m"] = s_.str.upper().where(s_ != "")
    if "mois_crm" in f.columns:
        m = month_key_series(f["mois_crm"])
        m = pd.to_datetime(m.astype("string") + "-01", errors="coerce")
        out["crm_month_lag"] = (d.dt.year - m.dt.year) * 12 + d.dt.month - m.dt.month
    if "typologie" in f.columns:
        out["typologie"] = f["typologie"]
    return out


def _temp_table(ctx, name: str, df: pd.DataFrame) -> None:
    p = ctx.staging / f"_tmp_{name}.parquet"
    df.to_parquet(p, index=False)
    ctx.con.execute(f"CREATE OR REPLACE TEMP TABLE {name} AS SELECT * FROM read_parquet('{p}')")


def prior_contacts(ctx, keys: pd.DataFrame, t2_all: pd.DataFrame) -> pd.DataFrame:
    """The customer's contacts strictly before each contact's creation time: counts, gaps,
    and what the previous contact looked like (site mentioned, several lines, hour)."""
    t = t2_all[["contact_id", "_id", "_ts"]].rename(columns={"_id": "msisdn", "_ts": "creation_date"})
    t["site_given"] = t2_all.get("site_mentionne_given", pd.Series(np.nan, index=t2_all.index)).astype(float)
    t["multi"] = (t2_all["plusieurs_lignes"].astype("string").str.startswith(("o", "1", "y", "t")).astype(float)
                  if "plusieurs_lignes" in t2_all.columns else np.nan)
    _temp_table(ctx, "t2_contacts", t)
    rel = contacts_rel(ctx)
    lot = (f"SELECT contact_id, msisdn, creation_date, NULL::DOUBLE site_given, NULL::DOUBLE multi FROM {rel} UNION ALL "
           if rel is not None else "")
    ctx.con.execute(f"""CREATE OR REPLACE TEMP TABLE t2_all_contacts AS
        SELECT contact_id, any_value(msisdn) msisdn, any_value(creation_date) creation_date,
               max(site_given) site_given, max(multi) multi
        FROM ({lot}SELECT contact_id, msisdn, CAST(creation_date AS TIMESTAMP), site_given, multi FROM t2_contacts)
        WHERE creation_date IS NOT NULL GROUP BY 1""")
    _temp_table(ctx, "t2_keys", keys[["contact_id", "_id", "_ts"]].rename(columns={"_id": "msisdn", "_ts": "ts"}))
    return ctx.con.execute("""
      SELECT k.contact_id,
             count(a.contact_id) AS p_n_total,
             count(a.contact_id) FILTER (WHERE a.creation_date >= k.ts - INTERVAL 1 DAY) AS p_n_1d,
             count(a.contact_id) FILTER (WHERE a.creation_date >= k.ts - INTERVAL 7 DAY) AS p_n_7d,
             count(a.contact_id) FILTER (WHERE a.creation_date >= k.ts - INTERVAL 30 DAY) AS p_n_30d,
             count(a.contact_id) FILTER (WHERE a.creation_date >= k.ts - INTERVAL 90 DAY) AS p_n_90d,
             date_diff('minute', max(a.creation_date), CAST(k.ts AS TIMESTAMP)) / 1440.0 AS p_days_since_prev,
             date_diff('minute', list_sort(list(a.creation_date), 'DESC')[2], CAST(k.ts AS TIMESTAMP)) / 1440.0 AS p_days_since_prev2,
             date_diff('minute', min(a.creation_date), CAST(k.ts AS TIMESTAMP)) / 1440.0 AS p_days_since_first,
             date_diff('minute', min(a.creation_date), max(a.creation_date)) / 1440.0 / NULLIF(count(a.contact_id) - 1, 0) AS p_mean_gap_days,
             arg_max(a.site_given, a.creation_date) AS p_prev_site_given,
             arg_max(a.multi, a.creation_date) AS p_prev_multi,
             hour(max(a.creation_date)) AS p_prev_hour,
             avg(a.site_given) AS p_share_site_given
      FROM t2_keys k LEFT JOIN t2_all_contacts a
        ON a.msisdn = k.msisdn AND a.creation_date < k.ts AND a.contact_id <> k.contact_id
      GROUP BY k.contact_id, k.ts""").df()


def site_days(ctx, keys: pd.DataFrame) -> pd.DataFrame | None:
    """Incidents and QoS of the customer's home site on the days BEFORE the contact day
    (engine M2 daily grain): incidents and outage minutes over 1 / 7 / 30 days, mean QoS over 7 days."""
    p = Path(ctx.engine["paths"]["outputs"]) / "qos_site.parquet"
    if not p.exists() or "_home_site" not in keys.columns:
        return None
    have = {r[0] for r in ctx.con.execute(f"DESCRIBE SELECT * FROM read_parquet('{p}')").fetchall()}
    if not {"n_incidents", "outage_min", "qos_score"} <= have:
        return None
    k = keys[["contact_id", "_home_site", "_ts"]].dropna().rename(columns={"_home_site": "site", "_ts": "ts"})
    if k.empty:
        return None
    _temp_table(ctx, "t2_site_keys", k)
    return ctx.con.execute(f"""
      WITH d AS (SELECT norm_txt(site_code) AS site, TRY_CAST(period AS DATE) AS day, n_incidents, outage_min, qos_score
                 FROM read_parquet('{p}') WHERE grain = 'day')
      SELECT k.contact_id,
             sum(d.n_incidents) FILTER (WHERE d.day >= CAST(k.ts AS DATE) - 1) AS si_inc_1d,
             sum(d.n_incidents) FILTER (WHERE d.day >= CAST(k.ts AS DATE) - 7) AS si_inc_7d,
             sum(d.n_incidents) AS si_inc_30d,
             sum(d.outage_min) FILTER (WHERE d.day >= CAST(k.ts AS DATE) - 7) AS si_outage_7d,
             sum(d.outage_min) AS si_outage_30d,
             avg(d.qos_score) FILTER (WHERE d.day >= CAST(k.ts AS DATE) - 7) AS si_qos_7d,
             min(d.qos_score) FILTER (WHERE d.day >= CAST(k.ts AS DATE) - 7) AS si_qos_min_7d,
             count(d.day) AS si_days_measured_30d
      FROM t2_site_keys k JOIN d ON d.site = k.site
       AND d.day < CAST(k.ts AS DATE) AND d.day >= CAST(k.ts AS DATE) - 30
      GROUP BY k.contact_id""").df()


def bss_features(ctx, keys: pd.DataFrame) -> pd.DataFrame | None:
    """BSS (and site QoS) of the month before each contact, capped at the last BSS month."""
    rel = _bss_rel(ctx)
    if rel is None:
        return None
    last = ctx.cfg["tasks"]["t2"].get("bss_last_month", "2026-10")
    ts = pd.to_datetime(keys["_ts"])
    prev = (ts.dt.to_period("M") - 1).astype(str)
    keys = keys.assign(_cut=np.where(prev > last, last, prev))
    ids = keys["_id"].drop_duplicates()
    _temp_table(ctx, "t2_ids", pd.DataFrame({"msisdn": ids.astype(str).values}))
    sub = f"(SELECT * FROM {rel} WHERE CAST(msisdn AS VARCHAR) IN (SELECT msisdn FROM t2_ids))"
    frames = []
    for c in sorted(keys["_cut"].dropna().unique()):
        if c in ("NaT", "nan"):
            continue
        h = history_features(ctx, sub, c, prefix="b_", extra_stats=True)
        if "_site" in h.columns:
            s = site_qos_month(ctx, c)
            if s is not None:
                h = h.merge(s, on="_site", how="left")
            h = h.rename(columns={"_site": "_home_site"})
        h["_cut"] = c
        frames.append(h)
    if not frames:
        return None
    H = pd.concat(frames, ignore_index=True)
    return keys[["contact_id", "_id", "_cut"]].merge(H, on=["_id", "_cut"], how="left").drop(columns=["_id", "_cut"])


def build(ctx, X: pd.DataFrame, t2_all: pd.DataFrame) -> pd.DataFrame:
    X = X.merge(prior_contacts(ctx, X, t2_all), on="contact_id", how="left")
    b = bss_features(ctx, X)
    if b is not None:
        X = X.merge(b, on="contact_id", how="left")
        sd = site_days(ctx, X)
        if sd is not None:
            X = X.merge(sd, on="contact_id", how="left")
    if ctx.cfg["tasks"]["t2"].get("smartcare_features", True):
        sc = smartcare_before(ctx, X)
        if sc is not None:
            X = X.merge(sc, on="contact_id", how="left")
    return X


def smartcare_before(ctx, keys: pd.DataFrame) -> pd.DataFrame | None:
    """The customer's own SmartCare sessions in the 24 h and 7 days BEFORE the contact (hour buckets
    strictly earlier than the contact hour): data session failures, throughput, latency, loss,
    video failures/stalls, traffic; voice setup failures and drops. Empty where SmartCare has no data."""
    st = Path(ctx.engine["paths"]["staging"])
    up = [str(st / s / "*.parquet") for s in ("up_mobile", "up_maxbox") if list((st / s).glob("*.parquet"))]
    voix = st / "smartcare_voix.parquet"
    if not up and not voix.exists():
        log.info("T2: no staged SmartCare data, session features skipped")
        return None
    _temp_table(ctx, "t2_sc_ids", pd.DataFrame({"msisdn": keys["_id"].astype(str).drop_duplicates().values}))
    parts = []
    if up:
        lst = "[" + ", ".join(lit(u) for u in up) + "]"
        web = "COALESCE(page_browsing_status, page_response_status)"
        parts.append(f"""
          SELECT CAST(msisdn AS VARCHAR) msisdn, date_trunc('hour', start_time) h, count(*) n_sess,
                 count({web}) n_web, count(*) FILTER (WHERE to_bool({web}) = 0) web_fail,
                 sum(dl_thr_kbps) FILTER (WHERE dl_thr_kbps > 0) thr_sum, count(*) FILTER (WHERE dl_thr_kbps > 0) thr_n,
                 sum(dl_rtt_us / 1000.0) FILTER (WHERE dl_rtt_us > 0) rtt_sum, count(*) FILTER (WHERE dl_rtt_us > 0) rtt_n,
                 sum(dl_packet_loss_pct) loss_sum, count(dl_packet_loss_pct) loss_n,
                 count(streaming_success) n_stream, count(*) FILTER (WHERE to_bool(streaming_success) = 0) stream_fail,
                 sum(COALESCE(stall_count, 0)) stalls, sum(COALESCE(dl_traffic_kb, 0) + COALESCE(ul_traffic_kb, 0)) / 1024.0 traffic_mb,
                 0 n_call, 0 call_fail, 0 call_drop
          FROM read_parquet({lst}, union_by_name=true)
          WHERE CAST(msisdn AS VARCHAR) IN (SELECT msisdn FROM t2_sc_ids) AND start_time IS NOT NULL GROUP BY 1, 2""")
    if voix.exists():
        parts.append(f"""
          SELECT CAST(msisdn AS VARCHAR) msisdn, date_trunc('hour', start_time) h, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
                 count(*) n_call, count(*) FILTER (WHERE lower(connection_status) = 'failure') call_fail,
                 count(*) FILTER (WHERE COALESCE(wireless_drop_time_ms, 0) > 0 OR wireless_drop_cause IS NOT NULL) call_drop
          FROM read_parquet('{voix}')
          WHERE CAST(msisdn AS VARCHAR) IN (SELECT msisdn FROM t2_sc_ids) AND start_time IS NOT NULL GROUP BY 1, 2""")
    ctx.con.execute("CREATE OR REPLACE TEMP TABLE t2_sc_hour AS " + " UNION ALL ".join(parts))
    cols = ["n_sess", "n_web", "web_fail", "thr_sum", "thr_n", "rtt_sum", "rtt_n", "loss_sum", "loss_n",
            "n_stream", "stream_fail", "stalls", "traffic_mb", "n_call", "call_fail", "call_drop"]
    _temp_table(ctx, "t2_sc_keys", keys[["contact_id", "_id", "_ts"]].rename(columns={"_id": "msisdn", "_ts": "ts"}))
    sel = []
    for w, iv in (("24h", "INTERVAL 24 HOUR"), ("7d", "INTERVAL 7 DAY")):
        f = f"FILTER (WHERE s.h >= date_trunc('hour', k.ts) - {iv})"
        sm = {c: f"sum(s.{c}) {f}" for c in cols}
        sel += [f"{sm['n_sess']} AS sc_{w}_sessions", f"{sm['n_call']} AS sc_{w}_calls",
                f"{sm['web_fail']} / NULLIF({sm['n_web']}, 0) AS sc_{w}_web_fail_rate",
                f"{sm['thr_sum']} / NULLIF({sm['thr_n']}, 0) AS sc_{w}_thr_kbps",
                f"{sm['rtt_sum']} / NULLIF({sm['rtt_n']}, 0) AS sc_{w}_rtt_ms",
                f"{sm['loss_sum']} / NULLIF({sm['loss_n']}, 0) AS sc_{w}_loss_pct",
                f"{sm['stream_fail']} / NULLIF({sm['n_stream']}, 0) AS sc_{w}_stream_fail_rate",
                f"{sm['stalls']} / NULLIF({sm['n_stream']}, 0) AS sc_{w}_stalls_per_stream",
                f"{sm['traffic_mb']} AS sc_{w}_traffic_mb",
                f"{sm['call_fail']} / NULLIF({sm['n_call']}, 0) AS sc_{w}_call_fail_rate",
                f"{sm['call_drop']} / NULLIF({sm['n_call']}, 0) AS sc_{w}_call_drop_rate"]
    df = ctx.con.execute(f"""
      SELECT k.contact_id, {', '.join(sel)},
             date_diff('minute', max(s.h), CAST(k.ts AS TIMESTAMP)) / 60.0 AS sc_hours_since_last_session
      FROM t2_sc_keys k JOIN t2_sc_hour s ON s.msisdn = k.msisdn
       AND s.h < date_trunc('hour', k.ts) AND s.h >= date_trunc('hour', k.ts) - INTERVAL 7 DAY
      GROUP BY k.contact_id, k.ts""").df()
    log.info("T2 SmartCare: %d of %d contacts have sessions in the 7 days before", len(df), len(keys))
    return df


def typology_priors(ctx, keys: pd.DataFrame, lab: pd.DataFrame, codes: list[str], tc: dict) -> pd.DataFrame:
    """What OTHER customers complained about just before this contact, from train labels only:
    * same home site, last 30 and 90 days; same mentioned site, last 90 days (local incidents);
    * whole network, last 7 days before the contact day (campaigns, national outages).
    Shares are smoothed towards the overall share (prior weight `prior_alpha`). Only contacts
    strictly earlier than this one and of another customer are counted, so the customer's own
    labels never leak and a test contact sees exactly the same kind of information."""
    a = float(tc.get("prior_alpha", 5))
    glob = lab["code"].value_counts(normalize=True)
    L = lab.rename(columns={"_id": "msisdn", "_ts": "ts"})[["contact_id", "msisdn", "ts", "code", "_home_site", "_site_m"]]
    K = keys.rename(columns={"_id": "msisdn", "_ts": "ts"})[["contact_id", "msisdn", "ts", "_home_site", "_site_m"]]
    _temp_table(ctx, "t2_lab", L); _temp_table(ctx, "t2_pk", K)
    piv = ", ".join(f"count(*) FILTER (WHERE l.code = {lit(c)}) AS {qi(c)}" for c in codes)
    out = pd.DataFrame({"contact_id": keys["contact_id"].values})
    specs = [("home30", "_home_site", "INTERVAL 30 DAY"), ("home90", "_home_site", "INTERVAL 90 DAY"), ("msite90", "_site_m", "INTERVAL 90 DAY"),
             ("homeall", "_home_site", "INTERVAL 365 DAY"), ("msiteall", "_site_m", "INTERVAL 365 DAY")]
    for name, key, win in specs:
        df = ctx.con.execute(f"""
          SELECT k.contact_id, count(*) AS n, {piv}
          FROM t2_pk k JOIN t2_lab l ON l.{key} = k.{key} AND l.ts < k.ts AND l.ts >= k.ts - {win} AND l.msisdn <> k.msisdn
          WHERE k.{key} IS NOT NULL GROUP BY 1""").df()
        out = out.merge(_shares(df, codes, glob, a, f"tp_{name}_"), on="contact_id", how="left")
    # national mix of the 7 days before the contact day
    daily = ctx.con.execute(f"SELECT CAST(l.ts AS DATE) AS d, count(*) AS n, {piv} FROM t2_lab l GROUP BY 1").df()
    if len(daily):
        days = pd.date_range(daily["d"].min(), pd.to_datetime(keys["_ts"]).max().normalize() + pd.Timedelta(days=1))
        daily = daily.assign(d=pd.to_datetime(daily["d"])).set_index("d").reindex(days, fill_value=0)
        roll = daily.rolling(7, min_periods=1).sum().shift(1).fillna(0)   # days d-7 .. d-1
        roll.index.name = "d"
        nat = _shares(roll.reset_index().rename(columns={"d": "_d"}), codes, glob, a, "tp_nat7_", key="_d")
        kd = pd.DataFrame({"contact_id": keys["contact_id"].values, "_d": pd.to_datetime(keys["_ts"]).dt.normalize().values})
        out = out.merge(kd.merge(nat, on="_d", how="left").drop(columns="_d"), on="contact_id", how="left")
    log.info("T2 typology priors: %d columns", out.shape[1] - 1)
    return out


def _shares(df: pd.DataFrame, codes, glob, a, prefix, key="contact_id") -> pd.DataFrame:
    res = pd.DataFrame({key: df[key].values, f"{prefix}n": df["n"].values})
    for c in codes:
        res[f"{prefix}{c}"] = (df[c].values + a * glob.get(c, 0)) / (df["n"].values + a)
    return res


def run(ctx) -> dict:
    from sklearn.metrics import f1_score
    tc = ctx.cfg["tasks"]["t2"]
    train, test, sample = contact_frame(ctx, "train"), contact_frame(ctx, "test"), ctx.df("t2", "sample")
    train = train.drop_duplicates("contact_id").reset_index(drop=True)
    t2_all = pd.concat([train, test], ignore_index=True)
    train = train[train["typologie"].notna()].reset_index(drop=True)
    code = code_of(train["typologie"])
    counts = code.value_counts()
    keep = counts[counts >= int(tc.get("min_class_count", 20))].index
    fam_major = {f: c for c, f in ((c, c[:3]) for c in counts.index[::-1]) if c in keep}   # most frequent kept code per family
    target = code.where(code.isin(keep), code.str[:3].map(fam_major).fillna(counts.index[0]))
    classes = sorted(target.unique())
    cmap = {c: i for i, c in enumerate(classes)}
    y = target.map(cmap).to_numpy()
    log.info("T2: train=%d contacts, %d codes (%d kept as classes), test=%d", len(y), len(counts), len(classes), len(test))
    Xtr, Xte = build(ctx, train.drop(columns='typologie'), t2_all), build(ctx, test, t2_all)
    if tc.get("typology_priors", True):
        top = [c for c in target.value_counts().index if c in cmap][: int(tc.get("prior_codes", 15))]
        lab = Xtr[["contact_id", "_id", "_ts"]].assign(code=target.values,
                                                      _home_site=Xtr.get("_home_site"), _site_m=Xtr.get("_site_m"))
        keys = pd.concat([Xtr, Xte], ignore_index=True)
        for c in ("_home_site", "_site_m"):
            if c not in keys.columns:
                keys[c] = None; lab[c] = None
        pri = typology_priors(ctx, keys, lab, top, tc)
        Xtr, Xte = Xtr.merge(pri, on="contact_id", how="left"), Xte.merge(pri, on="contact_id", how="left")
    feats = [c for c in Xtr.columns if c not in ("contact_id", "_id", "_ts", "_home_site", "_site_m")]
    if tc.get("impute", "none") == "median":   # optional; trees already learn where missing values belong
        num = [c for c in feats if pd.api.types.is_numeric_dtype(Xtr[c])]
        med = Xtr[num].median()
        Xtr[num], Xte[num] = Xtr[num].fillna(med), Xte[num].fillna(med)
        log.info("T2: %d numeric columns filled with the train median", len(num))
    true = code.to_numpy()
    cls = np.array(classes)
    wf1 = lambda p, idx=slice(None): float(f1_score(true[idx], cls[p[idx].argmax(1)], average="weighted"))
    groups = Xtr["_id"].to_numpy()
    n_folds = int(tc.get("n_folds", ctx.cfg["n_folds"]))
    rep = {"task": "t2", "impute": tc.get("impute", "none"), "n_train": int(len(y)), "n_codes": int(len(counts)), "n_classes": len(classes), "n_features": len(feats),
           "majority_weighted_f1": round(float(f1_score(true, np.full(len(true), counts.index[0]), average="weighted")), 4),
           "models": {}}
    if tc.get("per_product", False) and "product" in Xtr.columns:
        # one model per product (Maxbox and mobile have different code sets), same features
        oof_lab = np.empty(len(Xtr), dtype=object); te_lab = np.empty(len(Xte), dtype=object)
        ptr = Xtr["product"].astype("string").fillna("NA").to_numpy(); pte = Xte["product"].astype("string").fillna("NA").to_numpy()
        rep["blocks"] = {}
        for p_ in pd.unique(ptr):
            mtr, mte = ptr == p_, pte == p_
            if mtr.sum() < 200:
                continue
            o, t, info = model_block(ctx, Xtr.loc[mtr, feats].reset_index(drop=True), true[mtr],
                                     Xte.loc[mte, feats].reset_index(drop=True), groups[mtr], tc, str(p_))
            oof_lab[mtr], te_lab[mte] = o, t
            rep["blocks"][str(p_)] = info
        # products too small or unseen in train: most frequent code
        oof_lab[pd.isna(oof_lab)] = counts.index[0]; te_lab[pd.isna(te_lab)] = counts.index[0]
        score_ = float(f1_score(true, oof_lab.astype(str), average="weighted"))
        rep["final"] = {"cv_weighted_f1": round(score_, 4), "file": "submissions/t2_final.csv", "mode": "per_product"}
        log.info("T2 final: CV weighted F1 = %.4f (per product; always %s = %.4f)", score_, counts.index[0], rep["majority_weighted_f1"])
        write_submission(ctx, "t2", sample, Xte["contact_id"], {"typologie": te_lab.astype(str)}, "final")
        (ctx.subs / "t2_report.json").write_text(json.dumps(rep, indent=2, ensure_ascii=False))
        return {k: v for k, v in rep.items() if k != "models"}
    oofs, preds = {}, {}
    for algo in [m for m in tc.get("models", ["lgbm", "xgb", "cat"]) if available(m)]:
        oof, pred = 0, 0
        n_seeds = int(tc.get("n_seeds", 1)) if algo == "lgbm" else 1
        for k in range(n_seeds):   # seed bagging: average of probabilities (folds stay grouped by customer, same split)
            o, p_, imp = cv_fit_predict(Xtr[feats], y, Xte[feats], "multiclass", n_folds, ctx.cfg["seed"],
                                        n_classes=len(classes), groups=groups, algo=algo,
                                        overrides={"random_state": ctx.cfg["seed"] + 101 * k, "colsample_bytree": 0.5 - 0.1 * (k % 2)} if k else None)
            oof, pred = oof + o / n_seeds, pred + p_ / n_seeds
            if n_seeds > 1:
                log.info("T2 %s seed %d/%d: CV weighted F1 = %.4f", algo, k + 1, n_seeds, wf1(o))
        oofs[algo], preds[algo] = oof, pred
        np.save(ctx.staging / f"t2_oof_{algo}.npy", oof); np.save(ctx.staging / f"t2_pred_{algo}.npy", pred)
        rep["models"][algo] = {"cv_weighted_f1": round(wf1(oof), 4), "cv_accuracy": round(float((cls[oof.argmax(1)] == true).mean()), 4),
                               "top_features": imp.head(20).round(1).to_dict()}
        log.info("T2 %s: CV weighted F1 = %.4f", algo, rep["models"][algo]["cv_weighted_f1"])
        write_submission(ctx, "t2", sample, Xte["contact_id"], {"typologie": cls[pred.argmax(1)]}, algo)
    # blend: convex weights of the models chosen on out-of-fold weighted F1
    w, score, top = blend_search(oofs, wf1)
    oof_bl = sum(wi * oofs[m] for m, wi in w.items())
    pred_bl = sum(wi * preds[m] for m, wi in w.items())
    rep["blend"] = {"weights": w, "cv_weighted_f1": score, "top10": top}
    log.info("T2 blend %s: CV weighted F1 = %.4f", w, score)
    # class factors: multiply each class probability to favour weighted F1. Checked honestly:
    # tuned on half of the customers' OOF, scored on the other half; kept only if it helps there.
    if tc.get("tune_class_factors", True):
        rng = np.random.default_rng(ctx.cfg["seed"])
        ug = np.unique(groups); half = np.isin(groups, rng.choice(ug, len(ug) // 2, replace=False))
        f_half = tune_factors(oof_bl[half], true[half], cls)
        before, after = wf1(oof_bl, ~half), wf1(oof_bl * f_half, ~half)
        rep["class_factors_check"] = {"heldout_before": round(before, 4), "heldout_after": round(after, 4)}
        log.info("T2 class factors on held-out half: %.4f -> %.4f", before, after)
        if after > before + 0.002:
            f = tune_factors(oof_bl, true, cls)
            oof_bl, pred_bl = oof_bl * f, pred_bl * f
            rep["class_factors_used"] = True
    rep["final"] = {"cv_weighted_f1": round(wf1(oof_bl), 4), "file": "submissions/t2_final.csv"}
    log.info("T2 final: CV weighted F1 = %.4f (always %s = %.4f)", rep["final"]["cv_weighted_f1"], counts.index[0], rep["majority_weighted_f1"])
    write_submission(ctx, "t2", sample, Xte["contact_id"], {"typologie": cls[pred_bl.argmax(1)]}, "final")
    (ctx.subs / "t2_report.json").write_text(json.dumps(rep, indent=2, ensure_ascii=False))
    return {k: v for k, v in rep.items() if k != "models"} | {"models": {k: v["cv_weighted_f1"] for k, v in rep["models"].items()}}


EXPORT_BLOCKS: dict = {}   # filled by model_block when models.RECORD is a list (export for an API)


def model_block(ctx, X, codes, Xt, groups, tc, name):
    """One self-contained model on a subset (e.g. one product): own classes, LightGBM seeds, per-code factors
    checked on a held-out half. Returns out-of-fold codes, test codes and a small report."""
    from sklearn.metrics import f1_score
    codes = pd.Series(codes).reset_index(drop=True)
    counts = codes.value_counts()
    keep = counts[counts >= int(tc.get("min_class_count", 20))].index
    if len(keep) == 0:
        keep = counts.index[:1]
    fam_major = {f: c for c, f in ((c, c[:3]) for c in counts.index[::-1]) if c in keep}
    target = codes.where(codes.isin(keep), codes.str[:3].map(fam_major).fillna(counts.index[0]))
    cls = np.array(sorted(target.unique()))
    if len(cls) == 1:
        return np.full(len(X), cls[0]), np.full(len(Xt), cls[0]), {"n": int(len(X)), "classes": 1}
    y = target.map({c: i for i, c in enumerate(cls)}).to_numpy()
    true = codes.to_numpy()
    wf1 = lambda p, idx=slice(None): float(f1_score(true[idx], cls[p[idx].argmax(1)], average="weighted"))
    n_folds = int(tc.get("n_folds", ctx.cfg["n_folds"]))
    small = len(X) < 10000
    oof, pred = 0, 0
    from . import models as _M
    start = len(_M.RECORD) if _M.RECORD is not None else 0
    n_seeds = int(tc.get("n_seeds", 1))
    for k in range(n_seeds):
        ov = {"min_child_samples": 10} if small else {}
        if k:
            ov.update(random_state=ctx.cfg["seed"] + 101 * k, colsample_bytree=0.4)
        o, p_, imp = cv_fit_predict(X, y, Xt, "multiclass", n_folds, ctx.cfg["seed"], n_classes=len(cls),
                                    groups=groups, algo="lgbm", overrides=ov or None)
        oof, pred = oof + o / n_seeds, pred + p_ / n_seeds
    info = {"n": int(len(X)), "classes": int(len(cls)), "cv_weighted_f1_raw": round(wf1(oof), 4)}
    rng = np.random.default_rng(ctx.cfg["seed"])
    ug = np.unique(groups); half = np.isin(groups, rng.choice(ug, len(ug) // 2, replace=False))
    f_half = tune_factors(oof[half], true[half], cls)
    before, after = wf1(oof, ~half), wf1(oof * f_half, ~half)
    info["factors_heldout"] = [round(before, 4), round(after, 4)]
    f = np.ones(len(cls))
    if after > before + 0.002:
        f = tune_factors(oof, true, cls)
        oof, pred = oof * f, pred * f
    if _M.RECORD is not None:
        EXPORT_BLOCKS[name] = {"members": _M.RECORD[start:], "classes": cls, "factors": np.asarray(f, dtype=float)}
    info["cv_weighted_f1"] = round(wf1(oof), 4)
    log.info("T2 block %s: %s", name, info)
    return cls[oof.argmax(1)], cls[pred.argmax(1)], info


def tune_factors(P: np.ndarray, true: np.ndarray, cls: np.ndarray, rounds: int = 3) -> np.ndarray:
    """Coordinate ascent on one multiplicative factor per class (grid 0.5 … 2) for weighted F1."""
    from sklearn.metrics import f1_score
    f = np.ones(P.shape[1])
    score = lambda ff: f1_score(true, cls[(P * ff).argmax(1)], average="weighted")
    best = score(f)
    order = np.argsort(-np.bincount(np.searchsorted(cls, true[np.isin(true, cls)]), minlength=len(cls)))
    for _ in range(rounds):
        for j in order[:40]:          # the 40 most frequent classes carry the weighted F1
            for g in (0.4, 0.6, 0.75, 0.9, 1.1, 1.3, 1.6, 2.2, 3.0):
                ff = f.copy(); ff[j] *= g
                s = score(ff)
                if s > best + 1e-5:
                    best, f = s, ff
    return f
