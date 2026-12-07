# Changelog

All notable changes to Life are documented in this file.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and versioning follows [SemVer](https://semver.org/).

## [0.2.0] - 2026-12-07

### Added

- `LIFE_TIMEZONE` configuration (default `Europe/Rome`) for dates, reminders and the morning briefing.
- Dashboard and settings APIs now expose the active timezone and briefing time.
- English screenshots with demo data in the README.

### Changed

- The entire interface, briefing, reminders, logs and documentation are now in English.
- The briefing time shown in settings comes from `LIFE_SUMMARY_HOUR` and `LIFE_SUMMARY_MINUTE`.

### Removed

- Email copy of the morning briefing: the briefing is now sent only to Telegram.
- The "Briefing archive copy" field, the SMTP test endpoint and the Nodemailer dependency.

## [0.1.0] - 2026-12-06

First public release. No functional changes compared with beta 1.

### Added

- MIT license.
- `SECURITY.md` and `CONTRIBUTING.md`.
- Always-on hosting guide for Oracle Cloud Always Free.
- Dependabot for npm dependencies and GitHub Actions.
- CI badge and links to releases, security, hosting and license in the README.

### Changed

- Public package metadata: repository, homepage, bug tracker and license.
- Documentation cleaned of personal notes.
- Stable releases are no longer marked as pre-releases.

## [0.1.0-beta.1] - 2026-12-06

First beta.

### Added

- Personal dashboard with tasks, notes, quick links, weather and email summary.
- Read-only Google Calendar through a secret ICS address, with recurring event expansion.
- Calendar card in the dashboard and a dedicated section in settings.
- Morning briefing at 07:00 Europe/Rome on Telegram and by email.
- Calendar section in the briefing, with events for the coming days.
- Telegram reminders for tasks and due dates.
- Encrypted configuration for Gmail, Telegram and Google Calendar.
- Single-user authentication, secure sessions and CSRF protection.
- Light, dark and system themes, responsive layout and baseline accessibility.
- Fedora deployment with systemd and remote access through Tailscale Serve.
- Manual backup of the database and encryption key.

### Security

- Updated Nodemailer to `10.6.3` to fix known vulnerabilities in the previous version.
- Secrets encrypted with AES-256-GCM.
- `Secure` cookies behind HTTPS.
- No email body or attachment is downloaded or stored.
- Email metadata retained for 7 days.

### Known limitations

- One user per installation.
- Calendar and Gmail are read-only.
- The automatic briefing requires an always-on host.
