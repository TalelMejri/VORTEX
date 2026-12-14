"""LightGBM training for the tasks: folds, early stopping, blending (rebuilt, see pipeline/README.md)."""
from __future__ import annotations

import itertools

import numpy as np
import pandas as pd
from sklearn.model_selection import StratifiedGroupKFold, StratifiedKFold

RECORD = None  # the API export hook of the original package; unused here


def available(algo: str) -> bool:
    try:
        __import__({"lgbm": "lightgbm", "xgb": "xgboost", "cat": "catboost"}[algo])
    except (ImportError, KeyError):
        return False
    return algo == "lgbm"  # only LightGBM is wired up in this rebuild


def _prepare(*frames):
    """Text columns become categories with the same codes in every frame."""
    frames = [f.copy() if f is not None else None for f in frames]
    first = frames[0]
    for column in first.columns:
        if pd.api.types.is_numeric_dtype(first[column]) or pd.api.types.is_bool_dtype(first[column]):
            for f in frames:
                if f is not None:
                    f[column] = pd.to_numeric(f[column], errors="coerce").astype("float32")
            continue
        values = pd.concat([f[column].astype("string") for f in frames if f is not None])
        kind = pd.CategoricalDtype(sorted(values.dropna().unique()))
        for f in frames:
            if f is not None:
                f[column] = f[column].astype("string").astype(kind)
    return frames


def _params(objective: str, seed: int, n_classes: int | None = None, overrides: dict | None = None) -> dict:
    params = {"objective": objective, "seed": seed, "verbosity": -1, "num_threads": 2, "bagging_freq": 1, "bagging_fraction": 0.8,
              "feature_fraction": 0.7, "lambda_l2": 5.0, "max_cat_to_onehot": 8, "cat_smooth": 20}
    if objective == "binary":
        params |= {"learning_rate": 0.03, "num_leaves": 31, "min_data_in_leaf": 80, "metric": "average_precision"}
    else:
        params |= {"num_class": n_classes, "learning_rate": 0.06, "num_leaves": 15, "min_data_in_leaf": 60, "metric": "multi_logloss", "max_bin": 127}
    renamed = {"min_child_samples": "min_data_in_leaf", "colsample_bytree": "feature_fraction", "random_state": "seed"}
    return params | {renamed.get(k, k): v for k, v in (overrides or {}).items()}


def _train(params, X, y, X_valid=None, y_valid=None, rounds=1200, patience=60):
    import lightgbm as lgb

    data = lgb.Dataset(X, label=y, free_raw_data=True)
    if X_valid is None:
        return lgb.train(params, data, num_boost_round=rounds)
    valid = lgb.Dataset(X_valid, label=y_valid, reference=data)
    return lgb.train(params, data, num_boost_round=rounds, valid_sets=[valid], callbacks=[lgb.early_stopping(patience, verbose=False)])


def fit_eval(X_train, y_train, X_valid, y_valid, objective, seed, n_estimators=None, algo="lgbm", overrides=None):
    """Returns (predictions on X_valid, model, number of trees). With n_estimators, no early stopping."""
    X_train, X_valid = _prepare(X_train, X_valid)
    params = _params(objective, seed, overrides=overrides)
    if n_estimators:
        model = _train(params, X_train, y_train, rounds=int(n_estimators))
        trees = int(n_estimators)
    else:
        model = _train(params, X_train, y_train, X_valid, y_valid)
        trees = model.best_iteration or model.current_iteration()
    return model.predict(X_valid, num_iteration=trees), model, trees


def cv_fit_predict(X, y, X_test, objective, n_folds, seed, n_classes=None, groups=None, extra=None, algo="lgbm", overrides=None):
    """Out-of-fold predictions, the mean of the fold models on X_test, and feature importance.
    `extra` = (features, labels) added to every training part and never to a validation part."""
    X, X_test, X_extra = _prepare(X, X_test, extra[0] if extra is not None else None)
    y = np.asarray(y)
    multi = objective == "multiclass"
    oof = np.zeros((len(X), n_classes)) if multi else np.zeros(len(X))
    test = np.zeros((len(X_test), n_classes)) if multi else np.zeros(len(X_test))
    gain = np.zeros(X.shape[1])
    splitter = StratifiedGroupKFold(n_folds, shuffle=True, random_state=seed) if groups is not None else StratifiedKFold(n_folds, shuffle=True, random_state=seed)
    params = _params(objective, seed, n_classes, overrides)
    for train_at, valid_at in splitter.split(X, y, groups):
        X_fit, y_fit = X.iloc[train_at], y[train_at]
        if X_extra is not None:
            X_fit, y_fit = pd.concat([X_fit, X_extra], ignore_index=True), np.concatenate([y_fit, np.asarray(extra[1])])
        model = _train(params, X_fit, y_fit, X.iloc[valid_at], y[valid_at], rounds=250 if multi else 1200, patience=25 if multi else 60)
        trees = model.best_iteration or model.current_iteration()
        oof[valid_at] = model.predict(X.iloc[valid_at], num_iteration=trees)
        test += model.predict(X_test, num_iteration=trees) / n_folds
        gain += model.feature_importance("gain") / n_folds
    return oof, test, pd.Series(gain, index=X.columns).sort_values(ascending=False)


def blend_search(predictions: dict, metric):
    """Best weights (steps of 0.1) of a convex blend. Returns (weights, score, ten best)."""
    names = list(predictions)
    if len(names) == 1:
        score = float(metric(predictions[names[0]]))
        return {names[0]: 1.0}, score, [{"weights": {names[0]: 1.0}, "score": score}]
    tried = []
    for steps in itertools.product(range(11), repeat=len(names)):
        if sum(steps) != 10:
            continue
        weights = {n: s / 10 for n, s in zip(names, steps) if s}
        tried.append({"weights": weights, "score": float(metric(sum(w * predictions[n] for n, w in weights.items())))})
    tried.sort(key=lambda t: -t["score"])
    return tried[0]["weights"], tried[0]["score"], tried[:10]
