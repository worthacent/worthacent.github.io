# WorthACent

Coupon codes, deals and merchant directory platform for worthacent.com.
Built with Next.js 16 (App Router), TypeScript (strict), Tailwind CSS 4 and MongoDB (official driver, no ORM).

**Status:** Phases 1 to 3 are complete. Phase 4 (store pages and the coupon journey) is implemented and awaiting the owner's review. The site is not deployed and stays `noindex`. Pages, menus and links appear only once their destination pages exist. See [docs/DEVELOPMENT_PROGRESS.md](docs/DEVELOPMENT_PROGRESS.md) and the progress baseline [docs/PROJECT_COMPLETION_AUDIT.md](docs/PROJECT_COMPLETION_AUDIT.md).

## Requirements
- Node.js **24 LTS** (see `.nvmrc`). Production targets Node 24, the newest LTS Hostinger lists as supported.
- A MongoDB deployment (development uses MongoDB Atlas).

## Setup
```bash
npm install
cp .env.example .env.local   # then fill in real values in .env.local; never commit it
npm run db:check             # connection + schema status (read-only)
npm run db:init              # create collections, validators, indexes (idempotent, non-destructive)
npm run dev
```

The Atlas database user needs `readWrite` on `worthacent_dev` and `worthacent_test`, plus `dbAdmin` (for validator updates via `collMod`). Add your IP address under Atlas **Network Access**.

## Scripts
| Script | Purpose |
|---|---|
| `npm run dev` / `build` / `start` | Next.js |
| `npm run lint` | ESLint |
| `npm run typecheck` | Generate Next route types, then `tsc --noEmit` |
| `npm test` | Unit tests (no database) |
| `npm run test:integration` | Integration tests against an isolated `*_test` database (`MONGODB_TEST_DB`, default `worthacent_test`). They refuse to run against any other database. |
| `npm run db:check` | Read-only: ping, server version, schema drift report |
| `npm run db:init` | Apply the schema. Never drops data. Seeds only configuration defaults, never content |

## Documentation
- [docs/MASTER_PROMPT.md](docs/MASTER_PROMPT.md): permanent requirements (verbatim, do not edit)
- [docs/PROJECT_REQUIREMENTS.md](docs/PROJECT_REQUIREMENTS.md): confirmed, proposed and outstanding items
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) · [docs/DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md) · [docs/DECISIONS.md](docs/DECISIONS.md)
- [docs/COMPETITOR_ANALYSIS.md](docs/COMPETITOR_ANALYSIS.md) · [docs/TESTING_REPORT.md](docs/TESTING_REPORT.md)
