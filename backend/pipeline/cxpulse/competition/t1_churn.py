"""T1 – churn in October 2026 (churn_mobile = 1 or churn_max = 1). Metric: PR-AUC.

Training set = official train (features up to September, label churn_oct)
             + back-test months taken from bss_history itself: for each cutoff c in
               `backtest_cutoffs`, features up to c and label = churn flag of month c+1,
               for every customer (train AND test customers: their history up to
               September is given, so their July/August/September flags are fair labels).
Validation (both written to submissions/t1_report.json):
  * out-of-time: trained on back-tests only, scored on the official October labels
    (the closest copy of the real situation: never saw October),
  * 5-fold CV on the official train (back-tests always in the training folds).
The submission is the mean of the 5 fold models on the test customers (features up to September).
"""
from __future__ import annotations

import json
import logging

import numpy as np
import pandas as pd

from cxpulse.db import lit, qi
from .common import pr_auc, write_submission
from .features import customer_features, detect_history
from .models import available, blend_search, cv_fit_predict, fit_eval

log = logging.getLogger("competition")


def binary_target(s: pd.Series) -> np.ndarray:
    v = pd.to_numeric(s.astype("string").str.replace(",", ".", regex=False), errors="coerce")
    if v.notna().mean() > 0.99:
        return (v > 0).astype(int).to_numpy()
    low = s.astype("string").str.lower().str.strip()
    return low.isin(["1", "true", "yes", "oui", "churn", "y"]).astype(int).to_numpy()


def history_labels(ctx, rel: str, cutoff: str, mode: str = "flag") -> pd.DataFrame:
    """Customers with a row at month `cutoff` and at cutoff+1. mode 'flag': label = churn flag of cutoff+1;
    mode 'new': churn flag of cutoff+1 AND not churned at cutoff (a NEW churn)."""
    id_col, month_col, num, cat = detect_history(ctx, rel)
    lower = {c.lower(): c for c in num + cat}
    flags = [lower[c] for c in ("churn_mobile", "churn_max") if c in lower]
    if not flags:
        raise RuntimeError("bss_history has no churn_mobile / churn_max column")
    ch = "GREATEST(" + ", ".join(f"COALESCE(TRY_CAST({qi(c)} AS DOUBLE), 0)" for c in flags) + ")"
    M = f"month_idx({lit(cutoff)})"
    extra = f"AND COALESCE(max(ch) FILTER (WHERE mi = {M}), 0) = 0" if mode == "new" else ""
    return ctx.con.execute(f"""
      WITH h AS (SELECT CAST({qi(id_col)} AS VARCHAR) AS _id, month_idx(month_key({qi(month_col)}, 2026)) AS mi, {ch} AS ch FROM {rel})
      SELECT _id, CAST(max(ch) FILTER (WHERE mi = {M} + 1) > 0 {extra} AS INTEGER) AS y
      FROM h WHERE mi IN ({M}, {M} + 1) GROUP BY 1
      HAVING count(*) FILTER (WHERE mi = {M}) > 0 AND count(*) FILTER (WHERE mi = {M} + 1) > 0""").df()


def smartcare_presence(ctx, ids: pd.Series) -> pd.DataFrame | None:
    """OFF by default (rules question): SmartCare userplane presence of each customer (Nov/Dec)."""
    from pathlib import Path
    st = Path(ctx.engine["paths"]["staging"])
    srcs = [(s_, str(st / s_ / "*.parquet")) for s_ in ("up_mobile", "up_maxbox") if list((st / s_).glob("*.parquet"))]
    if not srcs:
        return None
    p = ctx.staging / "_tmp_t1_ids.parquet"
    pd.DataFrame({"msisdn": ids.astype(str).drop_duplicates().values}).to_parquet(p, index=False)
    ctx.con.execute(f"CREATE OR REPLACE TEMP TABLE t1_ids AS SELECT * FROM read_parquet('{p}')")
    frames = []
    for name, g in srcs:
        frames.append(ctx.con.execute(f"""
          SELECT CAST(msisdn AS VARCHAR) AS _id, count(DISTINCT CAST(start_time AS DATE)) AS sc_{name}_days,
                 count(*) AS sc_{name}_sessions, sum(COALESCE(dl_traffic_kb, 0) + COALESCE(ul_traffic_kb, 0)) / 1024.0 AS sc_{name}_mb,
                 date_diff('day', min(CAST(start_time AS DATE)), max(CAST(start_time AS DATE))) AS sc_{name}_span_days
          FROM read_parquet({lit(g)}, union_by_name=true)
          WHERE CAST(msisdn AS VARCHAR) IN (SELECT msisdn FROM t1_ids) GROUP BY 1""").df())
    out = frames[0]
    for f in frames[1:]:
        out = out.merge(f, on="_id", how="outer")
    out["sc_present"] = 1.0
    log.info("T1 SmartCare presence: %d customers", len(out))
    return out


def run(ctx) -> dict:
    tc = ctx.cfg["tasks"]["t1"]
    train, test, sample = ctx.df("t1", "train"), ctx.df("t1", "test"), ctx.df("t1", "sample")
    id_col, target = tc.get("id", "msisdn"), tc.get("target", "churn_oct")
    y = binary_target(train[target])
    hist = ctx.table("t1", "history")
    cut = tc["feature_last_month"]
    prod_col = tc.get("product_col", "ligne_pdt")
    prod = pd.concat([train, test])[[id_col] + ([prod_col] if prod_col in train.columns else [])]
    prod = prod.astype(str).rename(columns={id_col: "_id"}).drop_duplicates("_id")
    log.info("T1: train=%d (churn %.2f %%), test=%d, cutoff %s", len(y), 100 * y.mean(), len(test), cut)

    def feats(c):
        return customer_features(ctx, hist, c).merge(prod, on="_id", how="left")

    F = feats(cut)
    Xo = pd.DataFrame({"_id": train[id_col].astype(str).values}).merge(F, on="_id", how="left")
    Xt = pd.DataFrame({"_id": test[id_col].astype(str).values}).merge(F, on="_id", how="left")
    log.info("T1: history found for %.1f %% of train, %.1f %% of test ids",
             100 * Xo["_id"].isin(F["_id"]).mean(), 100 * Xt["_id"].isin(F["_id"]).mean())
    # which label definition reproduces churn_oct? (train customers have their October row in the history)
    mode, label_check = tc.get("label_mode", "auto"), {}
    if mode == "auto":
        base = pd.DataFrame({"_id": train[id_col].astype(str).values, "y_true": y})
        for m_ in ("flag", "new"):
            j = base.merge(history_labels(ctx, hist, cut, m_), on="_id", how="inner")
            label_check[m_] = {"agreement": round(float((j["y"] == j["y_true"]).mean()), 4), "n": int(len(j)),
                               "rate": round(float(j["y"].mean()), 4)}
        mode = max(label_check, key=lambda k: label_check[k]["agreement"])
        log.info("T1 label check vs churn_oct: %s -> back-test label mode '%s'", label_check, mode)
    bt = []
    for c in tc.get("backtest_cutoffs") or []:
        lab = history_labels(ctx, hist, c, mode)
        b = feats(c).merge(lab, on="_id", how="inner")
        b["_cut"] = c
        bt.append(b)
        log.info("T1 back-test %s: %d customers, churn next month %.2f %%", c, len(b), 100 * b["y"].mean())
    B = pd.concat(bt, ignore_index=True) if bt else None
    pop = {}
    if B is not None:
        # same population as the official files: if (almost) every official customer satisfies a condition at
        # the cutoff (e.g. not churned, active, present), keep only back-test rows that satisfy it too
        for col, ok in (("h_churn_last", lambda v: v.fillna(0) == 0), ("h_flag_30_last", lambda v: v == 1),
                        ("h_months_since_last", lambda v: v == 0)):
            if col in Xo.columns and col in B.columns:
                share = float(ok(Xo[col]).mean())
                pop[col] = round(share, 4)
                if share >= 0.99:
                    before = len(B)
                    B = B[ok(B[col]).to_numpy()].reset_index(drop=True)
                    log.info("T1 population: %.1f %% of official customers satisfy %s -> back-tests %d -> %d rows",
                             100 * share, col, before, len(B))
    sc = smartcare_presence(ctx, pd.concat([Xo["_id"], Xt["_id"]])) if tc.get("use_post_sept_smartcare", False) else None
    if sc is not None:
        Xo, Xt = Xo.merge(sc, on="_id", how="left"), Xt.merge(sc, on="_id", how="left")
    feats_cols = [c for c in Xo.columns if c not in ("_id",)]
    if B is not None:   # same columns everywhere (e.g. site QoS exists only for some months)
        B = B.reindex(columns=["_id", "_cut", "y"] + feats_cols)
        neg = float(tc.get("backtest_neg_rate", 1.0))
        if neg < 1:     # keep every churner, a share of the others: faster, ranking unchanged
            rng = np.random.default_rng(ctx.cfg["seed"])
            B = B[(B["y"] == 1) | (rng.random(len(B)) < neg)].reset_index(drop=True)
            log.info("T1 back-tests after keeping %.0f %% of non-churners: %d rows", 100 * neg, len(B))
    rep = {"task": "t1", "n_train": int(len(y)), "churn_rate": round(float(y.mean()), 4), "n_test": int(len(Xt)),
           "n_features": len(feats_cols), "backtest_rows": int(len(B)) if B is not None else 0,
           "random_pr_auc": round(float(y.mean()), 4), "population_shares": pop, "label_mode": mode, "label_check": label_check,
           "post_sept_smartcare": sc is not None, "models": {}}
    rank = lambda v: pd.Series(v).rank(pct=True).to_numpy()
    models = [m for m in tc.get("models", ["lgbm", "xgb", "cat"]) if available(m)]
    oofs, preds, oots = {}, {}, {}
    for algo in models:
        r = {}
        if B is not None and tc.get("oot_check", True):
            last = B["_cut"].max()
            tr, va = B[B["_cut"] < last], B[B["_cut"] == last]
            if len(tr) and va["y"].sum():
                # number of trees chosen on the last back-test month, then scored on October
                _, _, best = fit_eval(tr[feats_cols], tr["y"].to_numpy(), va[feats_cols], va["y"].to_numpy(),
                                      "binary", ctx.cfg["seed"], algo=algo)
                oots[algo], _, _ = fit_eval(B[feats_cols], B["y"].to_numpy(), Xo[feats_cols], y, "binary", ctx.cfg["seed"],
                                            n_estimators=max(best, 50), algo=algo)
                r["oot_pr_auc_october"] = round(pr_auc(y, oots[algo]), 4)
                log.info("T1 %s out-of-time PR-AUC on October (back-tests only) = %.4f", algo, r["oot_pr_auc_october"])
        extra = (B[feats_cols], B["y"].to_numpy()) if B is not None else None
        oof, pred = np.zeros(len(y)), np.zeros(len(Xt))
        n_seeds = int(tc.get("n_seeds", 1))
        for k in range(n_seeds):   # several seeds: rank-averaged
            o, p_, imp = cv_fit_predict(Xo[feats_cols], y, Xt[feats_cols], "binary", ctx.cfg["n_folds"],
                                        ctx.cfg["seed"] + 1000 * k, extra=extra, algo=algo)
            oof += rank(o) / n_seeds; pred += rank(p_) / n_seeds
        oofs[algo], preds[algo] = oof, pred
        r["cv_pr_auc"] = round(pr_auc(y, oof), 4)
        r["top_features"] = imp.head(30).round(1).to_dict()
        rep["models"][algo] = r
        log.info("T1 %s CV PR-AUC on October = %.4f", algo, r["cv_pr_auc"])
        write_submission(ctx, "t1", sample, Xt["_id"], {"score": pred}, algo)
    # rank blend of the models, weights chosen on `select_on` (cv = October, customers held out; oot = out-of-time)
    sel = tc.get("select_on", "cv")
    if sel == "oot" and set(oots) == set(oofs):
        w, score, top = blend_search({m: rank(oots[m]) for m in models}, lambda v: pr_auc(y, v))
    else:
        sel = "cv"
        w, score, top = blend_search(oofs, lambda v: pr_auc(y, v))
    final_oof = sum(wi * oofs[m] for m, wi in w.items())
    final_pred = sum(wi * preds[m] for m, wi in w.items())
    rep["blend"] = {"selected_on": sel, "weights": w, "score": score, "top10": top}
    if oots and set(oots) == set(w):
        rep["blend"]["oot_pr_auc_of_chosen"] = round(pr_auc(y, sum(wi * rank(oots[m]) for m, wi in w.items())), 4)
    log.info("T1 blend %s (chosen on %s): %.4f", w, sel, score)
    rep["final"] = {"cv_pr_auc": round(pr_auc(y, final_oof), 4), "file": "submissions/t1_final.csv"}
    log.info("T1 final CV PR-AUC = %.4f (random = %.4f)", rep["final"]["cv_pr_auc"], y.mean())
    write_submission(ctx, "t1", sample, Xt["_id"], {"score": final_pred}, "final")
    (ctx.subs / "t1_report.json").write_text(json.dumps(rep, indent=2, ensure_ascii=False))
    pd.DataFrame({"_id": Xo["_id"], "oof": final_oof, "y": y}).to_parquet(ctx.staging / "t1_oof.parquet", index=False)
    return {k: v for k, v in rep.items() if k != "models"} | {"models": {m: {k: v for k, v in r.items() if k != "top_features"}
                                                                          for m, r in rep["models"].items()}}


