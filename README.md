# API Key Vault

**One dashboard for every model key.** A self-hosted vault that gives a team a single place to store, rotate, share, and audit API keys across providers — with encryption at rest, role-based access, and an activity trail.

[![verify](https://github.com/WinterWizad/api-key-vault/actions/workflows/verify.yml/badge.svg)](https://github.com/WinterWizad/api-key-vault/actions/workflows/verify.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

![API Key Vault social preview](docs/social-preview.png)

![Dashboard](docs/screenshots/01-dashboard.png)

## Why this exists

Every project ends up with a scatter of provider keys: one in a `.env`, one in a password manager, one in a teammate's notes, one expired six months ago. The usual answer is a paid SaaS vault. This is the build-it-yourself version, and the interesting engineering is in the parts a SaaS hides:

- **Keys are encrypted before they touch the database.** AES-256-GCM with a key that lives only in the server environment.
- **Only a prefix is ever stored in the clear.** Lists render `sk-proj-••••••••`; the plaintext value is decrypted per request, per authorized user, and the read is logged.
- **Sharing is a first-class object.** A share token is a separate credential with its own expiry and usage cap, so a contractor can redeem one key without an account.
- **Every action leaves a row.** Viewing, copying, sharing, rotating, and deleting are all recorded against a user.

## Product tour

| Keys | Sharing | Providers |
| --- | --- | --- |
| ![API keys](docs/screenshots/02-keys.png) | ![Sharing](docs/screenshots/03-sharing.png) | ![Providers](docs/screenshots/04-providers.png) |

![Demo: signing in, opening the key list and the sharing page](docs/screenshots/05-demo.gif)

## Capabilities

| Area | What it does |
| --- | --- |
| **Providers** | Register any provider (OpenAI, Anthropic, Gemini, Mistral, Groq, Cohere, ElevenLabs, or custom) with docs and key-issue URLs |
| **Accounts** | Group keys by the account they belong to, so one provider can hold several billing identities |
| **Keys** | Encrypted storage, key prefix preview, status (active / inactive / shared / expired), notes, copy-with-audit, search |
| **Sharing** | Expiring links with a usage cap, a usage counter, and instant revocation |
| **Users** | Invite by email with a generated temporary password; owner / admin / user roles |
| **Activity** | Per-user audit trail of key views, copies, shares, and deletions |
| **Dashboard** | Totals, status breakdown, keys per provider, recent keys, quick actions |

## Architecture

```mermaid
flowchart LR
  UI[React 19 + Vite SPA] -->|JWT bearer| API[Express 5 API]
  API --> MW[Auth middleware / RBAC]
  MW --> CR[CryptoJS AES-256-GCM]
  CR --> DB[(SQLite via sql.js)]
  API --> LOG[Audit log tables]
  DB --> VOL[(Persisted volume)]
```

Design decisions worth calling out:

- **One process, one volume.** The API serves the built SPA and persists a single SQLite file, so deployment is a container plus a volume. No external database to operate.
- **Auth is explicit.** Every protected route resolves the caller server-side; ownership is checked on the row, not just the role.
- **The audit log is append-only by convention.** Reads of a decrypted key are logged as they happen, which is the only way the trail stays trustworthy.
- **The client never caches a secret.** A key is fetched on demand, shown, and copied; nothing is written to local storage except the session token.

## Run it

Requires Node 18+.

```bash
npm install
cp .env.example .env      # then set JWT_SECRET and ENCRYPTION_KEY
npm run dev
```

- Client: <http://localhost:5173>
- API: <http://localhost:3001>

Create an account at `/register`; the first account becomes the owner.

### Production

```bash
npm run build
npm start                 # serves the SPA and the API on PORT
```

Or with Docker:

```bash
docker build -t api-key-vault .
docker run -p 3001:3001 -v vault-data:/data \
  -e JWT_SECRET="$(openssl rand -hex 32)" \
  -e ENCRYPTION_KEY="$(openssl rand -hex 32)" \
  api-key-vault
```

Generate both secrets with a CSPRNG. `ENCRYPTION_KEY` must stay stable for the life of the data, or stored values can no longer be decrypted.

On first boot against an empty volume the app copies `server/database.seed.sqlite` into place. That file ships the schema and the stock provider catalogue only — no accounts, no keys, no tokens — so a fresh instance starts with a usable provider list and an empty vault.

## API surface

| Group | Endpoints |
| --- | --- |
| Auth | `POST /api/auth/register` · `POST /api/auth/login` · `GET /api/auth/me` |
| Providers | `GET/POST /api/providers` · `PUT/DELETE /api/providers/:id` |
| Accounts | `GET/POST /api/accounts` |
| Keys | `GET/POST /api/keys` · `GET /api/keys/:id` · `PUT /api/keys/:id/status` · `POST /api/keys/:id/copy` · `DELETE /api/keys/:id` |
| Sharing | `POST /api/sharing/generate` · `GET /api/sharing/tokens` · `GET /api/sharing/redeem/:token` (public) · `DELETE /api/sharing/tokens/:id` |
| Users | `GET /api/users` · `POST /api/users/invite` · `PUT /api/users/:id/role` · `DELETE /api/users/:id` |
| Dashboard | `GET /api/dashboard/stats` · `GET /api/dashboard/activity` |

## Security notes

- Keys are encrypted with AES-256-GCM before insert; the database only ever holds ciphertext.
- The list endpoints return a key prefix, never the value. Decryption happens on a single explicit read route.
- Share tokens are random UUIDs with server-side expiry and usage caps, revocable at any time.
- Passwords are hashed with bcrypt; sessions are signed JWTs with a 7-day lifetime.
- Helmet sets security headers; CORS is restricted to the configured origin.
- `.env`, `*.sqlite`, and build output are git-ignored.

**Not production-hardened:** this is a portfolio-grade build. Before exposing it publicly, add HTTPS termination, a token refresh/revocation strategy, rate limiting on the auth routes, and an encrypted backup plan for the SQLite volume. See [SECURITY.md](SECURITY.md).

## Project structure

```text
src/                 React 19 SPA: pages, components, auth context
server/              Express 5 API: routes, db bootstrap, crypto, middleware
docs/screenshots/    Captured from the running app
TECHNICAL_DOCUMENTATION.md   Deeper schema, flow, and API notes
```

## Design

Warm off-white canvas, pure black ink, one high-voltage orange accent, zero border radius, monospace labels. The intent is a tool that looks like an instrument rather than a dashboard template.

## Roadmap

- Replace `crypto-js` (no longer maintained) with `node:crypto` AES-256-GCM
- A key-rotation migration for `ENCRYPTION_KEY`
- Rate limiting on the auth routes
- Automated encrypted backups of the SQLite volume

## License

[MIT](LICENSE) © 2026 Prajwal Kunwar
