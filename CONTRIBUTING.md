# Contribuire a Life

Life è un progetto personale, ma issue e pull request sono benvenute. Per modifiche grandi, apri prima una issue per concordare l'approccio.

## Sviluppo locale

Requisiti: Node.js `>=22 <25` e npm `>=10`.

```bash
npm install
cp .env.example .env
npm run dev
```

Apri `http://localhost:5174`. Il server API ascolta su `http://127.0.0.1:3200`.

## Verifiche

Prima di aprire una pull request:

```bash
npm run typecheck
npm test
npm run build
npm audit --omit=dev --audit-level=high
```

## Regole

- Non committare `.env`, database, backup, chiavi o screenshot con dati personali.
- Non inserire segreti reali in test, documentazione o esempi.
- Mantieni il comportamento a utente singolo e l'accesso in sola lettura a Gmail e Google Calendar.
- Segui lo stile del codice esistente e aggiungi test per le correzioni.
- Descrivi chiaramente il problema e la soluzione nella pull request.

## Segnalazioni di sicurezza

Non aprire issue pubbliche per vulnerabilità. Segui [SECURITY.md](SECURITY.md).

## Licenza

Contribuendo accetti che il tuo contributo venga distribuito con la licenza MIT del progetto.
