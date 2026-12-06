# Sicurezza

Life è una dashboard personale self-hosted. Tratta credenziali Gmail, token Telegram e un indirizzo ICS segreto, quindi le segnalazioni responsabili sono importanti.

## Segnalare una vulnerabilità

Non aprire una issue pubblica con dettagli sfruttabili o segreti.

Usa una delle seguenti opzioni:

1. **GitHub Security Advisories**: dalla repo, `Security` → `Report a vulnerability`.
2. Se il canale privato non è disponibile, apri una issue generica chiedendo un contatto privato, senza includere segreti, URL completi o riproduzioni.

Includi, se possibile:

- versione di Life e sistema operativo;
- passi per riprodurre il problema;
- impatto atteso;
- eventuale prova di concetto minimale.

## Versioni supportate

| Versione | Supporto |
| --- | --- |
| `0.1.x` | Sì |
| `< 0.1.0` | No |

## Modello di sicurezza

- Applicazione a utente singolo, pensata per uso personale.
- Segreti cifrati nel database con AES-256-GCM.
- Chiave di cifratura in `data/.life-encryption-key` con permessi `0600` oppure in `LIFE_ENCRYPTION_KEY`.
- Accesso remoto consigliato solo tramite Tailscale Serve o un reverse proxy HTTPS.
- Gmail e Google Calendar sono in sola lettura.
- Nessun corpo o allegato email viene salvato.
- Nessuna telemetria e nessun servizio cloud aggiuntivo oltre a Gmail, Telegram, Google Calendar e Open-Meteo.

## Buone pratiche per chi installa

- Non esporre la porta `3200` su Internet.
- Usa HTTPS e cookie `Secure` (`LIFE_SECURE_COOKIES=1`).
- Conserva database e chiave di cifratura separatamente, con backup cifrati.
- Ruota subito credenziali e URL ICS se sospetti una compromissione.
- Aggiorna Node.js, le dipendenze e il sistema operativo.
