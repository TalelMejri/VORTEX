"""Runs the team's task scripts.

    python run.py t1          churn scores     -> <submissions>/t1_final.csv
    python run.py t3          experience score -> <submissions>/t3_formula.csv   (after prepare.py)
    python run.py t2          contact codes    -> <submissions>/t2_final.csv     (after prepare.py)

The terminal shows aggregate progress and quality figures only. The full log stays on the instance.
"""
from __future__ import annotations

import importlib
import logging
import os
import re
import sys
import time
import traceback
import warnings

import pandas as pd

import config
from cxpulse.db import connect, lit

FILES = {
    "t1": {"train": "t1_churn/train.csv", "test": "t1_churn/test.csv", "sample": "t1_churn/sample_submission.csv", "history": "t1_churn/bss_history.csv"},
    "t2": {"train": "t2_typology/train.csv", "test": "t2_typology/test.csv", "sample": "t2_typology/sample_submission.csv"},
    "t3": {"customers": "t3_segmentation/customers.csv", "sample": "t3_segmentation/sample_submission.csv"},
}
MODULES = {"t1": "t1_churn", "t2": "t2_typology", "t3": "t3_qoe_score"}


def mask(text: str) -> str:
    """Nothing that identifies a customer, contact, site or shop may reach the terminal."""
    return re.sub(r"(MSI|PDV)_\w+|\bZ\d\d_\d{4}\w*|\bK\d{4,}\b", "<id>", text)


class Masked(logging.Formatter):
    def format(self, record):
        return mask(super().format(record))[:300]


class Context:
    """What the task scripts receive as `ctx`."""

    def __init__(self, task: str):
        self.cfg, self.engine = config.CFG, config.ENGINE
        self.raw, self.subs = config.RAW, config.SUBMISSIONS
        self.staging = config.WORK / "staging"
        self.staging.mkdir(parents=True, exist_ok=True)
        self.subs.mkdir(parents=True, exist_ok=True)
        self.con = connect(config.WORK / f"{task}.duckdb", config.MEMORY, config.THREADS)

    def path(self, task: str, name: str):
        return self.raw / "competition" / FILES[task][name]

    def df(self, task: str, name: str) -> pd.DataFrame:
        return pd.read_csv(self.path(task, name), dtype={"msisdn": str, "contact_id": str})

    def table(self, task: str, name: str) -> str:
        """The file loaded once into the database, every column as text."""
        table = f"{task}_{name}"
        self.con.execute(f"CREATE TABLE IF NOT EXISTS {table} AS SELECT * FROM read_csv({lit(self.path(task, name).as_posix())}, header=true, all_varchar=true)")
        return table


def export_components(ctx: Context) -> None:
    """Writes each customer's T3 component notes and the weights of the chosen setting."""
    import json

    from cxpulse.competition import t3_qoe_score as t3

    tc = ctx.cfg["tasks"]["t3"]
    report = json.loads((ctx.subs / "t3_report.json").read_text(encoding="utf-8"))
    chosen = t3.variants(tc)[report["chosen_variant"]]
    ids = ctx.df("t3", "customers")[["msisdn", "product"]].rename(columns={"msisdn": "_id"})
    frame = t3.components(ctx, ids, tc)
    used = [c for c in frame.columns if c.startswith("C_") and any(w.get(c[2:], 0) > 0 for w in chosen["weights"].values())]
    out = frame[["_id", *used]].rename(columns={"_id": "msisdn"})
    out.to_parquet(ctx.subs / "t3_components.parquet", index=False)
    os.chmod(ctx.subs / "t3_components.parquet", 0o600)
    settings = {"weights": chosen["weights"], "lambda": chosen.get("lambda_worst", 0.25), "gamma": chosen.get("gamma", 1.0)}
    (ctx.subs / "t3_weights.json").write_text(json.dumps(settings), encoding="utf-8")


def main(tasks: list[str]) -> int:
    warnings.filterwarnings("ignore")
    config.WORK.mkdir(parents=True, exist_ok=True)
    os.chmod(config.WORK, 0o700)
    screen = logging.StreamHandler(sys.stdout)
    screen.setFormatter(Masked("  %(message)s"))
    keep = logging.FileHandler(config.WORK / "run.log", encoding="utf-8")
    keep.setFormatter(logging.Formatter("%(asctime)s %(message)s"))
    logging.basicConfig(level=logging.INFO, handlers=[screen, keep])
    for task in tasks:
        start = time.time()
        print(f"== {task}", flush=True)
        try:
            context = Context(task)
            importlib.import_module(f"cxpulse.competition.{MODULES[task]}").run(context)
            if task == "t3":
                export_components(context)
        except Exception as error:  # messages can quote data, so they are masked and cut
            (config.WORK / f"{task}-error.log").write_text(traceback.format_exc(), encoding="utf-8")
            where = [f"{os.path.basename(f.filename)}:{f.lineno}" for f in traceback.extract_tb(error.__traceback__)][-4:]
            first = mask(str(error)).split("\n")[0]
            if "onvert" in first:  # conversion errors quote the offending value
                first = re.sub(r"'[^']*'", "'…'", first)
            print(f"FAILED {task}: {type(error).__name__} at {' > '.join(where)}: {first[:200]}")
            return 1
        print(f"== {task} done in {time.time() - start:.0f}s", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:] or ["t1"]))
