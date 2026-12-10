# Security

Please do not open a public issue for a vulnerability. Report it privately to **prajwal.kunwar@kharaayo.com**.

## Threat model

This project assumes a trusted operator and a private network. It is a self-hosted key vault, so the highest-value asset is `ENCRYPTION_KEY`, followed by the SQLite volume.

| Risk | Mitigation |
| --- | --- |
| Database or volume leak | Keys are AES-256-GCM encrypted before insert; the ciphertext is useless without `ENCRYPTION_KEY` |
| Key leak through list endpoints | List routes return only an 8-character prefix; full values come from a single authorized read route |
| Share link leakage | Tokens are random UUIDs with server-side expiry and a usage cap, revocable at any time |
| Credential stuffing on auth | bcrypt password hashing; add request rate limiting before public exposure |
| Privilege escalation | Role and row ownership are both checked server-side on every request |
| Accidental commits | `.env`, `.env.*`, `*.sqlite`, `dist/`, and `node_modules/` are git-ignored |

## Known gaps (be honest before deploying)

- No HTTPS termination in the repo; put it behind a reverse proxy.
- No refresh-token rotation or session revocation list.
- No rate limiting or account lockout on `/api/auth/*`.
- No automated backup or encryption-at-rest for the SQLite file itself.
- No security test suite; the flows are covered manually.

## Secret handling

Never commit real provider keys, `JWT_SECRET`, or `ENCRYPTION_KEY`. If a key is exposed, rotate it with the provider first, then update the vault — rotating `ENCRYPTION_KEY` without a re-encryption migration makes existing values unreadable.
