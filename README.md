# Life

[![CI](https://github.com/andrezzpy/life/actions/workflows/ci.yml/badge.svg)](https://github.com/andrezzpy/life/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/andrezzpy/life)](https://github.com/andrezzpy/life/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

A zero-cost personal dashboard: schedule, tasks, weather, notes, quick links and a digest of your Gmail metadata. Every morning it sends a briefing to Telegram at the configured time.

## Screenshots

Demo data, no real account.

| Dashboard | Dark mode |
| --- | --- |
| ![Dashboard](docs/screenshots/dashboard-light.png) | ![Dashboard in dark mode](docs/screenshots/dashboard-dark.png) |

| Briefing preview | Settings |
| --- | --- |
| ![Briefing preview](docs/screenshots/briefing.png) | ![Settings](docs/screenshots/settings.png) |

<img src="docs/screenshots/dashboard-mobile.png" alt="Mobile dashboard" width="320" />

## What it includes

- **Schedule** with today's timeline, overdue tasks, upcoming tasks and tasks without a due date.
- **Read-only Google Calendar** through a secret ICS address, including recurring events.
- **Tasks** with notes, due date, priority, project and reminders.
- **Read-only Gmail** over IMAP: metadata and flags only, no bodies or attachments.
- **Morning briefing** at the configured time on Telegram.
- **Weather** from Open-Meteo using browser geolocation.
- **Quick notes** and **quick links**.
- Light/dark/system theme, responsive layout and baseline accessibility.

## Requirements

- Node.js `>=22 <25`
- npm `>=10`
- An always-on host for the automatic briefing
- Tailscale for free remote access (optional but recommended)

## Quick start

```bash
npm install
cp .env.example .env
npm run dev
```

Open `http://localhost:5174`. On first access, create the only account: email and password (at least 8 characters).

The API server listens on `http://127.0.0.1:3200`; Vite proxies `/api` during development.

## Gmail

Life uses a **Google app password**, not your account password.

1. Enable two-step verification on the Google account.
2. Go to **Security → App passwords** and create one.
3. In Gmail, enable IMAP: **Settings → Forwarding and POP/IMAP → Enable IMAP**.
4. In Life, open **Settings → Gmail**, enter the address and the 16-character app password.

Life reads metadata over IMAP, does not send email and does not modify the mailbox.

## Google Calendar

1. Open Google Calendar on desktop.
2. Go to **Settings → Calendar integration** for the calendar you want.
3. Copy the **Secret address in iCal format**.
4. In Life, open **Settings → Google Calendar**, paste the address and save, then use **Sync now**.

The address is encrypted in the database and is never shown again by the interface. Recurring events and exceptions are expanded automatically.

## Telegram

1. Open [@BotFather](https://t.me/BotFather) and create a bot with `/newbot`.
2. Copy the token.
3. Start a chat with the bot and send it a message.
4. Get the chat ID from `https://api.telegram.org/bot<TOKEN>/getUpdates` (the `chat.id` field).
5. In Life, open **Settings → Telegram**, save the token and chat ID, then use **Send test**.

## Configuration

Variables are read from `.env` and the environment. See `.env.example`.

| Variable | Default | Notes |
| --- | --- | --- |
| `LIFE_HOST` | `127.0.0.1` | Keep it local; remote access goes through Tailscale. |
| `LIFE_PORT` | `3200` | Server port. |
| `LIFE_DB_PATH` | `data/life.db` | SQLite database. |
| `LIFE_ENCRYPTION_KEY` | generated | 64 hexadecimal characters. If missing, `data/.life-encryption-key` is created with `0600` permissions. |
| `LIFE_TIMEZONE` | `Europe/Rome` | IANA timezone used for dates, reminders and the briefing. |
| `LIFE_SESSION_DAYS` | `30` | Session lifetime. |
| `LIFE_SECURE_COOKIES` | auto | Forces `Secure` cookies. Useful behind HTTPS. |
| `LIFE_SUMMARY_HOUR` | `7` | Briefing hour in `LIFE_TIMEZONE`. |
| `LIFE_SUMMARY_MINUTE` | `0` | Briefing minute. |
| `LIFE_SCHEDULER` | `1` | `0` disables the scheduler and automatic briefing. |
| `LIFE_ORIGINS` | — | Extra CORS origins, comma-separated. |
| `LIFE_TRUST_PROXY` | `0` | `1` behind Tailscale Serve / a reverse proxy. |
| `LIFE_CLIENT_DIST` | `client/dist` | Compiled client served by the server. |

Generate a key manually:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## Production

```bash
npm run build
NODE_ENV=production npm run start
```

The server serves the compiled client from `client/dist`. Open `http://127.0.0.1:3200` or expose the port to the tailnet:

```bash
tailscale serve --bg 3200
tailscale serve status
```

Set `LIFE_TRUST_PROXY=1` and, if you use HTTPS, `LIFE_SECURE_COOKIES=1`.

### Always-on hosting

The automatic briefing needs an always-on host. The Oracle Cloud Always Free guide, with systemd, Tailscale and automatic backups, is in [deploy/oracle/README.md](deploy/oracle/README.md).

### systemd (example)

```ini
[Unit]
Description=Life dashboard
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
WorkingDirectory=/home/your-user/life
Environment=NODE_ENV=production
Environment=LIFE_TRUST_PROXY=1
Environment=LIFE_SECURE_COOKIES=1
ExecStart=/usr/bin/npm run start
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl enable --now life
sudo systemctl status life
```

## Backup

You need **the database and the key**:

```bash
cp data/life.db /path/to/backup/life-$(date +%F).db
cp data/.life-encryption-key /path/to/backup/
```

Keep the key separate from the database. If you lose it, the secrets can no longer be decrypted and must be entered again.

## Privacy and retention

- Email metadata: 7 days.
- Weather location: 7 days.
- Application logs: 14 days, without secrets.
- Email bodies, attachments and full history: never stored.
- Tasks and notes: until deleted.
- Secrets: encrypted with AES-256-GCM in the local database.
- No cloud services beyond Gmail, Telegram, Google Calendar and Open-Meteo.

## Tests

```bash
npm run typecheck
npm test
npm run build
npm audit --omit=dev --audit-level=high
```

## Versioning

The current version is in `VERSION`; the history is in `CHANGELOG.md`.
Releases use SemVer tags and GitHub Releases.

## Current limitations

- One user per installation.
- Calendar and Gmail are read-only.
- The automatic briefing requires an always-on host or a restart after the scheduled time.

## Contributing

Issues and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a change.

## Security

Do not open public issues for vulnerabilities: follow [SECURITY.md](SECURITY.md).

## License

Distributed under the MIT license. See [LICENSE](LICENSE).
