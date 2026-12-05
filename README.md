# Prehall — Before the Exam Hall

A fast, mobile-first Computer-Based Testing (CBT) web platform built for nursing council and healthcare licensing exam preparation. Powered by **Next.js 16 (App Router)**, **React 19**, **TypeScript**, **plain CSS** (light & dark utility UI), and **Supabase PostgreSQL** with Row Level Security (RLS).

**Live:** https://nursing-cbt-eight.vercel.app

## Features

- **Focused Pre-Exam Workspace:** Smart "Up Next" exam recommendation, balanced CBT set tabs with instant search, and clean light/dark themes.
- **Realistic CBT Exam Engine:** 250-question timed mocks, 120-minute server-side timer, 70% pass mark, shuffled question order, per-attempt option tokens, question flagging, and keyboard shortcuts (`A–D`, `←`/`→`, `F`).
- **Anti-Leak Architecture:** Answer keys and clinical rationales are never sent to the browser before submission. All grading runs server-side against immutable attempt snapshots.
- **Fast & Offline-Resilient:** Edge-cached home library (ISR), stale-while-revalidate service worker (`prehall-shell-v2`), and automatic device storage sync across refreshes and temporary network drops.
- **Results & Paginated Rationale Review:** Server-side scoring separating incorrect vs. skipped questions, shareable score summaries, 10-item paged review, and per-question issue reporting.
- **Admin Dashboard (`/admin`):** Protected by salted `scrypt` password authentication, supporting bulk JSON/CSV question import, review/verification workflows, CBT builder & publisher, analytics, audit logs, and feedback triage.
- **Feedback & Question Reporting:** Built-in footer feedback modal, per-question issue reporting on results pages, honeypot & per-device rate limiting, and optional WhatsApp support link.

## Tech Stack

- **Framework:** Next.js 16 (App Router), React 19, TypeScript
- **Typography & Styling:** Inter + JetBrains Mono, custom CSS design system (light & dark mode, zero external UI bloat)
- **Database:** PostgreSQL (Supabase) using an isolated `private` schema with RLS and a dedicated `nursing_runtime` role
- **Testing:** Node built-in test runner + `@electric-sql/pglite` (77 automated tests covering schema, security, transactions, pagination, and query optimization)

## Getting Started

### Prerequisites

- Node.js 22+
- `pnpm`
- A PostgreSQL / Supabase database

### Setup

1. Install dependencies:
   ```bash
   pnpm install
   ```

2. Configure environment variables:
   ```bash
   cp .env.example .env.local
   ```
   Fill in `DATABASE_URL`, `DATABASE_SSL_CA`, `MIGRATION_DATABASE_URL`, `APP_ORIGIN`, and generate `ADMIN_PASSWORD_HASH`:
   ```bash
   pnpm admin:password
   ```
   *(Optional)* Set `NEXT_PUBLIC_WHATSAPP_URL` if you want a WhatsApp feedback link in the footer.

3. Run database migrations:
   ```bash
   pnpm migrate
   ```

4. Start the development server:
   ```bash
   pnpm dev
   ```

### Verification

```bash
pnpm typecheck
pnpm test
pnpm build
```

## Privacy & Content Note

This repository contains the Prehall application code, database schema migrations, and test suite. Private question banks and third-party study materials are excluded via `.gitignore` (`data/private/`) and are managed separately through the `/admin` import workflow.

## License

[MIT](LICENSE)
