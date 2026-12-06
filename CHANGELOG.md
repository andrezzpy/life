# Changelog

Tutte le modifiche rilevanti di Life sono documentate in questo file.
Il formato segue [Keep a Changelog](https://keepachangelog.com/it/1.1.0/) e il versioning è [SemVer](https://semver.org/lang/it/).

## [0.1.0-beta.1] - 2026-12-06

Prima beta privata.

### Aggiunto

- Dashboard personale con attività, note, link rapidi, meteo e riepilogo email.
- Google Calendar in sola lettura tramite indirizzo ICS segreto, con espansione delle ricorrenze.
- Card calendario nella dashboard e sezione dedicata nelle impostazioni.
- Riepilogo mattutino alle 07:00 Europe/Rome su Telegram e via email.
- Sezione calendario nel riepilogo, con eventi dei prossimi giorni.
- Promemoria Telegram per attività e scadenze.
- Configurazione cifrata di Gmail, Telegram e Google Calendar.
- Autenticazione a utente singolo, sessioni sicure e protezione CSRF.
- Tema chiaro, scuro e di sistema, layout responsive e accessibilità di base.
- Deploy Fedora con systemd e accesso remoto tramite Tailscale Serve.
- Backup manuale di database e chiave di cifratura.

### Sicurezza

- Aggiornato Nodemailer a `10.6.3` per correggere le vulnerabilità note della versione precedente.
- Segreti cifrati con AES-256-GCM.
- Cookie `Secure` dietro HTTPS.
- Nessun corpo o allegato email viene scaricato o salvato.
- Metadati email conservati per 7 giorni.

### Limitazioni note

- Un solo utente per installazione.
- Calendario e Gmail in sola lettura.
- Il riepilogo automatico richiede un host sempre acceso.
- Il calendario principale configurato non contiene eventi futuri, quindi la card può risultare vuota.
