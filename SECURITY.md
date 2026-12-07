# Security

Life is a self-hosted personal dashboard. It handles Gmail credentials, Telegram tokens and a secret ICS address, so responsible disclosure matters.

## Reporting a vulnerability

Do not open a public issue with exploitable details or secrets.

Use one of the following options:

1. **GitHub Security Advisories**: from the repo, `Security` → `Report a vulnerability`.
2. If the private channel is unavailable, open a generic issue asking for private contact, without including secrets, full URLs or reproductions.

Include, where possible:

- Life version and operating system;
- steps to reproduce the issue;
- expected impact;
- a minimal proof of concept, if available.

## Supported versions

| Version | Supported |
| --- | --- |
| `0.2.x` | Yes |
| `0.1.x` | Yes |
| `< 0.1.0` | No |

## Security model

- Single-user application, intended for personal use.
- Secrets encrypted in the database with AES-256-GCM.
- Encryption key in `data/.life-encryption-key` with `0600` permissions, or in `LIFE_ENCRYPTION_KEY`.
- Remote access recommended only through Tailscale Serve or an HTTPS reverse proxy.
- Gmail and Google Calendar are read-only.
- Life does not send email; the briefing is sent only to Telegram.
- No email body or attachment is stored.
- No telemetry and no cloud services beyond Gmail, Telegram, Google Calendar and Open-Meteo.

## Good practices for operators

- Do not expose port `3200` to the Internet.
- Use HTTPS and `Secure` cookies (`LIFE_SECURE_COOKIES=1`).
- Keep the database and encryption key separate, with encrypted backups.
- Rotate credentials and the ICS URL immediately if you suspect a compromise.
- Keep Node.js, dependencies and the operating system up to date.
