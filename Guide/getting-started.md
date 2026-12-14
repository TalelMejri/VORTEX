title: Getting started
order: 1
section: Start here
summary: Sign in to AWS, launch your workspace, connect from your laptop and VS Code.

# Getting started

## 1. Sign in to AWS

1. Find the AWS IAM Identity Center e-mail in your team inbox (check spam) and set your portal password. The link expires after one hour.
2. Sign in at the [AWS access portal](https://d-c3675118da.awsapps.com/start) with your team e-mail. Open **Accounts → your team → HackathonStudent**.

## 2. Launch your workspace

1. In **Europe (Stockholm)**, open **Service Catalog → Products → Orange AI Hackathon - Workspace → Launch product**.
2. Choose the latest version, **Ubuntu 24.04** or **Amazon Linux 2023**, an instance type and a disk size (100 GB is plenty).
3. Wait until **Provisioned products** shows **Available**. **Outputs** gives your instance ID.

The workspace has Python, Jupyter and the data tools in `~/.venvs/odc-hackathon`, internet access for `pip install`, and read access to the competition data.

## 3. Connect from your laptop (one command)

**Windows**, in PowerShell:

```powershell
irm https://raw.githubusercontent.com/chater-marzougui/odc-hackathon-setup/main/setup.ps1 | iex
```

**macOS / Linux**, in Terminal:

```sh
curl -fsSL https://raw.githubusercontent.com/chater-marzougui/odc-hackathon-setup/main/setup.sh | bash
```

Sign in in the browser when asked, choose **Allow access**, pick your workspace. When it says **All set!**, connect with `ssh odc-hackathon`.

**VS Code:** install **Remote - SSH**, set **Remote.SSH: Local Server Download** to `always`, then **Ctrl+Shift+P → Remote-SSH: Connect to Host… → odc-hackathon**.

| Problem | Fix |
| --- | --- |
| AWS sign-in expired | `aws sso login --profile odc-hackathon` |
| New workspace launched | run the setup command again |
| `lightgbm` won't import | `sudo apt-get install -y libgomp1` |

## 4. Save money at night

Your workspace keeps running (and costing) until you stop it: **EC2 → Instances → your instance → Instance state → Stop**. **Start** it again in the morning: it keeps its ID and your files, and `ssh odc-hackathon` keeps working.

## 5. Next

* Read [The data](/docs/data) and the [dictionary](/docs/dictionnaire), then [Tasks and submissions](/docs/tasks).
* Download **Orange AI Hackathon 2026 - Challenges.pdf** (Docs → Downloads): the four challenges, the rules and a checklist for your first hour.
* Your data is in `Data/lot_teams/`, the challenge files in `Data/competition/`.
