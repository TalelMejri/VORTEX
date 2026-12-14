title: T1 · Churn dataset
order: 4.1
section: Competition
summary: The churn task files (train, test, sample submission, BSS history), where they are and how they're scored.

# T1 · Customer churn in October 2026

Files: `s3://odc-hackathon-tn-2026-assets/Data/competition/t1_churn/` (read them from your workspace like the rest of the data).

Predict, for each customer in `test.csv`, the probability that they **churn in October 2026**:
a mobile line inactive that month (`churn_mobile = 1`) or a Maxbox suspended that month (`churn_max = 1`).

## Files

| File | Rows | Content |
| --- | ---: | --- |
| `bss_history.csv` | 1,483,547 | Monthly BSS rows (same 47 columns as `bss/`). **Test customers stop in September**; train customers go to October. |
| `train.csv` | 111,307 | `msisdn, ligne_pdt, churn_oct`: train customers and their October answer |
| `test.csv` | 47,750 | `msisdn, ligne_pdt`: the customers to score |
| `sample_submission.csv` | 47,750 | `msisdn, score`: the format to upload, every test customer once |

You may join anything else in `Data/lot_teams/` (complaints, SmartCare, network KPIs through the customer's home `site`).
For test customers, records after 30 September are not available.

## Scoring

Average precision (PR-AUC) on the hidden October labels, 30 % public / 70 % private. Share of churners in train: 2.6%.
Churn is a **monthly event** and can be reversed: most churners are active again later, so past churn flags are useful features.

## Submit

Upload a CSV with every `msisdn` of `test.csv` and your score on your [Submissions](/team) page. Higher score = more likely to churn; any scale works, only the order matters.

```python
import pandas as pd
P = "s3://odc-hackathon-tn-2026-assets/Data/competition/t1_churn"
train = pd.read_csv(f"{P}/train.csv"); test = pd.read_csv(f"{P}/test.csv")
hist = pd.read_csv(f"{P}/bss_history.csv")
# ... build features per msisdn from hist (months up to 202609 for test customers) ...
test["score"] = model.predict_proba(X_test)[:, 1]
test[["msisdn", "score"]].to_csv("submission_t1.csv", index=False)
```
