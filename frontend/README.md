# VORTEX · Telecom Network Intelligence

**See the Signal. Predict the Impact. Take Action.**

One web application joining churn prediction (T1), contact typology (T2) and QoE segmentation (T3)
for Customer Care, Network Operations and Marketing.

> The code builds two ways. The **demo** generates synthetic data in the browser. The **live app** runs on
> the team's EC2 workspace, computes on the competition data there and sends the browser only what a screen
> shows. VORTEX is a hackathon project, not an official Orange product.

## Live app on the EC2 workspace

| Field | Value |
| --- | --- |
| Instance name | _fill in_ |
| Instance ID | `i-0cf8d5e0ad597ed06` |
| Code folder | `/home/ec2-user/vortex/app` |
| Port | 8787, listening on the instance only |
| Data read from S3 | `s3://odc-hackathon-tn-2026-assets/Data/lot_teams/` (BSS, complaints, incidents, inventory, 2G and 4G daily KPIs) and `Data/competition/` |

**Requirements:** Node.js 20 or newer; Python with `duckdb` ([`server/requirements.txt`](server/requirements.txt); the
workspace's `~/.venvs/odc-hackathon` has it).

**Model results:** `t1_final.csv`, `t2_final.csv` and `t3_formula.csv` in `~/cxpulse/submissions/`. The
[model pipeline](pipeline/README.md) produces them on the instance: `nohup bash pipeline/run.sh >~/vortex/pipeline.log 2>&1 &`
(it also refreshes the app). Read its README: part of the code behind the scores was rebuilt.

```bash
cd ~/vortex/app
npm ci && npm run build:live        # only after changing the code
bash server/run.sh                  # fetches the files, prepares them (under a minute) and starts
bash server/run.sh --allow-missing  # test run without the results: the app says so on every screen
bash server/stop.sh
```

From your laptop: `ssh -L 8787:127.0.0.1:8787 odc-hackathon`, then open <http://localhost:8787>.

**Signing in.** The first start creates the account `vortex` and writes its password to
`~/vortex/initial-password.txt` (readable only by you: `cat` it on the instance). To choose your own:
`VORTEX_HOME=~/vortex node dist-server/main.js --set-password`, then run `server/run.sh` again.

**Security.** Every data call needs the session cookie (HttpOnly, SameSite=Strict, eight hours). The password
is kept as a salted scrypt hash, repeated failures lock sign-in for ten minutes, answers are never cached,
and the server listens on `127.0.0.1` only. Bulk exports are switched off. Delete `~/vortex/raw` and
`~/vortex/data` when the event ends.

## Run the demo

Requires Node.js 20.19 or newer.

```bash
npm ci
npm run dev                  # development, http://localhost:5173
npm run build                # production build in dist/
npm run preview              # serves the build, http://localhost:4173
```

Installation as an app (PWA) and offline use work on the production build, on `localhost` or HTTPS.

## Signing in to the demo

`/` is the public landing page and `/login` the sign-in page. Every other page needs a sign-in: opening one
sends you to `/login`, which brings you back to it afterwards. The demo account is already filled in
(`analyst@vortex.demo` / `demo2026`), so one click is enough.

This is a **demonstration gate, not security**: there is no authentication server, any well-formed e-mail
and a password of four characters or more are accepted, and nothing typed is checked, sent or stored.
Closing the tab signs out.

## Five-minute tour

1. **Landing page**: Tunisia as a 3D model. Drag to turn it, pick a governorate, **Open … on the map**, then
   **Sign in** to land there (or use the **Sign in** button for the overview).
2. **Morning briefing**: today's problem in two sentences, every figure a link. Below it, **Do these first**
   (start an action in one click) and **Where it hurts, in 3D**: switch between poor experience, churn risk and
   weak sites (with the forecast), click a governorate, download the table.
3. **Repair bench** (same page): tick sites to fix, watch customers turn green, copy the decision.
4. **Network weather** and the governorate tiles (same page): click a cell to open the map.
5. **Network map**: Tunisia → a governorate → a delegation → a site → a customer. Switch the forecast to
   **H+6 / H+12**, compare two zones, export the zone as CSV.
6. **Customer 360**: history, next likely contact reason, and the QoE factors adding up to the score.
7. **Action Center**: ranked customers, sites and segments, with the calculation behind each rank.
8. **AI Insights**: five prepared questions (no AI service is connected).
9. Switch to French or Arabic, and to light mode.

`Ctrl+K` searches pages, places, sites and customer tokens.

## How the repair bench calculates

For each affected customer (QoE below 65) on a selected site, every QoE parameter is lifted by the
site's health deficit (85 − current health), and the score is recomputed with the formula below.
Personal problems remain, so not everyone recovers. Churn: each QoE point recovered below 78 lowers the
churn log-odds by 0.085. This is a demonstration assumption, not a validated effect.
The same calculation gives the "recovered" count in the Action Center.
Source: [`src/services/repair.ts`](src/services/repair.ts).

## The QoE formula

`QoE = Σ wᵢ × nᵢ(xᵢ)`. Each parameter is mapped to 0–100 (80 at the "good" threshold, 50 at the "poor"
one, linear between) and multiplied by its weight. No machine-learning model. Weights are illustrative.

| Parameter | Weight | Good | Poor |
| --- | ---: | --- | --- |
| Download throughput | 18 % | ≥ 5 Mbit/s | < 4 Mbit/s |
| Latency (RTT) | 14 % | ≤ 60 ms | > 120 ms |
| Packet loss | 12 % | ≤ 0.5 % | > 2 % |
| Radio congestion | 12 % | ≤ 78 % | > 80 % |
| Call failures (mobile) | 10 % | ≤ 2 % | > 3 % |
| Call drops (mobile) | 10 % | ≤ 1.5 % | > 2 % |
| Upload throughput | 8 % | ≥ 1.2 Mbit/s | < 1 Mbit/s |
| TCP retransmissions | 8 % | ≤ 2 % | > 5 % |
| Network incidents (30 days) | 8 % | ≤ 1 h | > 6 h |

For Maxbox the two voice parameters do not apply and the weights are re-normalised. A customer without
experience data is "not evaluated" and gets no score. Classes: ≥ 90 excellent, 80–89 good,
65–79 degraded, 50–64 strongly degraded, < 50 critical; action below 65.

Source of truth: [`src/lib/score.ts`](src/lib/score.ts).

## Design system

| Concern | Where |
| --- | --- |
| Colours (brand, surfaces, text, status, chart, map, 3D model) | [`src/styles/tokens.css`](src/styles/tokens.css) |
| Meaning → colour (score bands, risk, severity, map share classes) | [`src/lib/palette.ts`](src/lib/palette.ts) |
| Type scale: 2xs 11 px, xs 12, body 13, sm 14, lead 15, then headings | [`src/styles/index.css`](src/styles/index.css) |
| Faces | Archivo (headings), Inter (interface), IBM Plex Mono (tokens), IBM Plex Sans Arabic, Caveat / Aref Ruqaa (pen notes) |
| Shape | Square corners (1–2 px), hairline rules, one pop-up shadow |

Data colours follow the official score grid everywhere (≥ 90, 80–89, 65–79, 50–64, < 50), so a number
never changes colour between the map, the weather table and the customer sheet. Orange is brand and
interaction; status is always colour plus text or shape.

## Limitations

- **Live app:** it covers the churn-file customers (test and training) whose home site is in the inventory
  with coordinates. Training customers carry out-of-fold churn scores; only they have T3 experience scores,
  because T3 and the T1 test set do not overlap. Churn scores are shown as ranks, not probabilities (top 5 % high, next 15 % medium).
  There is no forecast, repair simulation or expected impact, because nothing measured supports them. The QoE
  breakdown shows the T3 formula component by component. Customer and contact lists show 500 rows; search reaches any token.
- **Demo:** its sign-in is a gate, not security, and all its data is synthetic.
- **AI Insights** answers five prepared questions; no AI service is connected.
- **Churn effects** (repair bench, expected impact) are stated assumptions, not model results.
- Tested in Microsoft Edge only; not on physical phones, Safari or Firefox.
- French and Arabic text has not been reviewed by a native speaker.

## How it is built

React 19, TypeScript (strict), Vite, Tailwind CSS, Radix UI, TanStack Query, Zustand, i18next
(EN / FR / AR with right-to-left), ECharts, MapLibre GL, React Three Fiber, vite-plugin-pwa.

```
src/
  app/          router (lazy routes) and providers
  components/   ui, layout, charts, maps, three, shared
  features/     one folder per page
  services/     typed interfaces and their mock implementations
  mocks/        one seeded generator for the whole demo world
  types/        Zod schemas: the data contract
  locales/      en, fr, ar (and live/: the wording that differs on real data)
server/         etl.py (data preparation), main.ts (API, sign-in, web app), load.ts, auth.ts
pipeline/       the T1, T2 and T3 scripts and what they need
```

**Demo and live.** Components read data only through [`src/hooks/queries.ts`](src/hooks/queries.ts). The demo
runs the calculations in [`src/services/`](src/services/) in the browser; the live app calls the server, which
runs those same calculations on the prepared tables. [`src/lib/mode.ts`](src/lib/mode.ts) marks the differences.

**Map data.** Governorate and delegation boundaries come from geoBoundaries (gbOpen),
© OpenStreetMap contributors, ODbL. No tile server is used, so the map works offline. To regenerate:
`npm run geo -- <folder with ADM1.geojson and ADM2.geojson>`.

## Checks

```bash
npm run typecheck && npm run lint && npm test
# live app, on made-up files of the same shape (no real data needed):
python server/fixtures.py /tmp/fx && VORTEX_RAW=/tmp/fx/raw VORTEX_DATA=/tmp/fx/data VORTEX_PREDICTIONS=/tmp/fx/predictions python server/etl.py
npm run build:live && VORTEX_HOME=/tmp/fx VORTEX_DATA=/tmp/fx/data VORTEX_WEB=dist-live node dist-server/main.js
VX_PASSWORD=... node server/live-test.mjs   # in a second terminal
npm run build && npm run preview          # keep running, then in a second terminal:
npm run screenshots                       # every page: 7 size/language/theme combinations
node scripts/interactions.mjs             # every control, error recovery and offline reload
node scripts/audit.mjs                    # accessibility (axe), dead controls, 320 px / landscape / 1920
```

The browser scripts use the installed Microsoft Edge.
