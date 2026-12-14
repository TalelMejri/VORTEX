title: The data
order: 2
section: Data
summary: What's in your copy of the data (Data/lot_teams), how the files connect, and how to read them without downloading.

# The data

Your data is in `s3://odc-hackathon-tn-2026-assets/Data/lot_teams/` (region `eu-north-1`), readable from your workspace.
The files of each challenge are in `Data/competition/` (see [Tasks and submissions](/docs/tasks)).
The data is **pseudonymised**: customers (`MSI_…`), points of sale (`PDV_…`), sites and cells (`Zxx_####…`) are tokens,
and amounts are multiplied by a secret factor.

## Files

| Folder | Content | One row = | Period |
| --- | --- | --- | --- |
| `bss/` | Mobile and Maxbox customers: profile, usage, revenue, offer, status, churn flags | customer × month | Jan → **Oct** 2026 |
| `reclamations/` | Customer contacts: date, CRM month, flags, typology (**no text**) | one contact | to 30 Nov 2026 |
| `smartcare/` | Voice calls 2G / 3G: cells, access type, failures, drops, device | one call | 12/11 → 09/12 |
| `smartcare_userplane/` | Data sessions: throughput, RTT, retransmissions, browsing, video, VoIP (`.csv.gz`, one file per day) | one session | 22/11 → 10/12 |
| `kpi_radio/` | Daily radio KPIs, 2G / 3G / 4G / 5G | cell × day | 2026 |
| `kpi_radio_hourly/` | Hourly 4G / 5G KPIs with degradation labels (`.csv.gz`) | cell × hour | Aug → Nov 2026 |
| `incidents/` | Network incidents and the sites they hit | incident (× site) | 2026 |
| `inventaire/` | Sites and cells: band, azimuth, coordinates (rounded to ~1 km), governorate, town | site / cell | snapshot 11/12 |

Column meanings and KPI thresholds: see [the dictionary](/docs/dictionnaire).

## How the files connect

* **Customer** (`msisdn`): BSS ↔ complaints ↔ SmartCare voice and data ↔ the challenge files.
* **Contact** (`contact_id`, `K…`): complaints ↔ T2.
* **Cell** (`cell`, `cell_name`, `initial_cell`…): KPIs ↔ inventory ↔ SmartCare.
* **Site** (`site_code` = the first 8 characters of a cell or node name, e.g. `Z02_0003`): BSS home `site` ↔ inventory ↔ incidents ↔ KPIs.
  The inventory gives each site's `latitude`, `longitude`, `gouvernorat` and `ville`: that is what you put on a map.

## Read this before modelling

* **Churn is a monthly 0/1 event and can be reversed.** Mobile (`churn_mobile = 1`): the line was **inactive** that month,
  even if the contract is still active. Maxbox (`churn_max = 1`): the box was **suspended** (or deactivated) that month.
* **`contract_status`**: `a` active, `s` suspended, `d` deactivated (final). Usual paths: a → s → a, or a → s → d.
* **Amounts are masked**: use ranks and ratios. Maxbox revenue columns are 0 (billing not in this extract).
* **Complaints have no text.** The typology is empty where it is the answer to T2 (its test customers) and for November contacts.
* **Data sessions:** `dl_delay_ms` is **not** latency (median ≈ 11 s); use `dl_rtt_us` / 1000 for milliseconds.

## Read without downloading

The lot is over 20 GB. Stream it instead of copying it:

```python
import pandas as pd
B = "s3://odc-hackathon-tn-2026-assets/Data/lot_teams"
# small files: read directly (pip install s3fs once)
sites = pd.read_csv(f"{B}/inventaire/inventaire_sites.csv")
# big files: read in chunks and keep only what you need
for chunk in pd.read_csv(f"{B}/kpi_radio/kpi_radio_4g_daily.csv", chunksize=500_000,
                         usecols=["date", "cell", "dl_user_thr_mbps", "dl_prb_load_pct"]):
    ...
# gzipped files work the same way
hourly = pd.read_csv(f"{B}/kpi_radio_hourly/kpi_4g_hourly_2026-11.csv.gz", nrows=1_000_000)
```

DuckDB can also query the CSV files in place (`INSTALL httpfs; LOAD httpfs;`).

## Known limits

* BSS lists the customers present in **April 2026**: later arrivals are missing; status `d` appears from May.
* Hourly KPIs: June and July are missing.
* Session data: some days are partial or missing (27-29/11 for mobile); Maxbox covers 01/12 and 03 → 08/12 only.
* Values out of range were emptied during cleaning: an empty cell means missing.
