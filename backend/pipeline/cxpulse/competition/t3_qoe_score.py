"""T3 – explainable QoE score (0 very bad … 100 very good). No machine learning.

Every component is a 0–100 note already defined by the CX engine (config.yaml), then
combined with hand-set weights from competition.yaml › tasks.t3:

  C_voix, C_navigation, C_streaming, C_messagerie
        SmartCare usage notes (engine M3): per dimension, note = 100 × (good + 0.5 × degraded) / events,
        combined with the dimension weights of config.yaml › qoe.dimensions (setup success, drops,
        setup delay; session success, latency, relative throughput, packet loss; stalls, start
        wait, start success, low definition; IM delay).
  C_site
        network quality of the customer's home site in November (engine M2): radio KPI score
        blended with the incident availability note.
  C_contacts
        voice of the customer: contacts with Orange since `contacts_since` (0 → 100, 1 → 60,
        2 → 25, 3+ → 0). A customer who calls is a customer whose experience broke.

  base  = Σ w_k · C_k / Σ w_k            (only over the components the customer has)
  worst = min_k C_k                       (one broken usage is enough to leave)
  score = (1 − λ) · base + λ · worst      then 100 · (score/100)^γ, clipped to [0, 100]

A customer with no component at all gets the median score of their product (neutral).
"""
from __future__ import annotations

import json
import logging
from pathlib import Path

import numpy as np
import pandas as pd

from cxpulse.db import lit, qi
from .common import corr_scores, write_submission
from .features import contacts_rel

log = logging.getLogger("competition")
USAGES = ("voix", "navigation", "streaming", "messagerie")


def _out(ctx, name):
    p = Path(ctx.engine["paths"]["outputs"]) / f"{name}.parquet"
    return p if p.exists() else None


def components(ctx, ids: pd.DataFrame, tc: dict) -> pd.DataFrame:
    """ids: _id, product (mobile / maxbox). Returns one row per id with C_* columns (NaN = not measured)."""
    X = ids.copy()
    pr = X["product"].astype("string").str.lower()
    X["product"] = np.where(pr.str.contains("max|fwa|box", regex=True).fillna(False), "maxbox", "mobile")
    q = _out(ctx, "qoe_client")
    if q is not None:
        have = {r[0] for r in ctx.con.execute(f"DESCRIBE SELECT * FROM read_parquet('{q}')").fetchall()}
        cols = [f"avg(score_{u}) AS C_{u}" for u in USAGES if f"score_{u}" in have]
        qd = ctx.con.execute(f"SELECT CAST(msisdn AS VARCHAR) AS _id, {', '.join(cols)}, any_value(site_smartcare) AS _site_sc "
                             f"FROM read_parquet('{q}') GROUP BY 1").df()
        X = X.merge(qd, on="_id", how="left")
    else:
        log.warning("T3: outputs/qoe_client.parquet missing – run `python -m cxpulse m3` first")
    # home site: engine client score (BSS site, else SmartCare dominant site)
    s = _out(ctx, "cx_client_score")
    if s is not None:
        sd = ctx.con.execute(f"SELECT CAST(msisdn AS VARCHAR) AS _id, any_value(site_code) AS _site "
                             f"FROM read_parquet('{s}') GROUP BY 1").df()
        X = X.merge(sd, on="_id", how="left")
    if "_site_sc" in X.columns:
        X["_site"] = X["_site"].fillna(X["_site_sc"]) if "_site" in X.columns else X["_site_sc"]
    site = _out(ctx, "qos_site")
    if site is not None and "_site" in X.columns:
        month = tc.get("site_month", "2026-11")
        sq = ctx.con.execute(f"""
          SELECT site_code AS _site, arg_max(qos_score, (period = {lit(month)})::INT * 1000 + month_idx(period)) AS C_site
          FROM read_parquet('{site}') WHERE grain = 'month' AND period <= {lit(month)} GROUP BY 1""").df()
        X = X.merge(sq, on="_site", how="left")
    rel = contacts_rel(ctx)
    if rel is not None:
        since = tc.get("contacts_since", "2026-10-01")
        cc = ctx.con.execute(f"SELECT msisdn AS _id, count(DISTINCT contact_id) AS n_contacts FROM {rel} "
                             f"WHERE creation_date >= CAST({lit(since)} AS TIMESTAMP) GROUP BY 1").df()
        X = X.merge(cc, on="_id", how="left")
        pts = tc.get("contact_points", [100, 60, 25, 0])
        n = X["n_contacts"].fillna(0).clip(upper=len(pts) - 1).astype(int)
        X["C_contacts"] = np.asarray(pts, dtype=float)[n]
    b = bss_month_active(ctx, X["_id"], tc.get("bss_month", "2026-11"))
    if b is not None:
        X = X.merge(b, on="_id", how="left")
    cont = continuity(ctx, X["_id"])
    if cont is not None:
        X = X.merge(cont, on="_id", how="left")
    return X.drop(columns=[c for c in ("_site_sc",) if c in X.columns])


def bss_month_active(ctx, ids: pd.Series, month: str) -> pd.DataFrame | None:
    """C_bss_active: line active in the BSS month (flag_30 = 1, not churned, status not s/d).
    The BSS stops in October, so when `month` is missing the latest BSS month before it is used.
    C_bss_trend: 100 × min(1, activity of that month / mean of the 3 months before), averaged over
    revenue, data, voice and recharge (a line whose use is collapsing just before the window scores low)."""
    st = Path(ctx.engine["paths"]["staging"])
    files = [str(st / f"{s}.parquet") for s in ("bss_mobile", "bss_maxbox") if (st / f"{s}.parquet").exists()]
    if not files:
        return None
    rel = "read_parquet([" + ", ".join(lit(f) for f in files) + "], union_by_name=true)"
    last = ctx.con.execute(f"SELECT max(month_key(month, 2026)) FROM {rel} WHERE month_key(month, 2026) <= {lit(month)}").fetchone()[0]
    if not last:
        log.info("T3: no BSS month up to %s (C_bss_active not available)", month)
        return None
    if last != month:
        log.info("T3: BSS has no %s, using the latest BSS month %s for C_bss_active / C_bss_trend", month, last)
    have = {r[0].lower(): r[0] for r in ctx.con.execute(f"DESCRIBE SELECT * FROM {rel}").fetchall()}
    act = [have[c] for c in ("revenu_total", "total_usage_data", "usage_voix", "total_recharge") if c in have]
    f30 = "COALESCE(flag_30, 0) = 1" if "flag_30" in have else "TRUE"
    ch = " AND ".join(f"COALESCE({have[c]}, 0) = 0" for c in ("churn_mobile", "churn_max") if c in have) or "TRUE"
    stt = f"lower(COALESCE(CAST({have['contract_status']} AS VARCHAR), 'a')) NOT IN ('s', 'd')" if "contract_status" in have else "TRUE"
    p = ctx.staging / "_tmp_t3_bss_ids.parquet"
    pd.DataFrame({"msisdn": ids.astype(str).drop_duplicates().values}).to_parquet(p, index=False)
    # the last BSS month and the (up to) 3 months before it
    months = [r[0] for r in ctx.con.execute(f"SELECT DISTINCT month_key(month, 2026) AS m FROM {rel} "
                                             f"WHERE month_key(month, 2026) <= {lit(last)} ORDER BY m DESC LIMIT 4").fetchall()]
    prev = [m for m in months if m != last]
    ratios = [f"least(1.0, sum(CASE WHEN mk = {lit(last)} THEN COALESCE(CAST({c} AS DOUBLE), 0) END) / "
              f"NULLIF(sum(CASE WHEN mk <> {lit(last)} THEN COALESCE(CAST({c} AS DOUBLE), 0) END) / {max(len(prev), 1)}.0, 0))" for c in act]
    trend = ("100.0 * (" + " + ".join(f"COALESCE({r}, 1.0)" for r in ratios) + f") / {len(ratios)}") if (ratios and prev) else "CAST(NULL AS DOUBLE)"
    df = ctx.con.execute(f"""
      WITH b AS (SELECT *, CAST(msisdn AS VARCHAR) AS _id, month_key(month, 2026) AS mk FROM {rel}
                 WHERE CAST(msisdn AS VARCHAR) IN (SELECT msisdn FROM read_parquet('{p}'))
                   AND month_key(month, 2026) IN ({", ".join(lit(m) for m in months)}))
      SELECT _id,
             100.0 * min(CASE WHEN mk = {lit(last)} THEN (CASE WHEN {f30} AND {ch} AND {stt} THEN 1 ELSE 0 END) END) AS C_bss_active,
             {trend} AS C_bss_trend
      FROM b GROUP BY 1""").df()
    log.info("T3: BSS %s: %d T3 customers found (active %.1f %%)", last, int(df["C_bss_active"].notna().sum()),
             float(df["C_bss_active"].mean()) if len(df) else 0.0)
    return df


def continuity(ctx, ids: pd.Series) -> pd.DataFrame | None:
    """C_continuity: is the customer still using the service at the end of the SmartCare window?
    Per source (mobile data, Maxbox data, voice) the window is split in two halves by date; the
    note is 100 × min(1, 2 × active days in the 2nd half / active days in total) (steady use = 100)."""
    st = Path(ctx.engine["paths"]["staging"])
    srcs = [(f"read_parquet({lit(str(st / s / '*.parquet'))}, union_by_name=true)", s) for s in ("up_mobile", "up_maxbox")
            if list((st / s).glob("*.parquet"))]
    if (st / "smartcare_voix.parquet").exists():
        srcs.append((f"read_parquet({lit(str(st / 'smartcare_voix.parquet'))})", "voix"))
    if not srcs:
        return None
    p = ctx.staging / "_tmp_t3_ids.parquet"
    pd.DataFrame({"msisdn": ids.astype(str).drop_duplicates().values}).to_parquet(p, index=False)
    ctx.con.execute(f"CREATE OR REPLACE TEMP TABLE t3_ids AS SELECT * FROM read_parquet('{p}')")
    parts = [f"""(WITH d AS (SELECT DISTINCT CAST(msisdn AS VARCHAR) AS msisdn, CAST(start_time AS DATE) AS day FROM {rel}
                          WHERE start_time IS NOT NULL AND CAST(msisdn AS VARCHAR) IN (SELECT msisdn FROM t3_ids)),
                 w AS (SELECT min(day) AS d0, max(day) AS d1, count(DISTINCT day) AS wdays FROM d)
              SELECT msisdn, count(*) AS n_days,
                     count(*) / any_value(wdays) AS regularity,
                     CASE WHEN any_value(d0) < DATE '2026-12-01' THEN least(1.0, count(*) FILTER (WHERE day < DATE '2026-12-01') / 3.0) END AS november,
                     count(*) FILTER (WHERE date_diff('day', d0, day) > date_diff('day', d0, d1) // 2) AS n_late,
                     1.0 - date_diff('day', any_value(d0), min(day)) / GREATEST(date_diff('day', any_value(d0), any_value(d1)), 1) AS presence
              FROM d, w GROUP BY msisdn)""" for rel, _ in srcs]
    df = ctx.con.execute("SELECT msisdn AS _id, sum(n_days) n_days, sum(n_late) n_late, max(presence) presence, "
                         "max(regularity) regularity, max(november) november FROM (" +
                         " UNION ALL ".join(f"SELECT * FROM {x}" for x in parts) + ") GROUP BY 1").df()
    df["C_continuity"] = (100 * np.minimum(1.0, 2 * df["n_late"] / df["n_days"].clip(lower=1))).round(1)
    # presence: service working from the START of the window (first active day early). A line that was
    # down / inactive in November only shows up late in the window.
    df["C_presence"] = (100 * df["presence"].clip(0, 1)).round(1)
    # regularity: share of the window's days with activity (best source); november: active on >= 3 November
    # days (sources covering November only: mobile voice/data) -> a line dead in November scores 0
    df["C_regularity"] = (100 * df["regularity"].clip(0, 1)).round(1)
    df["C_november"] = (100 * df["november"]).round(1)
    return df[["_id", "C_continuity", "C_presence", "C_regularity", "C_november"]]


def score(X: pd.DataFrame, tc: dict) -> pd.Series:
    """tc: weights (by product), lambda_worst, gamma."""
    lam, gamma = float(tc.get("lambda_worst", 0.25)), float(tc.get("gamma", 1.0))
    out = pd.Series(np.nan, index=X.index)
    for prod, w in tc["weights"].items():
        m = (X["product"] == prod).to_numpy()
        comp = [c for c in w if f"C_{c}" in X.columns and w[c] > 0]
        if not m.any() or not comp:
            continue
        C = X.loc[m, [f"C_{c}" for c in comp]].astype(float)
        for c, v in (tc.get("missing") or {}).items():   # explicit value for a customer the source never saw
            if f"C_{c}" in C.columns:
                C[f"C_{c}"] = C[f"C_{c}"].fillna(float(v))
        W = np.array([w[c] for c in comp], dtype=float)
        avail = C.notna().to_numpy()
        num = np.nansum(C.to_numpy() * W, axis=1)
        den = (avail * W).sum(axis=1)
        base = np.where(den > 0, num / np.where(den > 0, den, 1), np.nan)
        worst = C.min(axis=1, skipna=True).to_numpy()
        s = (1 - lam) * base + lam * worst
        s = pd.Series(s, index=C.index)
        s = s.fillna(s.median() if s.notna().any() else 50.0)
        out.loc[m] = s
    out = out.fillna(out.median() if out.notna().any() else 50.0)
    out = 100 * (out.clip(0, 100) / 100) ** gamma
    if tc.get("transform") == "rank":   # monotone: percentile rank 0..100 (spreads the bunched top)
        out = 100 * (out.rank(method="average") - 1) / max(len(out) - 1, 1)
    return out.round(2)


def formula_md(tc: dict, coverage: dict, check: dict | None, engine_cfg: dict, chosen: str = "", results: dict | None = None) -> str:
    L = ["# T3 – explainable QoE score (no machine learning)\n",
         "score = (1 − λ) · Σ wₖ·Cₖ / Σ wₖ + λ · minₖ Cₖ, then 100·(score/100)^γ, clipped to [0, 100]; "
         "sums and min over the components the customer has.\n",
         *([f"Customers a source never saw get a fixed value instead of being skipped: {tc['missing']}.\n"] if tc.get("missing") else []),
         f"λ = {tc.get('lambda_worst', 0.25)} (weight of the worst component), γ = {tc.get('gamma', 1.0)}" + (", then percentile rank to 0–100" if tc.get('transform') == 'rank' else "") + "\n",
         "## Component weights by product\n", "| component | " + " | ".join(tc["weights"]) + " | why |",
         "|---|" + "---:|" * len(tc["weights"]) + "---|"]
    why = tc.get("why", {})
    comps = sorted({c for w in tc["weights"].values() for c in w}, key=lambda c: -max(w.get(c, 0) for w in tc["weights"].values()))
    for c in comps:
        L.append(f"| C_{c} | " + " | ".join((f"{tc['weights'][p][c]:.2f}" if c in tc["weights"][p] else "–") for p in tc["weights"]) + f" | {why.get(c, '')} |")
    L += ["\n## Inside each SmartCare usage note (config.yaml › qoe.dimensions)\n", "| usage | dimension | weight | good | bad |", "|---|---|---:|---|---|"]
    for u, dims in engine_cfg["qoe"]["dimensions"].items():
        for d, spec in dims.items():
            g = "success" if spec.get("kind") == "binary" else f"{'≤' if spec.get('dir') == 'down' else '≥'} {spec.get('good')}"
            b = "failure" if spec.get("kind") == "binary" else f"{'>' if spec.get('dir') == 'down' else '<'} {spec.get('bad')}"
            L.append(f"| {u} | {d} | {spec['weight']} | {g} | {b} |")
    L += ["\nDimension note = 100 × (good + 0.5 × degraded) / events; a dimension needs ≥ "
          f"{engine_cfg['qoe']['min_events_per_dimension']} events to count.\n",
          "C_site = home-site QoS of the month (radio KPI families weighted by technology, blended with the incident "
          "availability note; config.yaml › qos).\n",
          f"C_contacts = points by number of contacts since {tc.get('contacts_since')}: {tc.get('contact_points')}.\n",
          "C_presence = 100 × (1 − (first active day − window start) / window length), best over SmartCare sources: "
          "the service worked for the customer from the start of the window (November); a line that only appears "
          "late (no working service in November) gets a low note.\n",
          "C_regularity = 100 × active days / days covered by the SmartCare source (best source): service used steadily.\n",
          "C_november = 100 × min(1, active days in November / 3), mobile sources covering November only: "
          "a line with no working service in November scores 0.\n",
          "C_continuity = 100 × min(1, 2 × active days in the 2nd half / active days) (kept for reference: it rewards "
          "late activity, which points the wrong way for November churners, see v1.3 notes).\n",
          "## Coverage (share of customers with the component)\n"]
    L += [f"* {k}: {v:.1f} %" for k, v in coverage.items()]
    if results:
        L += [f"\n## Choice of the setting (chosen: {chosen})\n",
              "Each named setting is a hand-written weighting (no fitting). They were compared on a proxy of the official "
              "check: October churners of T1 train vs non-churners of the same product, offer, tenure band and traffic band "
              "(one for one), customers with SmartCare data only.\n",
              "| setting | Pearson (flipped) | Spearman (flipped) | pairs |", "|---|---:|---:|---:|"]
        for k, r in sorted(results.items(), key=lambda kv: -kv[1]["pearson_flipped"]):
            L.append(f"| {'**' + k + '**' if k == chosen else k} | {r['pearson_flipped']:.4f} | {r['spearman_flipped']:.4f} | {r['n_pairs']} |")
    return "\n".join(L)


def proxy_pairs(ctx, tc: dict) -> pd.DataFrame | None:
    """Imitates the official check with the labels we have: October churners of T1 train vs
    non-churners of the same product, offer, tenure band and September traffic band (one for one),
    keeping only customers with SmartCare QoE data. Returns _id, product, y."""
    t1c = ctx.cfg["tasks"]["t1"]
    if not t1c.get("train"):
        return None
    from .t1_churn import binary_target
    from .features import detect_history
    t1 = ctx.df("t1", "train")
    lab = pd.DataFrame({"_id": t1["msisdn"].astype(str).values, "y": binary_target(t1[t1c.get("target", "churn_oct")]),
                        "product": t1.get(t1c.get("product_col", "ligne_pdt"), pd.Series("", index=t1.index)).astype(str).values})
    hist = ctx.table("t1", "history")
    id_col, month_col, num, cat = detect_history(ctx, hist)
    cols = {r[0].lower(): r[0] for r in ctx.con.execute(f"DESCRIBE SELECT * FROM {hist}").fetchall()}
    x = lambda c: f"TRY_CAST(replace(CAST({qi(cols[c])} AS VARCHAR), ',', '.') AS DOUBLE)" if c in cols else "NULL"
    prof = ctx.con.execute(f"""
      SELECT CAST({qi(id_col)} AS VARCHAR) AS _id,
             arg_max(CAST({qi(cols.get('offer_name', id_col))} AS VARCHAR), month_idx(month_key({qi(month_col)}, 2026))) AS offer,
             arg_max({x('life_time')}, month_idx(month_key({qi(month_col)}, 2026))) AS tenure,
             arg_max({x('total_usage_data')}, month_idx(month_key({qi(month_col)}, 2026))) AS traffic
      FROM {hist} WHERE month_idx(month_key({qi(month_col)}, 2026)) <= month_idx('2026-09') GROUP BY 1""").df()
    d = lab.merge(prof, on="_id", how="inner")
    d["tenure_b"] = pd.cut(d["tenure"], [-1, 3, 6, 12, 24, 60, 1e9], labels=False)
    d["traffic_b"] = d.groupby("product")["traffic"].transform(lambda v: pd.qcut(v.rank(method="first"), 10, labels=False, duplicates="drop"))
    return d


def matched_corr(d: pd.DataFrame, score: pd.Series, seed: int = 0) -> dict | None:
    """Pearson / Spearman (sign flipped) on one-for-one matched pairs, as the official check."""
    d = d.assign(score=score.values).dropna(subset=["score"])
    rng = np.random.default_rng(seed)
    keep = []
    for _, g in d.groupby(["product", "offer", "tenure_b", "traffic_b"], dropna=False):
        pos, neg = g[g.y == 1], g[g.y == 0]
        k = min(len(pos), len(neg))
        if k:
            keep += list(pos.index[rng.permutation(len(pos))[:k]]) + list(neg.index[rng.permutation(len(neg))[:k]])
    if len(keep) < 40:
        return None
    m = d.loc[keep]
    r = corr_scores(m["y"], m["score"])
    return {"pearson_flipped": round(r["pearson_flipped"], 4), "spearman_flipped": round(r["spearman_flipped"], 4), "n_pairs": len(keep) // 2}


def variants(tc: dict) -> dict:
    """Named, explainable settings tried on the proxy (weights by product, λ, γ)."""
    base = tc["weights"]
    out = {} if tc.get("variants") else {"base (config weights)": tc}
    for name, v in (tc.get("variants") or {}).items():
        w = {p: {**base[p], **(v.get("weights", {}).get(p, {}))} for p in base}
        for g in v.get("gammas", [tc.get("gamma", 1.0)]):
            out[f"{name} (γ={g})"] = {**tc, "weights": w, "lambda_worst": v.get("lambda_worst", tc.get("lambda_worst", 0.25)), "gamma": g,
                                      "transform": v.get("transform"), "missing": v.get("missing")}
    return out


def run(ctx) -> dict:
    tc = ctx.cfg["tasks"]["t3"]
    customers, sample = ctx.df("t3", "customers"), ctx.df("t3", "sample")
    ids = pd.DataFrame({"_id": customers["msisdn"].astype(str).values,
                        "product": customers.get("product", pd.Series("", index=customers.index)).astype(str).values})
    X = components(ctx, ids, tc)
    usage_cols = [c for c in X.columns if c.startswith("C_") and c[2:] in USAGES]
    cov = {c: 100 * X[c].notna().mean() for c in X.columns if c.startswith("C_")}
    log.info("T3 coverage: %s", {k: round(v, 1) for k, v in cov.items()})
    # proxy check on October churners with QoE data, matched one-for-one
    results, chosen = {}, None
    try:
        d = proxy_pairs(ctx, tc)
        if d is not None:
            P = components(ctx, d[["_id", "product"]], tc)
            has_qoe = P[[c for c in P.columns if c.startswith("C_") and c[2:] in USAGES]].notna().any(axis=1).to_numpy()
            d, P = d[has_qoe].reset_index(drop=True), P[has_qoe].reset_index(drop=True)
            log.info("T3 proxy: %d T1 customers with QoE data (%d October churners)", len(d), int(d["y"].sum()))
            for name, v in variants(tc).items():
                r = matched_corr(d, score(P, v), ctx.cfg["seed"])
                if r:
                    results[name] = r
                    log.info("T3 variant %-32s Pearson %.4f Spearman %.4f (%d pairs)", name, r["pearson_flipped"], r["spearman_flipped"], r["n_pairs"])
    except Exception as exc:   # the check must never block the submission
        log.warning("T3 proxy check skipped: %s", exc)
    V = variants(tc)
    if results and tc.get("select_on_proxy", True):
        chosen = max(results, key=lambda k: results[k]["pearson_flipped"])
    else:
        want = tc.get("submit_variant")
        chosen = next((k for k in V if want and k.split(" (")[0] == want), next(iter(V)))
    best = V[chosen]
    # one file per setting, so each can be checked on the leaderboard (keep the jury formula = the one you submit)
    from .common import safe_name
    for name, v in V.items():
        write_submission(ctx, "t3", sample, X["_id"], {"score": score(X, v).to_numpy()}, "v_" + safe_name(name.split(" (")[0]))
    X["score"] = score(X, best)
    log.info("T3 chosen variant: %s", chosen)
    write_submission(ctx, "t3", sample, X["_id"], {"score": X["score"].to_numpy()}, "formula")
    (ctx.subs / "t3_formula.md").write_text(formula_md(best, cov, results.get(chosen), ctx.engine, chosen, results), encoding="utf-8")
    rep = {"task": "t3", "chosen_variant": chosen, "proxy": results, "coverage_pct": {k: round(v, 1) for k, v in cov.items()},
           "score_mean": round(float(X["score"].mean()), 2), "score_std": round(float(X["score"].std()), 2)}
    (ctx.subs / "t3_report.json").write_text(json.dumps(rep, indent=2, ensure_ascii=False))
    return rep
