# Life

[![CI](https://github.com/andrezzpy/life/actions/workflows/ci.yml/badge.svg)](https://github.com/andrezzpy/life/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/andrezzpy/life)](https://github.com/andrezzpy/life/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

Dashboard personale a costo zero: agenda, attività, meteo, note, link rapidi e una sintesi delle email Gmail. Ogni mattina alle 07:00 (Europe/Rome) invia un riepilogo su Telegram e via email.

## Cosa include

- **Agenda** con timeline di oggi, attività scadute, prossime e senza data.
- **Google Calendar in sola lettura** tramite indirizzo ICS segreto, con ricorrenze.
- **Attività** con note, scadenza, priorità, progetto e promemoria.
- **Gmail in sola lettura** via IMAP: solo metadati e flag, nessun corpo o allegato.
- **Riepilogo mattutino** alle 07:00 su Telegram + copia email.
- **Meteo** con Open-Meteo e geolocalizzazione del browser.
- **Note rapide** e **link rapidi**.
- Tema chiaro/scuro/sistema, layout responsive e accessibilità di base.

## Requisiti

- Node.js `>=22 <25`
- npm `>=10`
- Un host sempre acceso per il riepilogo automatico
- Tailscale per l’accesso remoto gratuito (opzionale ma consigliato)

## Avvio rapido

```bash
npm install
cp .env.example .env
npm run dev
```

Apri `http://localhost:5174`. Al primo accesso crea l’unico account: email e password (minimo 8 caratteri).

Il server API ascolta su `http://127.0.0.1:3200`; Vite inoltra `/api` durante lo sviluppo.

## Gmail

Life usa una **password applicativa Google**, non la password dell’account.

1. Attiva la verifica in due passaggi sull’account Google.
2. Vai su **Sicurezza → Password applicative** e creane una.
3. In Gmail abilita IMAP: **Impostazioni → Inoltro e POP/IMAP → Abilita IMAP**.
4. In Life apri **Impostazioni → Gmail**, inserisci indirizzo, password applicativa a 16 caratteri e l’eventuale indirizzo di archivio per il riepilogo.

La stessa password viene usata via SMTP per inviare la copia del riepilogo. Life non invia altre email e non modifica la casella.

## Google Calendar

1. Apri Google Calendar da desktop.
2. Vai su **Impostazioni → Integrazione calendario** del calendario desiderato.
3. Copia **Indirizzo segreto nel formato iCal**.
4. In Life apri **Impostazioni → Google Calendar**, incolla l’indirizzo e salva, poi usa **Sincronizza ora**.

L’indirizzo viene cifrato nel database e non viene più mostrato dall’interfaccia. Gli eventi ricorrenti e le eccezioni sono espansi automaticamente.

## Telegram

1. Apri [@BotFather](https://t.me/BotFather) e crea un bot con `/newbot`.
2. Copia il token.
3. Avvia una chat con il bot e invia un messaggio.
4. Recupera il chat ID da `https://api.telegram.org/bot<TOKEN>/getUpdates` (campo `chat.id`).
5. In Life apri **Impostazioni → Telegram**, salva token e chat ID, poi usa **Invia prova**.

## Configurazione

Le variabili sono lette da `.env` e dall’ambiente. Vedi `.env.example`.

| Variabile | Default | Note |
| --- | --- | --- |
| `LIFE_HOST` | `127.0.0.1` | Tienilo in locale; l’accesso remoto passa da Tailscale. |
| `LIFE_PORT` | `3200` | Porta del server. |
| `LIFE_DB_PATH` | `data/life.db` | SQLite. |
| `LIFE_ENCRYPTION_KEY` | generata | 64 caratteri esadecimali. Se assente viene creato `data/.life-encryption-key` con permessi `0600`. |
| `LIFE_SESSION_DAYS` | `30` | Durata sessione. |
| `LIFE_SECURE_COOKIES` | auto | Forza cookie `Secure`. Utile dietro HTTPS. |
| `LIFE_SUMMARY_HOUR` | `7` | Ora del riepilogo, Europe/Rome. |
| `LIFE_SUMMARY_MINUTE` | `0` | Minuti del riepilogo. |
| `LIFE_SCHEDULER` | `1` | `0` disattiva scheduler e riepilogo automatico. |
| `LIFE_ORIGINS` | — | Origini extra per CORS, separate da virgola. |
| `LIFE_TRUST_PROXY` | `0` | `1` dietro Tailscale Serve / reverse proxy. |
| `LIFE_CLIENT_DIST` | `client/dist` | Client compilato servito dal server. |

Genera una chiave manualmente:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## Produzione

```bash
npm run build
NODE_ENV=production npm run start
```

Il server serve il client compilato da `client/dist`. Apri `http://127.0.0.1:3200` oppure esponi la porta nella tailnet:

```bash
tailscale serve --bg 3200
tailscale serve status
```

Imposta `LIFE_TRUST_PROXY=1` e, se usi HTTPS, `LIFE_SECURE_COOKIES=1`.

### Hosting sempre acceso

Per il riepilogo delle 07:00 serve un host sempre acceso. La guida per Oracle Cloud Always Free, con systemd, Tailscale e backup automatico, è in [deploy/oracle/README.md](deploy/oracle/README.md).

### systemd (esempio)

```ini
[Unit]
Description=Life dashboard
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
WorkingDirectory=/home/tuo-utente/life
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

Servono **database e chiave**:

```bash
cp data/life.db /percorso/backup/life-$(date +%F).db
cp data/.life-encryption-key /percorso/backup/
```

Tieni la chiave separata dal database. Se la perdi, i segreti non sono più decifrabili e dovrai reinserirli.

## Privacy e conservazione

- Metadati email: 7 giorni.
- Posizione meteo: 7 giorni.
- Log applicativi: 14 giorni, senza segreti.
- Corpi email, allegati e cronologia completa: mai salvati.
- Attività e note: fino a eliminazione.
- Segreti: cifrati con AES-256-GCM nel database locale.
- Nessun servizio cloud oltre a Gmail/Telegram/Google Calendar/Open-Meteo.

## Test

```bash
npm run typecheck
npm test
npm run build
npm audit --omit=dev --audit-level=high
```

## Versioning

La versione corrente è in `VERSION`; la cronologia è in `CHANGELOG.md`.
Le release usano tag SemVer e GitHub Releases.

## Limiti attuali

- Un solo utente per installazione.
- Calendario e Gmail in sola lettura.
- Il riepilogo automatico richiede un host sempre acceso o il riavvio dopo le 07:00.

## Contributi

Issue e pull request sono benvenute. Leggi [CONTRIBUTING.md](CONTRIBUTING.md) prima di aprire una modifica.

## Sicurezza

Non aprire issue pubbliche per vulnerabilità: segui [SECURITY.md](SECURITY.md).

## Licenza

Distribuito con licenza MIT. Vedi [LICENSE](LICENSE).
