# VORTEX backend

The data side of VORTEX, the T4 web app: the three models (churn, contact typology, experience score), the data
preparation and a signed-in JSON API. It runs on the team's EC2 workspace. The web screens are a separate program
that only calls this API; no page is served from here and no data leaves the workspace to be stored elsewhere.

VORTEX is a hackathon project, not an official Orange product.

## Where it is

| Field | Value |
| --- | --- |
| Instance name | _fill in_ |
| Instance ID | `i-0cf8d5e0ad597ed06` |
| Code folder | `/home/ec2-user/vortex/backend` |
| Port | 8787, listening on the instance only (`127.0.0.1`) |
| Data read from S3 | `s3://odc-hackathon-tn-2026-assets/Data/competition/` and `Data/lot_teams/` (inventory, incidents, BSS, complaints, 2G and 4G daily KPIs; the pipeline also reads SmartCare voice and user-plane) |

## Requirements

- Node.js 20 or newer. The built server (`dist/main.js`) needs no installed package.
- Python 3.12 with [`pipeline/requirements.txt`](pipeline/requirements.txt). The workspace's
  `~/.venvs/odc-hackathon` already has them.
- AWS CLI with read access to the bucket (preinstalled on the workspace).

## Run

```bash
cd ~/vortex/backend
bash run.sh        # fetches the files (first time), prepares them, starts the API on port 8787
bash stop.sh       # stops it
```

`run.sh` needs `t1_final.csv`, `t2_final.csv` and `t3_formula.csv` in `~/cxpulse/submissions/`.
`bash run.sh --allow-missing` starts without them and says so on every screen.

To produce those files (the whole model chain), see [`pipeline/README.md`](pipeline/README.md):

```bash
nohup bash pipeline/run.sh >~/vortex/pipeline.log 2>&1 &
```

After changing the TypeScript: `npm ci && npm run build`.

## Signing in

The first start creates the account `vortex` and writes its password to `~/vortex/initial-password.txt`, readable
only by the instance user. To choose your own: `VORTEX_HOME=~/vortex node dist/main.js --set-password`, then
`bash run.sh`.

## Using the API from a laptop

```bash
ssh -L 8787:127.0.0.1:8787 <your-instance>     # keep this terminal open
```

The frontend's development server then passes `/api` to `http://127.0.0.1:8787`.

| Call | What it does |
| --- | --- |
| `GET /api/health` | Is the server up (the only call without a session) |
| `POST /api/login` `{username, password}` · `POST /api/logout` | Session cookie |
| `GET /api/session` · `GET /api/reference` | Who is signed in; data date, typology labels, T3 weights |
| `GET` / `PUT /api/workflow` | Action statuses and read notifications |
| `POST /api/rpc` `{service, method, args}` | Everything a screen shows |

`rpc` accepts only the listed methods: `network.getSites`, `getRegions`, `getScope`, `getIncidents`;
`customer.list`, `getProfile`, `search`; `churn.getOverview`; `typology.getOverview`, `listContacts`;
`qoe.getOverview`; `overview.get`; `actions.getRecommendations`; `insights.answer`; `notifications.list`.

## Security and data rules

- Every data call needs the session cookie (HttpOnly, SameSite=Strict, eight hours). The password is stored as a
  salted scrypt hash; repeated failures lock sign-in for ten minutes; a post from another origin is refused.
- Answers carry `no-store`. Customer and contact lists stop at 500 rows and there is no export call.
- Customers, sites and cells appear only as their tokens. The terminal and logs show counts and timings, never records.
- Delete `~/vortex` and `~/cxpulse/submissions` when the event ends.

## Model quality

| Task | Measure | Result | Reference point |
| --- | --- | --- | --- |
| T1 churn | PR-AUC, cross-validation on October | 0.47 | 0.026 for a random order |
| T2 typology | weighted F1, cross-validation | 0.37 | 0.12 for always the most common code |
| T3 experience score | correlation with October churn on 634 matched pairs | 0.74 | written formula, no model |

Part of the T3 result comes from its activity components (use in November, regular use), which fall naturally when a
customer is leaving. Some of the code behind these scores was rebuilt: see [`pipeline/README.md`](pipeline/README.md).

## What the numbers mean

- **Churn scores are ranks, not probabilities.** High = top 5 %, medium = next 15 %.
- **Likely next contact reason** is a counted rule, not a model: the customer's most frequent recorded code, or else
  the most frequent one among customers with the same product and home-site condition. Each answer carries its counts
  and the result of the same rule on hidden past contacts.
- **Coverage:** customers of the churn files whose home site has coordinates in the inventory. Scores of training
  customers are out-of-fold. Only they have experience scores, because the T3 and T1 test lists do not overlap.
- There is no forecast and no expected impact, because nothing measured supports them.

## Layout

```
data/         etl.py (raw files → compact tables), geo/, fixtures.py (made-up files for tests)
pipeline/     T1, T2, T3 scripts, config and requirements
src/api/      HTTP server, sign-in, loading
src/calc/     every figure the screens show
src/contract/ types shared with the frontend (kept identical there; a frontend test checks it)
```

## Test without real data

```bash
python data/fixtures.py /tmp/fx
VORTEX_RAW=/tmp/fx/raw VORTEX_DATA=/tmp/fx/data VORTEX_WORK=/tmp/fx/work VORTEX_PREDICTIONS=/tmp/fx/predictions python data/etl.py
npm ci && npm run build && VORTEX_HOME=/tmp/fx VORTEX_DATA=/tmp/fx/data PORT=8788 node dist/main.js
```
