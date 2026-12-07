# Contributing to Life

Life is a personal project, but issues and pull requests are welcome. For larger changes, open an issue first to agree on the approach.

## Local development

Requirements: Node.js `>=22 <25` and npm `>=10`.

```bash
npm install
cp .env.example .env
npm run dev
```

Open `http://localhost:5174`. The API server listens on `http://127.0.0.1:3200`.

## Checks

Before opening a pull request:

```bash
npm run typecheck
npm test
npm run build
npm audit --omit=dev --audit-level=high
```

## Rules

- Do not commit `.env`, databases, backups, keys or screenshots containing personal data.
- Do not put real secrets in tests, documentation or examples.
- Keep the single-user behaviour and read-only access to Gmail and Google Calendar.
- Follow the existing code style and add tests for fixes.
- Clearly describe the problem and the solution in the pull request.

## Security reports

Do not open public issues for vulnerabilities. Follow [SECURITY.md](SECURITY.md).

## License

By contributing, you agree that your contribution is distributed under the project's MIT license.
