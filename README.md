# Digital Claim Solutions

Web application for Digital Claim Solutions featuring:

- **3D interactive main page** (`/`) with a draggable 3D crypto transaction tracing globe, 3D tilt cards, evidence readiness checklist, and FAQ.
- **Client account portal** (`/account`) with team notes, saved wallet address, live CoinGecko crypto price chart, and admin-whitelisted withdrawal flow.
- **Private admin controls** (`/admin`, password-gated, not linked in the public navigation) to update client account amounts, coins, wallet addresses, notes, and confirm withdrawal whitelist addresses.
- **Live human support chat via Telegram** on both the main page and client account page, forwarding visitor/client messages directly to a human support team in Telegram and streaming human replies back live.

## Local Development

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:3000` in your browser. Local runs use PGlite (stored in `.pglite/`) automatically when `DATABASE_URL` is unset.

## Environment Variables (Production / Published App)

- `DATABASE_URL` — Provided automatically by the hosting platform from `cursor-app.json`.
- `TELEGRAM_BOT_TOKEN` — Telegram Bot API relay token (created via `@BotFather`) used solely to forward visitor messages to your human support chat and pull human replies back.
- `TELEGRAM_SUPPORT_CHAT_ID` — Telegram chat or group ID where your live human support team receives messages and replies directly to them.
- `ADMIN_PASSWORD` — Admin password for `/admin` (full access, including Excel export and client file downloads).
- `MANAGER_PASSWORD` — Manager password for the same `/admin` panel. Managers can manage clients and balances for registrations from the last 12 hours only, and cannot download Excel exports or client uploaded files.
