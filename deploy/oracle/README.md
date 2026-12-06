# Life su Oracle Cloud Always Free

Questa procedura sposta Life su una VM ARM sempre accesa, gratuita e raggiungibile solo dalla tailnet.
Il messaggio delle 07:00 continua a funzionare anche quando il PC di casa è spento.

## 1. Crea la VM

1. Crea un account su [Oracle Cloud Free Tier](https://www.oracle.com/cloud/free/). La carta serve solo per la verifica.
2. Scegli la region più vicina, ad esempio Italy North (Milano) o Germany Central (Francoforte).
3. Compute → Instances → Create instance.
4. Impostazioni consigliate:
   - Nome: `life`
   - Immagine: Ubuntu 24.04
   - Shape: `VM.Standard.A1.Flex` con `1 OCPU` e `6 GB` di RAM
   - Boot volume: `50 GB`
   - Public IPv4: assegnato
   - SSH key: carica la tua chiave pubblica e conserva la privata
5. Nella security list della subnet lascia aperta solo la porta `22/TCP`, preferibilmente dal tuo IP.
6. Non aprire la porta `3200`: l’accesso passa solo da Tailscale Serve.

Se Oracle segnala capacità esaurita, riprova in un’altra availability domain o con `1 OCPU / 6 GB`.

## 2. Crea la chiave Tailscale

Da [Tailscale Admin → Settings → Keys](https://login.tailscale.com/admin/settings/keys) genera una auth key.
Va bene una key one-off per la VM. Conservala fuori dalla chat.

## 3. Prepara i file sul PC

Scarica la release e la repo per gli script:

```bash
curl -L https://github.com/andrezzpy/life/archive/refs/tags/v0.1.0.tar.gz -o /tmp/life.tar.gz
git clone https://github.com/andrezzpy/life.git
cd life
```

Copia archivio e script sulla VM:

```bash
scp /tmp/life.tar.gz ubuntu@IP_VM:/tmp/life.tar.gz
scp -r deploy/oracle ubuntu@IP_VM:/tmp/life-oracle
```

## 4. Installa sulla VM

```bash
ssh ubuntu@IP_VM
read -rsp "Tailscale auth key: " TAILSCALE_AUTHKEY; echo
sudo TAILSCALE_AUTHKEY="$TAILSCALE_AUTHKEY" LIFE_ARCHIVE=/tmp/life.tar.gz bash /tmp/life-oracle/bootstrap.sh
```

Lo script installa Node 22, Tailscale, SQLite, l’app, il servizio systemd e il backup quotidiano.
Non avvia ancora Life: prima vanno copiati database e chiave.

## 5. Migra database e chiave

Se stai migrando da un'installazione esistente, usa il backup più recente creato prima della migrazione:

```bash
scp /percorso/backup/life-DATA.db ubuntu@IP_VM:/tmp/life.db
scp /percorso/backup/life-DATA.key ubuntu@IP_VM:/tmp/life.key
```

Sulla VM:

```bash
sudo install -o life -g life -m 0600 /tmp/life.db /var/lib/life/life.db
sudo install -o life -g life -m 0600 /tmp/life.key /var/lib/life/.life-encryption-key
sudo systemctl start life
sudo systemctl status life --no-pager
```

## 6. Attiva HTTPS tailnet

```bash
sudo tailscale up --ssh --hostname life
sudo tailscale serve --bg 3200
sudo tailscale serve status
```

Se il nome `life` è già usato nella tailnet, scegli un hostname diverso e aggiorna l’URL.

Apri:

```text
https://life.TUA-TAILNET.ts.net
```

Verifica:

```bash
curl -fsS https://life.TUA-TAILNET.ts.net/api/health
```

La risposta deve contenere `"version":"0.1.0"`.

## 7. Ferma eventuali altre installazioni

Dopo aver verificato la VM, arresta l'eventuale servizio locale per evitare due riepiloghi e due database divergenti:

```bash
systemctl status life --no-pager
sudo systemctl disable --now life
```

Se vuoi tenere il PC solo come dashboard secondaria, imposta `LIFE_SCHEDULER=0` nel suo `life/.env` e riavvia.
In alternativa, usa solo la VM e conserva il PC spento.

## 8. Verifica il backup

```bash
sudo systemctl start life-backup.service
sudo systemctl status life-backup.service --no-pager
sudo ls -l /var/backups/life
```

Il timer gira ogni notte alle 03:00 e conserva gli ultimi 14 giorni.
Copia periodicamente `/var/backups/life` fuori dalla VM.

## 9. Sicurezza

- Non condividere l'indirizzo ICS segreto di Google Calendar. Se lo hai condiviso, rigeneralo e reinseriscilo da Life → Impostazioni → Google Calendar.
- Non aprire porte dell'app su Internet.
- Tieni la chiave di cifratura separata dal database.
- Aggiorna la VM con `sudo apt update && sudo apt upgrade`.
- Abilita gli aggiornamenti automatici di sicurezza di Ubuntu.
