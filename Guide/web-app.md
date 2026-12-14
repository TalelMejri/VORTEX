title: T4 · Web app: the 3 challenges together
order: 4.8
section: Competition
summary: The product: one web app combining churn, typology and QoE with maps; sent as a Drive link (demo video + README) with the EC2 instances holding the code.

# T4 · Web app: the 3 challenges together

Your product is **one web app** that brings the three challenges together for Orange's teams (customer care, network,
marketing). The jury sees it live and reads your code.

## What it should show

* **A map** of the sites and governorates: `inventaire/inventaire_sites.csv` gives each site's `latitude`, `longitude`
  (rounded to about 1 km), `gouvernorat` and `ville`; the BSS gives each customer's home `site` and `localisation`.
  Colour it with what you computed: churn risk (T1), contact typologies (T2), QoE scores (T3), incidents, radio KPIs.
* **A customer view**: for one customer token, the churn risk, the likely reason for the next contact, the QoE score and
  the parameters that drive it.
* **Actions**: who to call first, which sites to fix first, which segment to target, with the numbers behind each choice.
* **Your AI agent** (optional, inside the app): it answers with computed numbers and their source, never invented ones.

Any stack is fine (Streamlit, Dash, Flask/FastAPI + a JS map such as Leaflet or MapLibre, React, …).
Show tokens (`MSI_…`, `Z02_0003`), never try to re-identify anyone.

## What to send

On **Submissions → T4 · Web app**, send a **Google Drive link** to a folder shared with **anyone with the link** (viewer),
and list the **EC2 instances** that hold your final code (one per line: name and ID, e.g. `team-app, i-0123456789abcdef0`).
You can send a new link as often as you like; the **latest** one is the one the jury and the code extraction use.

The Drive folder must contain:

1. **A demo video** of the web interface (3 to 5 minutes): the map, a customer view, the actions, your agent if you have one.
2. **A `README`** with:
   * **each EC2 instance that holds the final code**: its name, its ID (`i-…`) and the **folder** of the code on it
     (e.g. `/home/ubuntu/cx-app`);
   * the **instructions to spin up the project**: what to install (`requirements.txt`, `package.json`…), the commands
     to start each part, the port, and where it reads the data (S3 paths).

**We copy the code from these instances automatically** at the end of the event. Keep the instances (stopped is fine),
don't terminate them, and keep the final code in the folder named in the README. Leave dependencies out of that folder
when you can (`node_modules`, `venv`…): we rebuild them from your instructions.
