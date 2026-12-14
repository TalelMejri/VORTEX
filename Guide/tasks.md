title: Tasks and submissions
order: 4
section: Competition
summary: The three scored challenges and the web app (T4), the file format for each, how scoring and the leaderboard work.

# Tasks and submissions

Three challenges are scored on this site. T1 and T2 make the overall ranking; T3 (segmentation) is scored here and
judged by the jury. T4, the web app, and the pitch are judged by the jury.

| Challenge | What you submit | Metric |
| --- | --- | --- |
| **T1 · Churn** | For each test customer, the risk of churning in **October** (mobile line inactive, Maxbox suspended) | Average precision (PR-AUC) |
| **T2 · Typology** | The CRM typology code of each test contact, mobile and Maxbox (e.g. `RET632`), **without text** | Weighted F1 over typology codes |
| **T3 · Segmentation (QoE score)** | A QoE score from 0 to 100 per customer, from an **explainable formula** (no ML model) | Linear (Pearson) and non-linear (Spearman) correlation with November churn, side by side |
| **T4 · Web app** | A Google Drive link (demo video + README) and the EC2 instances holding the final code: see [Web app](/docs/web-app) | Jury, live demo |

## File formats

Each submission is a CSV file with a header line, UTF-8, comma-separated. Download the sample file for each task on your [Submissions](/team) page and keep its ids.

**T1**: one row per test customer, a score (higher = more likely to churn):

```
msisdn,score
MSI_2ZST6SDBUIEEOFXSSN5736G3EWJ6M6BOOYUSC,0.83
```

**T2**: one row per test contact, its typology code (the full typology is accepted, only the code before `-` counts):

```
contact_id,typologie
K012345,RET632
```

**T3**: one row per customer of `customers.csv`, a score between 0 and 100 (low = bad experience):

```
msisdn,score
MSI_2ZST6SDBUIEEOFXSSN5736G3EWJ6M6BOOYUSC,72.5
```

## Leaderboards

* **Public / private:** each score is computed on 30 % of the hidden answers (public, shown live) and 70 % (private, revealed at the end).
  The final ranking uses the private part of the submission you **select** on your Submissions page (else your best public one).
* **Limit:** 5 submissions per task per day (shown on your Submissions page).
* **Overall:** per task, the first team gets 100 points down to 100 ÷ n for the last scored team; the overall score is the mean of T1 and T2.
  T3 is presented to the jury with its two measures and your formula.
