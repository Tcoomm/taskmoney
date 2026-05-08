# TaskMoney

TaskMoney is a fully offline-first personal dashboard for tasks, finances, goals, debts, subscriptions, assets, and multi-currency spending. The interface supports Russian and English with a local language switcher.

The production app runs as a Tauri desktop shell with a local SQLite file. It has no registration, no login, no demo mode, and no backend server. Launch it and start entering your own local data.

## Stack

- Next.js 14
- TypeScript
- TailwindCSS
- shadcn-style UI components
- Recharts
- Local SQLite database through Tauri commands
- Cached Central Bank of Russia exchange rates with offline fallback rates
- Read-only net worth tracking for public EVM wallets and mock exchange accounts
- Tauri 2 for Windows desktop builds

## Run

```bash
cd frontend
npm install
npm run dev
```

For UI development only, open:

```text
http://localhost:3000
```

If port 3000 is busy, Next.js may offer another port.

## Windows Desktop App

TaskMoney includes a Tauri shell in `frontend/src-tauri`, so the same offline frontend can be bundled as a Windows desktop app.

Install prerequisites first:

- Rust toolchain with `cargo`: https://www.rust-lang.org/tools/install
- Microsoft C++ Build Tools / Visual Studio Build Tools with the Windows SDK
- Node.js dependencies via `npm install`

Development desktop window:

```bash
cd frontend
npm run desktop:dev
```

Build Windows installers:

```bash
cd frontend
npm run desktop:build:windows
```

The generated Windows artifacts are written under:

```text
frontend/src-tauri/target/release/bundle/
```

Depending on the selected bundle target, Tauri will create NSIS and MSI installers. The raw executable is under:

```text
frontend/src-tauri/target/release/taskmoney.exe
```

## Offline Data

All app data is stored locally in a SQLite database file created by the Tauri app:

- local profile
- tasks
- transactions with original currency and converted display amount
- categories
- goals
- debts
- subscriptions
- public crypto wallet addresses
- read-only exchange account hints
- cached asset balances
- selected display currency
- selected interface language
- cached exchange rates
- bank accounts
- bank import history and raw imported rows
- PDF/CSV/XLSX bank statement import previews

No requests are made to `http://localhost:8000`.

On first desktop launch TaskMoney attempts to migrate old browser IndexedDB/localStorage data into SQLite and marks the migration complete without deleting the legacy copy immediately.

The Assets module is read-only. It never asks for seed phrases or private keys and does not implement transfers, swaps, trading, or withdrawals.

Currency support uses the official Central Bank of Russia daily XML endpoint first:

```text
https://www.cbr.ru/scripts/XML_daily.asp
```

If the browser blocks that endpoint or the user is offline, TaskMoney keeps the previous cached rates. A public CBR JSON mirror is used as a browser-friendly fallback when possible.

## Data Tools

Inside the app header:

- The language selector switches between Russian and English and saves the choice locally.
- The currency selector changes the display currency for dashboard and finance totals.
- `Update CBR rates` refreshes exchange rates and caches them locally.
- `Reset local data` clears the workspace back to an empty local state.
- `Import` opens the unified local import page for JSON backups and bank statements.

The unified import page supports:

- JSON backup export/import
- PDF bank statements for T-Bank, Sber, Alfa, and Generic PDFs
- CSV/XLSX bank statements through the same preview pipeline
- duplicate detection and internal-transfer review before saving

JSON backups can contain local read-only exchange API secrets. The app shows a warning before export.

## Pages

- Dashboard home: `/`
- Dashboard: `/dashboard`
- Tasks: `/tasks`
- Finances: `/finances`
- Bank import: `/finances/import`
- Goals: `/goals`
- Debts: `/debts`
- Assets: `/assets`
- Subscriptions: `/subscriptions`

## Project Structure

```text
frontend/
  app/
  components/
  lib/
    api.ts          local API facade used by UI
    currency.ts     currency list, CBR fetch, formatting, conversion
    i18n.tsx        Russian/English dictionaries and language provider
    local-data.ts   empty local state shape
    providers/      read-only wallet, exchange, and price providers
    storage.ts      CRUD facade used by the UI
    storage/        SQLite adapter, migrations, and legacy migration
    bank-import/    CSV/XLSX parsing, presets, duplicate and transfer detection
    types.ts        shared domain types
```

The old backend folder is not used by the offline desktop app.
