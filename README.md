# Nursing Practice (NMCN CBT Platform)

A mobile-first, full-stack Computer-Based Testing (CBT) web application built for nursing council exam preparation. Powered by **Next.js (App Router)**, **TypeScript**, **plain CSS**, and **Supabase PostgreSQL** with Row Level Security (RLS).

## Features

- **Realistic CBT Exam Engine:** 250-question tests, 120-minute server-side timer, 70% pass mark, shuffled question order and per-attempt option tokens.
- **Anti-Leak Architecture:** Answer keys and rationales are never sent to the browser before submission. All grading happens server-side against immutable attempt snapshots.
- **Offline & Refresh Resilience:** Answers and remaining time persist across refreshes and temporary network drops, with a compiled service worker for offline shell caching.
- **Results & Paginated Review:** Server-side scoring separating incorrect vs. skipped questions, with 10-item paged review and per-question reporting.
- **Admin Dashboard (`/admin`):** Protected by salted `scrypt` password authentication, supporting bulk JSON/CSV question import, review/verification workflows, CBT builder & publisher, analytics, audit logs, and feedback triage.
- **Feedback & Question Reporting:** Built-in footer feedback modal, per-question issue reporting on results pages, honeypot & per-device rate limiting, and optional WhatsApp support link.

## Tech Stack

- **Framework:** Next.js 16 (App Router), React 19, TypeScript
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

This repository contains the application code, database schema migrations, and test suite. Private question banks and third-party study materials are excluded via `.gitignore` (`data/private/`) and are managed separately through the `/admin` import workflow.

## License

[MIT](LICENSE)
