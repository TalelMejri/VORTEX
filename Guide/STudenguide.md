Get started with the Orange AI Hackathon 2026
Use your team’s AWS account in Europe (Stockholm). You’ll launch a V5 workspace, connect from your browser or laptop, and analyze the competition data directly from S3 on EC2.

1. Activate your AWS sign-in
Open your team inbox and look for an AWS IAM Identity Center email with password setup or reset instructions. Check spam or junk too.
The link in this email is only for setting up or resetting your AWS access portal password. Check the email for the expiration time.
Bookmark the Orange AI Hackathon AWS access portal and use it every time you sign in. When asked for a Username, enter your registered team email address, including the +2026 suffix if the organizers assigned you one, and use the portal password you set. After signing in, open Accounts and select HackathonStudent under your team’s account. Do not use the AWS root sign-in or request a root password reset.
If the setup email is missing, the link has expired, or your team account is missing from the portal, contact the hackathon organizers.

You do not need to copy or save anything under Access keys for the hackathon. Sign in through the portal to use the AWS console.

<!-- Guide production reference: guide-assets/aws-sign-in/README.md -->

2. Launch your workspace
In Europe (Stockholm), open Service Catalog → Products → Orange AI Hackathon - Workspace → Launch product.
Enter a unique name and select v5. Choose Amazon Linux 2023 or Ubuntu 24.04 LTS, then choose a CPU Instance type and a Workspace disk size. Start with t3.medium if you are unsure which instance to pick. The default is 50 GiB, and you can choose 100 GiB or 150 GiB for more working space. Select Launch product.
Open Provisioned products and wait for your workspace to show Available. Outputs shows the operating system, instance type, Availability Zone, instance ID, SSH endpoint ID, and SSH username. You can also find its status under EC2 → Instances. An error mentioning ListProvisionedProductPlans can appear on the product details page while the launch still completes. Check the product status before trying again.
Version 5 includes Git, Node.js, npm, a Python 3.12 notebook kernel, the remote Python and Jupyter extensions, and the competition analysis packages. The Orange AI Hackathon - Workspace product offers CPU instances.

If a larger instance fails to launch because your team has reached its EC2 vCPU quota, try a smaller instance or contact an organizer. The quota is shared by running instances in your team account.

Launch a GPU workspace for model training
In Europe (Stockholm), open Service Catalog → Products → Orange AI Hackathon - GPU Workspace → Launch product. This product appears in team accounts with enough approved GPU quota. If it is missing, use the CPU workspace or contact an organizer.
Choose v1 and g4dn.xlarge to start. If your launch form also offers g4dn.2xlarge, it gives you more system RAM and CPU cores with the same NVIDIA T4 GPU. The two sizes use 4 and 8 vCPUs respectively from your team’s separate GPU quota.
Select a workspace disk size of 50, 100, or 150 GiB. When the product shows Available, use its Outputs to connect as ubuntu. The browser SSH, terminal, and VS Code instructions below also apply to this workspace.
The GPU workspace runs Ubuntu 24.04 LTS and includes the NVIDIA driver and PyTorch 2.8 with the CUDA 12.6 runtime. Run nvidia-smi in the EC2 terminal to check the GPU. To run a Python script from that terminal, use ~/.venvs/odc-hackathon/bin/python train.py, replacing train.py with your script. In VS Code, select the ODC Hackathon (EC2) notebook kernel and run:

import torch

assert torch.cuda.is_available()
print(torch.cuda.get_device_name(0))
print(torch.__version__, torch.version.cuda)
model = torch.nn.Linear(4, 1).to("cuda")
batch = torch.ones(8, 4, device="cuda")
model(batch).square().mean().backward()
Stop an idle GPU workspace after saving your work so it releases GPU quota and pauses EC2 compute charges.

Stop or resume your team’s workspace
Save your work and check that teammates have finished any notebooks or background jobs on the instance. Stopping it ends those sessions.
In Europe (Stockholm), open EC2 → Instances and select the instance ID from your Service Catalog Outputs. Choose Instance state → Stop instance, then confirm. Wait for the state to show Stopped.
When your team needs the workspace again, select the same instance and choose Instance state → Start instance. Wait for it to show Running and pass its status checks, then reconnect through SSH or VS Code. Your saved files are still on the workspace disk. Start a new notebook kernel and rerun any cells you need.
Stopping pauses EC2 compute charges until you start the instance again. The workspace disk and the team’s network resources still incur their usual charges. Organizers handle permanent termination.

3. Connect to your workspace
Connect from your browser
Go to EC2 → Instances in Europe (Stockholm). Select the instance ID from your Service Catalog launch and choose Connect.
Under In web browser, choose EC2 Instance Connect Endpoint. Select the private IPv4 address and the endpoint shown in your Service Catalog Outputs under SshEndpointId.
Enter ec2-user for Amazon Linux 2023 or ubuntu for Ubuntu 24.04. Choose Connect. This uses a temporary SSH key. The In SSH client tab can still report that there is no key pair associated at launch.
Connect from your laptop terminal
The No key pair associated message is expected. Your HackathonStudent role uses EC2 Instance Connect to open a private SSH tunnel to your workspace.

Quick setup: one command (recommended)

This command does the rest of this section and the key steps of Section 5 for you:

installs the AWS CLI if it's missing;
signs you in and creates the odc-hackathon profile;
creates your SSH key;
finds your workspace and writes the odc-hackathon SSH entry;
tests the connection.
It works the same way on Windows, macOS and Linux, and also sets up VS Code. Run it once per laptop, and again after you launch a new workspace.

Windows: open PowerShell (not as administrator):

irm https://raw.githubusercontent.com/chater-marzougui/odc-hackathon-setup/main/setup.ps1 | iex
macOS / Linux: open Terminal:

curl -fsSL https://raw.githubusercontent.com/chater-marzougui/odc-hackathon-setup/main/setup.sh | bash
When your browser opens, sign in with your team credentials and choose Allow access. If you have several running workspaces, pick yours from the list (instance ID from Service Catalog → Provisioned products → Outputs). When the script prints All set!:

terminal: ssh odc-hackathon, then continue to Section 4;
VS Code: skip to [Open the remote window](#open-the-remote-window) in Section 5.
The script's source, and what it changes on your laptop, are in the setup repository. To skip the workspace question, pass your instance ID:

& ([scriptblock]::Create((irm https://raw.githubusercontent.com/chater-marzougui/odc-hackathon-setup/main/setup.ps1))) -InstanceId YOUR_INSTANCE_ID
curl -fsSL https://raw.githubusercontent.com/chater-marzougui/odc-hackathon-setup/main/setup.sh | bash -s -- --instance-id YOUR_INSTANCE_ID
Manual setup (only if the quick setup fails)

Once per laptop

Install AWS CLI v2 and OpenSSH Client. From a laptop terminal, run aws --version and ssh -V first. If both work and the AWS version starts with aws-cli/2, continue to step 2.

Laptop	What to install
Windows	In PowerShell, run winget install --id Amazon.AWSCLI -e or run the AWS CLI MSI installer. If ssh -V fails, install OpenSSH Client in Windows Settings → Optional features. See Microsoft’s OpenSSH Client instructions.
macOS	Run the AWS CLI macOS installer. OpenSSH comes with macOS.
Linux	Run uname -m, then use the AWS CLI Linux installer for x86_64 (Intel/AMD) or aarch64 (ARM64). If SSH is missing, run sudo apt install openssh-client on Ubuntu/Debian or sudo dnf install openssh-clients on Fedora.
After installation, open a new PowerShell window on Windows or a new terminal on macOS or Linux. Run aws --version and ssh -V again. If you cannot install software on your laptop, use the browser connection above.

On your laptop, run aws configure sso --profile odc-hackathon. Enter the values below in order and press Enter after each. The first two answers use the same portal URL. At the registration scopes prompt, press Enter to accept the displayed value. [Terminal screenshot](guide-assets/aws-sign-in/05-cli-terminal-prompts.png)

SSO session name (Recommended): https://d-c3675118da.awsapps.com/start
SSO start URL [None]: https://d-c3675118da.awsapps.com/start
SSO region [None]: eu-north-1
SSO registration scopes [sso:account:access]: (press Enter to accept sso:account:access)
The CLI opens your browser. If it does not open, use the URL printed in your own terminal. Sign in with your team credentials if prompted. On the AWS page requesting access to Applications and AWS accounts, choose Allow access, then return to the terminal. [Browser screenshot](guide-assets/aws-sign-in/06-cli-allow-access.png)

Select your team account and the HackathonStudent role if prompted. When only one account and role are available, the CLI selects them automatically. Confirm that the account ID shown matches your team’s account in the AWS access portal.

The only role available to you is: HackathonStudent
Using the role name "HackathonStudent"
Default client Region [None]: eu-north-1
At Default client Region [None], type eu-north-1 and press Enter to set Stockholm as the default for your AWS commands. At the output-format prompt, press Enter. Your profile name is odc-hackathon, as supplied in the command.

Connect from a macOS or Linux laptop

Find your running workspace's instance ID under Service Catalog → Provisioned products → Outputs.

Run the command below in your laptop terminal. Replace YOUR_INSTANCE_ID with the full instance ID from Outputs, including the i- prefix. Use ec2-user for Amazon Linux or ubuntu for Ubuntu. The AWS CLI creates a temporary SSH key for each connection. AWS CLI SSH reference

aws ec2-instance-connect ssh --instance-id YOUR_INSTANCE_ID --os-user ec2-user --connection-type eice --region eu-north-1 --profile odc-hackathon
If OpenSSH asks you to trust the host, compare its fingerprint with the SSH host key fingerprint in the instance's EC2 Get system log output before accepting. Once connected, type whoami to see your remote username. Continue to Section 4 to read the sample. Type exit to return to your laptop.

Connect from a Windows laptop

Windows OpenSSH can reject the temporary key generated by aws ec2-instance-connect ssh with UNPROTECTED PRIVATE KEY FILE. Use the [quick setup](#connect-from-your-laptop-terminal) above: it avoids this problem. To do it by hand instead, open the browser SSH session in this section, then follow [Register your laptop key](#register-your-laptop-key) and [Test the SSH connection VS Code will use](#test-the-ssh-connection-vs-code-will-use) in Section 5. After that, run ssh odc-hackathon in PowerShell for terminal access, or continue to Open the remote window for VS Code. AWS CLI issue on Windows temporary key permissions

Reconnect

After the quick setup, just run ssh odc-hackathon. After a manual setup, run the same command you used to connect. After launching a new workspace, run the quick setup command again. If your AWS sign-in has expired, run aws sso login --profile odc-hackathon on your laptop, finish signing in through the browser, then run your SSH command again.

If AWS reports AccessDenied, run aws sts get-caller-identity --profile odc-hackathon and confirm you selected the correct team account and role.

4. Read the first synthetic CSV row
Run this in any terminal already connected to EC2, including the browser terminal. The same Linux commands apply regardless of your laptop OS. The command uses the EC2 workspace role.

sample="$(mktemp)"
if aws s3api get-object --region eu-north-1 \
  --bucket odc-hackathon-tn-2026-assets --key Data/sample.csv \
  --expected-bucket-owner 630013976956 "$sample" >/dev/null; then
  python3 -c 'import csv, sys; print(next(csv.DictReader(open(sys.argv[1], newline=""))))' "$sample"
fi
rm -f "$sample"
The terminal displays one data row with its column names. Run the command in your EC2 session. S3 access for this workflow uses the workspace role on EC2.

5. Connect VS Code on your laptop to EC2
Used the quick setup in Section 3? Your key and the odc-hackathon SSH entry are already in place, on Windows, macOS and Linux. Skip to [Open the remote window](#open-the-remote-window).

Otherwise, complete the AWS CLI sign-in in Section 3 first. Each teammate uses their own laptop key. If you already set up ssh odc-hackathon for Windows terminal access, continue to [Open the remote window](#open-the-remote-window).

Register your laptop key
On your laptop, create the SSH folder if needed. On macOS or Linux, run mkdir -p ~/.ssh. In Windows PowerShell, run New-Item -ItemType Directory -Force "$HOME/.ssh" | Out-Null.

If you already have an odc-hackathon key, reuse it. Otherwise run ssh-keygen -t ed25519 -f "$HOME/.ssh/odc-hackathon". Enter a passphrase when prompted and repeat it to confirm. The command saves two files in your home directory’s .ssh folder, regardless of which folder you ran it from. Keep the private file on your laptop.

On Windows, use PowerShell to remove inherited permissions from this private key and give your own Windows account read access:

$key = Join-Path $HOME '.ssh\odc-hackathon'
$me = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
icacls $key /inheritance:r /grant:r "${me}:(R)"
Copy the public key. On macOS, run pbcopy < ~/.ssh/odc-hackathon.pub. On Windows, run Get-Content "$HOME/.ssh/odc-hackathon.pub" | Set-Clipboard. On Linux, run cat ~/.ssh/odc-hackathon.pub and copy the entire line beginning with ssh-ed25519.

Connect to EC2 from your browser on Windows, or use the browser or terminal connection from Section 3 on macOS or Linux. When the prompt shows your EC2 username, run:

mkdir -p ~/.ssh
chmod 700 ~/.ssh
Replace PASTE_YOUR_PUBLIC_KEY_HERE with the entire line from your .pub file, then paste this block into the EC2 terminal. Keep the last ODC_PUBLIC_KEY on its own line. This appends your key alongside any keys teammates have already registered.

cat >> ~/.ssh/authorized_keys <<'ODC_PUBLIC_KEY'
PASTE_YOUR_PUBLIC_KEY_HERE
ODC_PUBLIC_KEY
Still on EC2, run chmod 600 ~/.ssh/authorized_keys, then ssh-keygen -lf ~/.ssh/authorized_keys. Look for the fingerprint printed when you generated your laptop key. Type exit to return to your laptop. Repeat registration once for each new workspace.

Test the SSH connection VS Code will use
On your laptop, open your SSH config in a text editor.

Windows (PowerShell) — run notepad (Join-Path $HOME '.ssh\config'). If prompted, create the file. Save it as config with no .txt extension.
macOS or Linux — run nano ~/.ssh/config. To save in nano, press Ctrl+O, Enter, then Ctrl+X.
Add the entry below. If you already have an entry named odc-hackathon, update it in place. Replace YOUR_INSTANCE_ID and YOUR_ENDPOINT_ID with InstanceId and SshEndpointId from your Service Catalog Outputs. Use ec2-user for Amazon Linux or ubuntu for Ubuntu. Keep the ProxyCommand on one line.

Host odc-hackathon
    HostName YOUR_INSTANCE_ID
    User ec2-user
    IdentityFile ~/.ssh/odc-hackathon
    IdentitiesOnly yes
    ProxyCommand aws ec2-instance-connect open-tunnel --instance-id %h --instance-connect-endpoint-id YOUR_ENDPOINT_ID --remote-port 22 --region eu-north-1 --profile odc-hackathon
Save the file and run ssh odc-hackathon on your laptop. On first connection, compare the server fingerprint with the EC2 boot log before accepting it. If prompted, enter your laptop key’s passphrase. A remote prompt starting with ec2-user@ or ubuntu@ confirms the connection. Type exit to return to your laptop.

If SSH or VS Code cannot find aws, restart the terminal and VS Code after installing the CLI. If the problem persists, replace just aws at the start of ProxyCommand with the full executable path in quotes. On Windows, run (Get-Command aws.exe).Source in PowerShell. On macOS or Linux, run command -v aws in your terminal. AWS SSH tunnel instructions

Open the remote window
In VS Code on your laptop, install Microsoft’s Remote - SSH extension. Open Settings (⌘, on Mac or Ctrl+, on Windows/Linux). Search for remote.SSH.localServerDownload and set Remote › SSH: Local Server Download to always. Your laptop can then download VS Code Server and transfer it to the private instance.
Open the Command Palette (⇧⌘P on Mac or Ctrl+Shift+P on Windows/Linux). Choose Remote-SSH: Connect to Host…, then odc-hackathon. Choose Linux if asked for the remote platform.
On first connection, VS Code may display Downloading VS Code Server, Copying VS Code Server, and Opening Remote…. Leave this attempt open while the transfer advances. If it appears stuck, open the Command Palette and choose Remote-SSH: Show Log. If an error appears or the log stops advancing, share the last few error lines with an organizer.
Look for SSH: odc-hackathon in the bottom-left corner. That confirms the remote window is ready. Choose Open Folder and enter /home/ec2-user for Amazon Linux or /home/ubuntu for Ubuntu. The Explorer now shows files on EC2. For later sessions, use Remote-SSH: Connect to Host… again. If AWS sign-in expires, run aws sso login --profile odc-hackathon on your laptop first.
If ssh odc-hackathon works in Windows PowerShell but VS Code uses a different SSH client, run (Get-Command ssh.exe).Source in PowerShell. Set Remote › SSH: Path in VS Code to the executable path it prints, then reconnect.

6. Run the S3 sample notebook on EC2
In the connected VS Code window, open ODC-S3-sample.ipynb from Explorer. You can also choose File → Open File… and enter /home/ec2-user/ODC-S3-sample.ipynb for Amazon Linux or /home/ubuntu/ODC-S3-sample.ipynb for Ubuntu. [See the connected VS Code window](guide-assets/vscode-remote-notebook.png)
In the remote window, open Extensions (⇧⌘X on macOS or Ctrl+Shift+X on Windows/Linux). Version 5 includes both extensions. If Select Kernel opens an empty picker, look under SSH: odc-hackathon – Installed for Python (ms-python.python) and Jupyter (ms-toolsai.jupyter), both published by Microsoft. For either missing extension, search its ID and choose Install in SSH: odc-hackathon. If disabled, choose Enable. Wait until both appear under the SSH host. If prompted, choose Reload Window.
In the notebook, click Select Kernel → ODC Hackathon (EC2). If needed, choose Select Another Kernel… → Python Environments, then select /home/ec2-user/.venvs/odc-hackathon/bin/python on Amazon Linux. For Ubuntu, select /home/ubuntu/.venvs/odc-hackathon/bin/python. If the only choice is Browse marketplace for kernel extensions, revisit step 2 in the connected window. If both extensions are enabled, use Developer: Reload Window from the Command Palette. Report the installation error to an organizer if an extension cannot install.
Click ▶ beside the first cell, or select the cell and press Shift+Enter. The cell uses the EC2 workspace role to read Data/sample.csv. Look for a row with site_id and alarm_count below the cell. This output confirms that the notebook you opened from your laptop executed the S3 read on EC2. The sample cell downloads the small synthetic file to temporary storage on EC2 and displays its first data row.
Use Node.js on EC2
Workspaces launched with v5 include Node.js 26 LTS and npm for Amazon Linux and Ubuntu. In the connected VS Code window, open Terminal → New Terminal and run:

node --version
npm --version
node -e 'console.log("Node.js is running on EC2")'
Use the EC2 terminal to install JavaScript dependencies with npm install and use GitHub repositories over HTTPS. For Python packages, run ~/.venvs/odc-hackathon/bin/python -m pip install PACKAGE so the package is available to the notebook kernel. Save working files and checkpoints on EC2 and read the dataset directly from S3.

7. Open the competition data on EC2
From your EC2 workspace, list and read the competition data directly in S3. The data is under s3://odc-hackathon-tn-2026-assets/Data/lot_teams/. Copy this path as written. S3 object names are case-sensitive. Run the listing again to see newly uploaded files.

In the connected VS Code window, open Terminal → New Terminal. This command lists the current CSV and compressed CSV files and their sizes in bytes:

aws s3api list-objects-v2 --bucket odc-hackathon-tn-2026-assets \
  --prefix 'Data/lot_teams/' --expected-bucket-owner 630013976956 \
  --region eu-north-1 \
  --query "Contents[?ends_with(Key, '.csv') || ends_with(Key, '.csv.gz')].[Key,Size]" \
  --output text
Uploaded files
The files below are grouped by folder. Paths are relative to Data/lot_teams/, the hackathon copy of the data (personal data masked, hidden answers removed).

Folder	Files
bss/	bss_maxbox_2026.csv, bss_mobile_2026.csv
incidents/	incidents_2026.csv, incidents_sites_2026.csv
inventaire/	inventaire_cellules.csv, inventaire_sites.csv
kpi_radio/	kpi_radio_2g_daily.csv, kpi_radio_3g_daily.csv, kpi_radio_4g_daily.csv, kpi_radio_5g_daily.csv
kpi_radio_hourly/	kpi_4g_hourly_2026-08.csv.gz, kpi_4g_hourly_2026-09.csv.gz, kpi_4g_hourly_2026-10.csv.gz, kpi_4g_hourly_2026-11.csv.gz, kpi_5g_hourly_2026-08.csv.gz, kpi_5g_hourly_2026-09.csv.gz, kpi_5g_hourly_2026-10.csv.gz, kpi_5g_hourly_2026-11.csv.gz, kpi_hourly_dictionnaire.csv
reclamations/	reclamations_maxbox_2026.csv, reclamations_mobile_2026.csv
smartcare/	smartcare_voix_cdr.csv, smartcare_voix_dictionnaire.csv
smartcare_userplane/maxbox/	up_maxbox_2026-12-01.csv.gz, up_maxbox_2026-12-03.csv.gz, up_maxbox_2026-12-04.csv.gz, up_maxbox_2026-12-05.csv.gz, up_maxbox_2026-12-06.csv.gz, up_maxbox_2026-12-07.csv.gz, up_maxbox_2026-12-08.csv.gz
smartcare_userplane/mobile/	up_mobile_2026-11-22.csv.gz, up_mobile_2026-11-23.csv.gz, up_mobile_2026-11-24.csv.gz, up_mobile_2026-11-25.csv.gz, up_mobile_2026-11-26.csv.gz, up_mobile_2026-11-30.csv.gz, up_mobile_2026-12-01.csv.gz, up_mobile_2026-12-02.csv.gz, up_mobile_2026-12-03.csv.gz, up_mobile_2026-12-04.csv.gz, up_mobile_2026-12-05.csv.gz, up_mobile_2026-12-06.csv.gz, up_mobile_2026-12-07.csv.gz, up_mobile_2026-12-08.csv.gz, up_mobile_2026-12-09.csv.gz, up_mobile_2026-12-10.csv.gz
Preview a file directly from S3
In a notebook running on EC2, this example reads the small hourly KPI dictionary from S3 into memory and prints five records. The EC2 workspace role authorizes the read.

import csv
import subprocess
from itertools import islice

dictionary_url = (
    "s3://odc-hackathon-tn-2026-assets/Data/lot_teams/"
    "kpi_radio_hourly/kpi_hourly_dictionnaire.csv"
)
result = subprocess.run(
    ["aws", "s3", "cp", dictionary_url, "-", "--region", "eu-north-1", "--only-show-errors"],
    check=True,
    capture_output=True,
)
rows = csv.DictReader(result.stdout.decode("utf-8-sig").splitlines(keepends=True))
for row in islice(rows, 5):
    print(row)
This preview is for the small dictionary. For large CSV and gzip files, process records directly from S3 in batches as shown below.

Process a large S3 file in batches
On a v5 workspace, use the ODC Hackathon (EC2) kernel and run this notebook cell. It reads the selected gzip CSV in batches without creating a local copy. Change key to the file you want to process. For a plain CSV, pandas can read the S3 response body with compression=None.

from contextlib import closing

import boto3
import pandas as pd

s3 = boto3.client("s3", region_name="eu-north-1")
key = "Data/lot_teams/kpi_radio_hourly/kpi_4g_hourly_2026-08.csv.gz"
response = s3.get_object(
    Bucket="odc-hackathon-tn-2026-assets",
    Key=key,
    ExpectedBucketOwner="630013976956",
)

with closing(response["Body"]) as body:
    with pd.read_csv(body, compression="gzip", chunksize=10_000) as batches:
        first_batch = next(batches)
        display(first_batch.head())
To analyze every record, iterate over batches inside the with block. Keep running totals or save filtered results as you go so each batch can be discarded.

Task files (train, test, sample submission)
Each scored task has its own folder under s3://odc-hackathon-tn-2026-assets/Data/competition/, with a README.md, the training data, the test set and a sample submission. Submit on the hackathon hub.

Task	Folder
T1 · Churn	Data/competition/t1_churn/
T3 · Complaint classification (small models only)	Data/competition/t3_complaints/
T4 · Contact reason	Data/competition/t4_contact_reason/
T5 · Segmentation	Data/competition/t5_segmentation/
aws s3 ls s3://odc-hackathon-tn-2026-assets/Data/competition/ --recursive --region eu-north-1
8. Use Amazon Bedrock from your EC2 workspace
Your V5 workspace can use Amazon Nova Lite for chat and text generation and Titan Text Embeddings V2 to turn text into vectors. Both models run in Europe (Stockholm). The examples use your EC2 workspace role automatically.

Try Nova Lite from the EC2 terminal
Open the browser SSH terminal or Terminal → New Terminal in your connected VS Code window. Run:

aws bedrock-runtime converse --region eu-north-1 \
  --model-id amazon.nova-lite-v1:0 \
  --messages '[{"role":"user","content":[{"text":"Reply with OK."}]}]' \
  --inference-config maxTokens=16 \
  --query 'output.message.content[0].text' --output text
Use both models from a notebook
Select the ODC Hackathon (EC2) kernel and run this cell:

import json
from contextlib import closing

import boto3

bedrock = boto3.client("bedrock-runtime", region_name="eu-north-1")
reply = bedrock.converse(
    modelId="amazon.nova-lite-v1:0",
    messages=[{"role": "user", "content": [{"text": "Reply with OK."}]}],
    inferenceConfig={"maxTokens": 16},
)
print(reply["output"]["message"]["content"][0]["text"])

result = bedrock.invoke_model(
    modelId="amazon.titan-embed-text-v2:0",
    contentType="application/json",
    accept="application/json",
    body=json.dumps({"inputText": "A short example.", "dimensions": 256}).encode(),
)
with closing(result["body"]) as stream:
    embedding = json.load(stream)["embedding"]
print(len(embedding))  # 256
If you get AccessDenied, check that your terminal or notebook is running on EC2 and that the command is using eu-north-1. On the EC2 terminal, aws sts get-caller-identity should show your team account and its workspace role.

9. Submit your work
Submit your team’s GitHub repository and your notebook separately. Follow the organizers’ instructions for submitting your work.