# Model pipeline (T1, T2, T3)

Runs the team's three task scripts on the competition data, on the EC2 workspace. Nothing leaves the instance.

## What is the team's and what was rebuilt

| Part | Origin |
| --- | --- |
| `cxpulse/competition/t1_churn.py`, `t2_typology.py`, `t3_qoe_score.py` | The team's scripts, unchanged |
| `cxpulse/db.py`, `competition/common.py`, `features.py`, `models.py` | **Rebuilt**: the original package was not available |
| `config.py` (backtests, model settings, **T3 weights and thresholds**) | **Rebuilt**: chosen for this version |
| `prepare.py` (staged data, site quality, SmartCare usage notes) | **Rebuilt** stand-in for the original engine |

The scores are therefore **not** the ones of any earlier leaderboard submission. Review the T3 weights in
[`config.py`](config.py) before presenting the formula as the team's.

## Run

```bash
cd ~/vortex/backend
nohup bash pipeline/run.sh >~/vortex/pipeline.log 2>&1 &
tail -f ~/vortex/pipeline.log        # ends with PIPELINE COMPLETE
```

Results are written to `~/cxpulse/submissions/` (`t1_final.csv`, `t2_final.csv`, `t3_formula.csv`, their reports
and `t3_formula.md`), and the app is refreshed after each task. Finished steps are skipped on a second run;
`bash pipeline/run.sh --force` trains the models again.

Python 3.12 with the packages in [`requirements.txt`](requirements.txt) (the workspace's `~/.venvs/odc-hackathon`
has them). About 25 GB of free disk is needed for the staged data.

**Memory.** A 4 GB instance is not enough for the churn model on its own. Add temporary swap first:

```bash
sudo fallocate -l 6G /swapfile-vortex && sudo chmod 600 /swapfile-vortex
sudo mkswap /swapfile-vortex && sudo swapon /swapfile-vortex
# afterwards
sudo swapoff /swapfile-vortex && sudo rm /swapfile-vortex
```

## Rules the code follows

- Test customers' records after 30 September are not used by the churn model (`use_post_sept_smartcare` is off).
- T2 uses only information dated before each contact's `creation_date`.
- T3 is a written formula with no machine-learning model.
- The terminal shows totals and quality figures only; identifiers are masked. Full logs stay in `~/vortex/work/`.

Delete `~/vortex/raw`, `~/vortex/work`, `~/vortex/data` and `~/cxpulse/submissions` when the event ends.
