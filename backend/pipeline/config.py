"""Settings for the three tasks and the engine that prepares their inputs.

The team's original config files were not available, so the values below were chosen for this rebuild.
The T3 weights in particular are OURS and should be reviewed before they are presented to the jury.
"""
from __future__ import annotations

import os
from pathlib import Path


def _folder(variable: str, default: str) -> Path:
    return Path(os.environ.get(variable, default)).expanduser()


RAW = _folder("VORTEX_RAW", "~/vortex/raw")
WORK = _folder("VORTEX_WORK", "~/vortex/work")
SUBMISSIONS = _folder("VORTEX_SUBMISSIONS", "~/cxpulse/submissions")
MEMORY = os.environ.get("VORTEX_MEMORY", "900MB")
THREADS = int(os.environ.get("VORTEX_THREADS", "2"))

ENGINE = {
    "paths": {"staging": str(WORK / "staging"), "outputs": str(WORK / "outputs")},
    # T3 usage notes: each event of a dimension is good, degraded or bad.
    "qoe": {
        "min_events_per_dimension": 5,
        "dimensions": {
            "voix": {
                "setup_success": {"kind": "binary", "weight": 0.4},
                "drop": {"kind": "binary", "weight": 0.4},
                "setup_delay": {"dir": "down", "good": 8000, "bad": 15000, "weight": 0.2},
            },
            "navigation": {
                "success": {"kind": "binary", "weight": 0.3},
                "latency": {"dir": "down", "good": 100, "bad": 200, "weight": 0.2},
                "throughput": {"dir": "up", "good": 5000, "bad": 4000, "weight": 0.3},
                "packet_loss": {"dir": "down", "good": 1, "bad": 3, "weight": 0.2},
            },
            "streaming": {
                "start_success": {"kind": "binary", "weight": 0.25},
                "stalls": {"dir": "down", "good": 0, "bad": 1, "weight": 0.35},
                "start_wait": {"dir": "down", "good": 3000, "bad": 6000, "weight": 0.25},
                "low_definition": {"dir": "down", "good": 0, "bad": 10000, "weight": 0.15},
            },
            "messagerie": {"im_delay": {"dir": "down", "good": 1000, "bad": 3000, "weight": 1.0}},
        },
    },
}

_T3_WEIGHTS = {
    "mobile": {"voix": 0.15, "navigation": 0.20, "streaming": 0.08, "messagerie": 0.05, "site": 0.10, "contacts": 0.10,
               "bss_active": 0.05, "bss_trend": 0.05, "presence": 0.05, "regularity": 0.07, "november": 0.10},
    "maxbox": {"navigation": 0.28, "streaming": 0.17, "messagerie": 0.05, "site": 0.18, "contacts": 0.14,
               "bss_active": 0.05, "bss_trend": 0.05, "presence": 0.04, "regularity": 0.04},
}

CFG = {
    "seed": 42,
    "n_folds": 5,
    "tasks": {
        "t1": {
            "id": "msisdn", "target": "churn_oct", "feature_last_month": "2026-09", "product_col": "ligne_pdt",
            "history": True, "train": "t1_churn/train.csv",
            # Each back-test learns "features up to month c, churned in c+1", all on months up to September.
            "backtest_cutoffs": ["2026-05", "2026-06", "2026-07", "2026-08"],
            "backtest_neg_rate": 0.25,
            "models": ["lgbm"], "n_seeds": 1, "oot_check": True, "select_on": "cv",
            # Test customers' records after 30 September may not be used (competition rule).
            "use_post_sept_smartcare": False,
        },
        "t2": {
            "min_class_count": 20, "typology_priors": True, "prior_codes": 12, "prior_alpha": 5,
            "bss_last_month": "2026-10", "smartcare_features": True, "models": ["lgbm"], "n_seeds": 1,
            "tune_class_factors": True, "n_folds": 4,
        },
        "t3": {
            "weights": _T3_WEIGHTS, "lambda_worst": 0.25, "gamma": 1.0,
            "site_month": "2026-11", "bss_month": "2026-11", "contacts_since": "2026-10-01", "contact_points": [100, 60, 25, 0],
            "select_on_proxy": True,
            "variants": {
                "balanced": {},
                "gentle worst": {"lambda_worst": 0.1},
                "usage first": {"weights": {"mobile": {"november": 0.05, "regularity": 0.03}, "maxbox": {"presence": 0.02}}},
            },
            "why": {
                "voix": "failed, dropped or slow-to-set-up calls are what customers notice first",
                "navigation": "everyday web use: success, latency, speed and loss",
                "streaming": "video stalls and slow starts",
                "messagerie": "delay of instant messages",
                "site": "quality of the network at the customer's home site",
                "contacts": "a customer who calls has had a problem",
                "bss_active": "an inactive line is a sign of a broken service",
                "bss_trend": "use that is collapsing",
                "presence": "service working from the start of the window",
                "regularity": "service used steadily",
                "november": "service used in November",
            },
        },
    },
}
