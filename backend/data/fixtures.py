"""Made-up files with the same names and columns as the team's data, to test the app without it.

    python fixtures.py <folder>     writes <folder>/raw and <folder>/predictions
"""
from __future__ import annotations

import csv
import gzip
import json
import random
import sys
from datetime import date, datetime, timedelta
from pathlib import Path

HERE = Path(__file__).resolve().parent
rng = random.Random(7)


def write(path: Path, header: list[str], records) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", newline="", encoding="utf-8") as handle:
        out = csv.writer(handle)
        out.writerow(header)
        out.writerows(records)


def sessions(raw: Path, customers, sites, home) -> None:
    """A few voice calls and data sessions per customer, worse on weak sites."""
    weak = {s["code"] for s in sites if s["bad"]}
    calls, days = [], {("mobile", "2026-11-25"): [], ("mobile", "2026-12-02"): [], ("maxbox", "2026-12-01"): [], ("maxbox", "2026-12-05"): []}
    for token, product in customers:
        cell = f"{home[token]}_C01_001_f1"
        bad = home[token] in weak
        for (kind, day), rows_ in days.items():
            if kind != product or rng.random() < 0.25:
                continue
            for _ in range(8):
                xdr = rng.choice(["WEB", "WEB", "WEB", "IM", "STREAMING"])
                ok = "Success" if rng.random() > (0.2 if bad else 0.02) else "Failure"
                rows_.append([f"{day} {rng.randint(0, 23):02d}:{rng.randint(0, 59):02d}:00.000", token, cell, xdr, ok if xdr == "WEB" else "", "",
                              ok if xdr == "STREAMING" else "", rng.randint(1500, 4500) if bad else rng.randint(6000, 30000), rng.randint(90000, 300000) if bad else rng.randint(20000, 90000),
                              round(rng.uniform(1, 6) if bad else rng.uniform(0, 1), 2), rng.randint(500, 9000) if xdr == "STREAMING" else "", rng.randint(0, 2 if bad else 0) if xdr == "STREAMING" else "",
                              0 if xdr == "STREAMING" else "", rng.randint(100, 5000) if xdr == "IM" else "", rng.randint(10, 9000), rng.randint(1, 900)])
        if product == "mobile":
            for _ in range(8):
                status = "failure" if rng.random() < (0.15 if bad else 0.01) else rng.choice(["success"] * 9 + ["user_failure"])
                calls.append(["MO", token, f"2026-11-{rng.randint(12, 30):02d} {rng.randint(0, 23):02d}:10:00.000", "voice", status, "normal", cell,
                              rng.randint(2000, 20000), 1500 if bad and rng.random() < 0.1 else "", ""])
    write(raw / "lot_teams/smartcare/smartcare_voix_cdr.csv",
          ["direction", "msisdn", "start_time", "service_type", "connection_status", "cdr_status", "initial_cell", "alerting_time_ms", "wireless_drop_time_ms", "wireless_drop_cause"], calls)
    header = ["start_time", "msisdn", "cell", "xdr_type", "page_browsing_status", "page_response_status", "streaming_success", "dl_thr_kbps", "dl_rtt_us",
              "dl_packet_loss_pct", "initial_buffer_delay_ms", "stall_count", "low_def_duration_ms", "interactive_delay_ms", "dl_traffic_kb", "ul_traffic_kb"]
    for (kind, day), rows_ in days.items():
        path = raw / f"lot_teams/smartcare_userplane/{kind}/up_{kind}_{day}.csv.gz"
        path.parent.mkdir(parents=True, exist_ok=True)
        with gzip.open(path, "wt", newline="", encoding="utf-8") as handle:
            out = csv.writer(handle)
            out.writerow(header)
            out.writerows(rows_)


def main(root: Path) -> None:
    raw, predictions = root / "raw", root / "predictions"
    geo = HERE / "geo"
    delegations = json.loads((geo / "delegations.json").read_text(encoding="utf-8"))["features"]
    names = {"ben-arous": "Ben Arous", "kef": "Le Kef", "sidi-bouzid": "Sidi Bouzid"}

    sites = []
    for i, feature in enumerate(delegations):
        geometry = feature["geometry"]
        ring = geometry["coordinates"][0] if geometry["type"] == "Polygon" else geometry["coordinates"][0][0]
        lon = sum(p[0] for p in ring) / len(ring)
        lat = sum(p[1] for p in ring) / len(ring)
        gov = feature["properties"]["gov"]
        sites.append({"code": f"Z{i % 90 + 1:02d}_{i + 1:04d}", "lat": round(lat, 3), "lon": round(lon, 3), "gov": names.get(gov, gov.title()), "bad": rng.random() < (0.7 if gov == "kasserine" else 0.12)})
    write(raw / "lot_teams/inventaire/inventaire_sites.csv",
          ["site_code", "latitude", "longitude", "gouvernorat", "ville", "cellules_2g", "cellules_3g", "cellules_4g", "cellules_5g", "technos", "bandes", "noms_noeuds"],
          [[s["code"], s["lat"], s["lon"], s["gov"], "ville", 3, 3, 6, rng.choice([0, 0, 0, 3]), "", "", ""] for s in sites])

    last = date(2026, 12, 10)
    four, two = [], []
    for s in sites:
        for d in range(90):
            day = last - timedelta(days=d)
            worse = s["bad"]
            values = {"dl_user_thr_mbps": rng.uniform(2, 4.5) if worse else rng.uniform(8, 30), "ul_user_thr_mbps": rng.uniform(0.7, 1.1) if worse else rng.uniform(2, 6),
                      "dl_prb_load_pct": rng.uniform(79, 95) if worse else rng.uniform(20, 65), "ul_interference_dbm": rng.uniform(-112, -103),
                      "dl_radio_delay_ms": rng.uniform(195, 260) if worse else rng.uniform(60, 160), "avg_cqi": rng.uniform(6, 7.4) if worse else rng.uniform(8, 12),
                      "erab_sr_pct": rng.uniform(95, 97.5) if worse else rng.uniform(98.5, 100), "drop_rate_pct": rng.uniform(1.6, 3) if worse else rng.uniform(0.1, 1)}
            four.append([day, f"{s['code']}_C01_001_f1", *[round(v, 3) for v in values.values()]])
            if d < 28:
                two.append([day, f"{s['code']}_C01_001_1", round(rng.uniform(96, 99.9), 2), round(rng.uniform(0.2, 2.5), 2)])
    write(raw / "lot_teams/kpi_radio/kpi_radio_4g_daily.csv",
          ["date", "cell", "dl_user_thr_mbps", "ul_user_thr_mbps", "dl_prb_load_pct", "ul_interference_dbm", "dl_radio_delay_ms", "avg_cqi", "erab_sr_pct", "drop_rate_pct"], four)
    write(raw / "lot_teams/kpi_radio/kpi_radio_2g_daily.csv", ["date", "cell", "cssr_speech_pct", "drop_rate_speech_pct"], two)

    incidents, links = [], []
    for i in range(600):
        start = datetime(2026, 12, 11) - timedelta(minutes=rng.randint(30, 200 * 24 * 60))
        running = i < 14
        if running:
            start = datetime(2026, 12, 11) - timedelta(minutes=rng.randint(30, 600))
        key = f"INC{i:05d}"
        incidents.append([key, "text", rng.choice(["site", "site", "service"]), start.strftime("%Y-%m-%d %H:%M:%S"), "", rng.randint(20, 900), int(running), 1, "", "", "", 1, 1, 2, 0, 0,
                          rng.choice(["Env Tech", "Radio", "Transmission FH", "Conditions météo", "IP"]), "", "", "", rng.choice(["Mineur", "Mineur", "Majeur", "Critique"]), rng.choice(["", "", "Jaune", "Rouge"])])
        links.append([key, rng.choice(sites)["code"], start.strftime("%Y-%m-%d %H:%M:%S"), (start + timedelta(minutes=rng.randint(20, 900))).strftime("%Y-%m-%d %H:%M:%S")])
    write(raw / "lot_teams/incidents/incidents_2026.csv",
          ["incident_id", "toc", "type", "date_debut", "date_fin", "duree_min", "en_cours", "nb_sites", "perimetre_service", "zones", "services", "cellules_2g", "cellules_3g", "cellules_4g", "cellules_tdd",
           "cellules_5g", "famille", "sous_famille", "cause", "action", "criticite", "crise"], incidents)
    write(raw / "lot_teams/incidents/incidents_sites_2026.csv", ["incident_id", "site_code", "date_debut", "date_fin"], links)

    bss_header = ["month", "msisdn", "life_time", "offer_name", "type_offre", "ligne_pdt", "prgname", "contract_status", "churn_max", "churn_mobile", "localisation", "site",
                  "usage_voix", "total_usage_data", "revenu_total"]
    bss = {"mobile": [], "maxbox": []}
    customers, contacts, t2_test, t1, t3, t2 = [], {"mobile": [], "maxbox": []}, [], [], [], []
    for i in range(6000):
        token = f"MSI_FIXTURE{i:06d}"
        product = "maxbox" if rng.random() < 0.4 else "mobile"
        site = rng.choice(sites)
        tenure = rng.randint(1, 90)
        offer = "Box 5G" if product == "maxbox" else rng.choice(["Offer A", "Offer B", "Offer C", "Offer D"])
        kind = "HYBRIDE" if product == "maxbox" else rng.choice(["PREPAYE", "PREPAYE", "HYBRIDE", "POSTPAYE"])
        group = rng.choice(["Grand public"] * 8 + ["Pro", "Entreprise"])
        risk = rng.random() ** 3 + (0.3 if site["bad"] else 0)
        for month in range(1, 11):
            down = int(rng.random() < risk * 0.04)
            bss[product].append([f"2026{month:02d}", token, tenure, offer, kind, "FWA 5G" if product == "maxbox" else "Mobile", group, "a",
                                 down if product == "maxbox" else 0, down if product == "mobile" else 0, site["gov"], site["code"],
                                 0 if product == "maxbox" else rng.randint(0, 900), 0 if down else rng.randint(10_000, 90_000_000), 0 if product == "maxbox" else rng.randint(1, 100)])
        customers.append([token, product])
        if i % 3:
            t1.append([token, round(min(1.0, risk), 5)])
        if rng.random() < 0.93:
            t3.append([token, round(max(0, min(100, rng.gauss(48 if site["bad"] else 84, 12))), 2)])
        if rng.random() < 0.22:
            for _ in range(rng.randint(1, 3)):
                key = f"K{len(contacts['mobile']) + len(contacts['maxbox']) + len(t2_test):07d}"
                when = (datetime(2026, 12, 9) - timedelta(minutes=rng.randint(0, 200 * 24 * 60))).strftime("%Y-%m-%d %H:%M:%S")
                code = rng.choice(["RET632", "RET632", "RET634", "REC541", "REC550", "RES761"])
                if rng.random() < 0.2:
                    t2_test.append([key, token, when, "", "", "", product])
                    t2.append([key, code])
                else:
                    contacts[product].append([key, token, when, "", "", "", f"{code}-label", ""])

    for p, records in bss.items():
        write(raw / f"lot_teams/bss/bss_{p}_2026.csv", bss_header, records)
        write(raw / f"lot_teams/reclamations/reclamations_{p}_2026.csv", ["contact_id", "msisdn", "creation_date", "mois_crm", "plusieurs_lignes", "site_mentionne", "typologie", "type_reclamation"], contacts[p])
    ligne = {"mobile": "Mobile", "maxbox": "FWA 5G"}
    train = [c for i, c in enumerate(customers) if i % 3 == 0]
    test = [c for i, c in enumerate(customers) if i % 3]
    held = {c[0] for c in test}
    every = bss["mobile"] + bss["maxbox"]
    october = {r[1]: int(r[8] or r[9]) for r in every if r[0] == "202610"}
    write(raw / "competition/t1_churn/test.csv", ["msisdn", "ligne_pdt"], [[c[0], ligne[c[1]]] for c in test])
    write(raw / "competition/t1_churn/train.csv", ["msisdn", "ligne_pdt", "churn_oct"], [[c[0], ligne[c[1]], october[c[0]]] for c in train])
    write(raw / "competition/t1_churn/sample_submission.csv", ["msisdn", "score"], [[c[0], 0] for c in test])
    # test customers' history stops in September
    write(raw / "competition/t1_churn/bss_history.csv", bss_header, [r for r in every if r[1] not in held or r[0] <= "202609"])
    product = dict(customers)
    t2_train = [[r[0], r[1], r[2], r[2][:4] + r[2][5:7], 0, "", product[r[1]], r[6], "technique"] for rows_ in contacts.values() for r in rows_ if r[1] not in held]
    header = ["contact_id", "msisdn", "creation_date", "mois_crm", "plusieurs_lignes", "site_mentionne", "product"]
    write(raw / "competition/t2_typology/train.csv", header + ["typologie", "type_reclamation"], t2_train)
    write(raw / "competition/t2_typology/sample_submission.csv", ["contact_id", "typologie"], [[r[0], "RET632"] for r in t2_test])
    write(raw / "competition/t3_segmentation/sample_submission.csv", ["msisdn", "score"], [[c[0], 50] for c in customers])
    sessions(raw, customers, sites, {r[1]: r[11] for r in every})
    write(raw / "competition/t2_typology/test.csv", ["contact_id", "msisdn", "creation_date", "mois_crm", "plusieurs_lignes", "site_mentionne", "product"], t2_test)

    write(raw / "competition/t2_typology/typologies.csv", ["code", "libelle"],
          [["RET632", "Echec de connexion"], ["RET634", "Lenteur"], ["REC541", "Perte de solde"], ["REC550", "Facturation"], ["RES761", "Autre motif"]])
    write(raw / "competition/t3_segmentation/customers.csv", ["msisdn", "product"], customers)
    write(predictions / "t1_final.csv", ["msisdn", "score"], t1)
    write(predictions / "t2_final.csv", ["contact_id", "typologie"], t2)
    write(predictions / "t3_formula.csv", ["msisdn", "score"], t3)
    print(f"fixtures written to {root}")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
