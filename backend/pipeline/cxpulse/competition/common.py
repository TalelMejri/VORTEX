"""Metrics and submission files shared by the three tasks (rebuilt, see pipeline/README.md)."""
from __future__ import annotations

import os
import re

import numpy as np
import pandas as pd
from sklearn.metrics import average_precision_score


def pr_auc(y, score) -> float:
    return float(average_precision_score(np.asarray(y), np.asarray(score)))


def corr_scores(y, score) -> dict:
    """Pearson and Spearman between churn and a score, sign flipped so that higher is better."""
    y, s = pd.Series(np.asarray(y, dtype=float)), pd.Series(np.asarray(score, dtype=float))
    if s.nunique() < 2 or y.nunique() < 2:
        return {"pearson_flipped": 0.0, "spearman_flipped": 0.0}
    return {"pearson_flipped": float(-y.corr(s)), "spearman_flipped": float(-y.rank().corr(s.rank()))}


def month_key_series(values: pd.Series) -> pd.Series:
    """'YYYYMM' or 'YYYY-MM…' -> 'YYYY-MM' (missing when neither)."""
    text = values.astype("string").str.strip()
    found = text.str.extract(r"^(\d{4})-?(\d{2})")
    return found[0] + "-" + found[1]


def safe_name(name: str) -> str:
    return re.sub(r"[^A-Za-z0-9]+", "_", name).strip("_").lower()


def write_submission(ctx, task: str, sample: pd.DataFrame, ids, values: dict, name: str):
    """Writes <submissions>/<task>_<name>.csv with exactly the ids of the sample file, in its order."""
    key = sample.columns[0]
    out = pd.DataFrame({key: np.asarray(ids).astype(str), **{c: np.asarray(v) for c, v in values.items()}})
    out = sample[[key]].astype(str).merge(out.drop_duplicates(key), on=key, how="left")
    for column in values:
        missing = out[column].isna()
        if missing.any():
            filler = out[column].median() if pd.api.types.is_numeric_dtype(out[column]) else out[column].mode().iloc[0]
            out.loc[missing, column] = filler
    ctx.subs.mkdir(parents=True, exist_ok=True)
    path = ctx.subs / f"{task}_{name}.csv"
    out.to_csv(path, index=False)
    os.chmod(path, 0o600)
    return path
