# Life on Oracle Cloud Always Free

This guide moves Life to an always-on ARM VM, free and reachable only from the tailnet.
The morning briefing keeps working even when the home PC is off.

## 1. Create the VM

1. Create an account on [Oracle Cloud Free Tier](https://www.oracle.com/cloud/free/). The card is only used for verification.
2. Choose the closest region, for example Italy North (Milan) or Germany Central (Frankfurt).
3. Compute → Instances → Create instance.
4. Recommended settings:
   - Name: `life`
   - Image: Ubuntu 24.04
   - Shape: `VM.Standard.A1.Flex` with `1 OCPU` and `6 GB` of RAM
   - Boot volume: `50 GB`
   - Public IPv4: assigned
   - SSH key: upload your public key and keep the private one
5. In the subnet security list, leave only port `22/TCP` open, preferably from your IP.
6. Do not open port `3200`: access goes only through Tailscale Serve.

If Oracle reports capacity exhaustion, retry in another availability domain or with `1 OCPU / 6 GB`.

## 2. Create the Tailscale key

From [Tailscale Admin → Settings → Keys](https://login.tailscale.com/admin/settings/keys), generate an auth key.
A one-off key for the VM is fine. Keep it out of chat.

## 3. Prepare the files on your PC

Download the release and the repo for the scripts:

```bash
curl -L https://github.com/andrezzpy/life/archive/refs/tags/v0.2.0.tar.gz -o /tmp/life.tar.gz
git clone https://github.com/andrezzpy/life.git
cd life
```

Copy the archive and scripts to the VM:

```bash
scp /tmp/life.tar.gz ubuntu@VM_IP:/tmp/life.tar.gz
scp -r deploy/oracle ubuntu@VM_IP:/tmp/life-oracle
```

## 4. Install on the VM

```bash
ssh ubuntu@VM_IP
read -rsp "Tailscale auth key: " TAILSCALE_AUTHKEY; echo
sudo TAILSCALE_AUTHKEY="$TAILSCALE_AUTHKEY" LIFE_ARCHIVE=/tmp/life.tar.gz bash /tmp/life-oracle/bootstrap.sh
```

Pass `LIFE_TIMEZONE=America/New_York` (or another IANA zone) to use a timezone other than the default `Europe/Rome`.
The script installs Node 22, Tailscale, SQLite, the app, the systemd service and the daily backup.
It does not start Life yet: the database and key must be copied first.

## 5. Migrate the database and key

If you are migrating from an existing installation, use the most recent backup created before the migration:

```bash
scp /path/to/backup/life-DATE.db ubuntu@VM_IP:/tmp/life.db
scp /path/to/backup/life-DATE.key ubuntu@VM_IP:/tmp/life.key
```

On the VM:

```bash
sudo install -o life -g life -m 0600 /tmp/life.db /var/lib/life/life.db
sudo install -o life -g life -m 0600 /tmp/life.key /var/lib/life/.life-encryption-key
sudo systemctl start life
sudo systemctl status life --no-pager
```

## 6. Enable tailnet HTTPS

```bash
sudo tailscale up --ssh --hostname life
sudo tailscale serve --bg 3200
sudo tailscale serve status
```

If the name `life` is already used in the tailnet, choose a different hostname and update the URL.

Open:

```text
https://life.YOUR-TAILNET.ts.net
```

Check:

```bash
curl -fsS https://life.YOUR-TAILNET.ts.net/api/health
```

The response must contain `"version":"0.2.0"`.

## 7. Stop any other installations

After verifying the VM, stop any local service to avoid two briefings and two diverging databases:

```bash
systemctl status life --no-pager
sudo systemctl disable --now life
```

If you want to keep the PC as a secondary dashboard, set `LIFE_SCHEDULER=0` in its `life/.env` and restart.
Otherwise, use only the VM and keep the PC off.

## 8. Verify the backup

```bash
sudo systemctl start life-backup.service
sudo systemctl status life-backup.service --no-pager
sudo ls -l /var/backups/life
```

The timer runs every night at 03:00 and keeps the last 14 days.
Periodically copy `/var/backups/life` off the VM.

## 9. Security

- Do not share Google Calendar's secret ICS address. If you have shared it, regenerate it and enter it again from Life → Settings → Google Calendar.
- Do not open the app's ports to the Internet.
- Keep the encryption key separate from the database.
- Update the VM with `sudo apt update && sudo apt upgrade`.
- Enable Ubuntu automatic security updates.
