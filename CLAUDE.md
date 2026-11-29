# Rifas — Project Architecture Reference

## Overview
Raffle platform with public page (`index.html`) and obfuscated admin panel (`x7k9m2p4q8w1n5v3.html`). Backend: Supabase (PostgreSQL + Auth + Storage + Realtime + Edge Functions). Deploy: Vercel.

---

## Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | Vanilla HTML/CSS/JS (single-file apps), Dopamine UI design system (glassmorphism, animations, themes) |
| Config | `config.js` — central config with validation, currencies, payment methods, network/feature policies |
| Backend | Supabase: PostgreSQL, Auth (email/password), Storage (images), Realtime (orders), Edge Functions (RPC) |
| Database | Tables: `raffles`, `orders`, `tickets`, `app_settings`, `admin_users`, **`ticket_history` (new)** |
| Auth | RLS policies (9 policies): anon INSERT on orders/tickets, authenticated SELECT own, admin ALL |
| Business Logic | RPC functions: `raffle_sold`, `set_order_status`, `draw_cryptographic_winner`, `admin_search_buyers`, `clean_expired_orders`, `is_admin` |
| Deploy | Vercel with hardened CSP (nonces, strict-dynamic, require-trusted-types-for) |
| CI/CD | GitHub private repo + PAT authentication |

---

## Current State (as of 2026-11-29)

### ✅ Phase 0 Complete — Critical Blockers Fixed

**Code Refactoring:**
- `config.js`: Removed duplicate `ADMIN_PATH`, added RFC1918 detection (10.x, 172.16-31.x, 192.168.x)
- `index.html`: Fixed `throw 'CFG'` → `throw new Error()`, removed circular `SETTINGS` self-reference
- `x7k9m2p4q8w1n5v3.html`: **Major deduplication** — removed duplicate `login()`, `home()`, realtime subscription, `</style>`, `#fx-layer` div (~113 lines removed)
- `vercel.json`: CSP hardened — removed `unsafe-inline`, added `strict-dynamic`, pinned `cdn.jsdelivr.net`, added `require-trusted-types-for 'script'`

**Database (executed via Supabase SQL):**
- 9 RLS policies on `orders` and `tickets` (anon INSERT, authenticated SELECT own, admin ALL)
- `ticket_history` table created with immutable audit triggers (10 triggers)
- RPC grants for anon/authenticated roles

**Security:**
- Publishable/anon key only in frontend (no service_role)
- CSP with nonces, trusted-types, pinned domains
- RLS as primary authorization (ADMIN_PATH is navigation only)

---

## Project Structure

```
Rifas/
├── index.html                    # Public raffle page (~2500 lines)
├── x7k9m2p4q8w1n5v3.html         # Admin panel (~1800 lines, deduplicated)
├── config.js                     # Central config (~280 lines)
├── vercel.json                   # Vercel headers + hardened CSP
├── CLAUDE.md                     # This file
├── node_modules/                 # (ignored)
├── package.json                  # (ignored)
└── package-lock.json             # (ignored)
```

---

## Key Conventions

- **Config access**: `window.CFG` (frozen, non-writable) with `SB_URL`, `SB_KEY`, `BRAND`, `ADMIN_PATH`, `CURRENCIES`, `PAYMENT_METHODS`, `NETWORK`, `FEATURES`, `normalizeCurrency()`, `formatMoney()`
- **Supabase client**: `const sb = supabase.createClient(SB_URL, SB_KEY)` in both HTML files
- **Settings**: Loaded via `loadSettings()` → `SETTINGS` global, cached in `localStorage.app_settings_cache`
- **Theme system**: CSS custom properties (`--ac`, `--ac2`, `--custom-bg`) + `theme-*` body classes
- **Realtime**: Single channel `admin-live-orders` (orders table) + debounced `home()` refresh
- **Error handling**: Never throw strings — always `throw new Error('message')`

---

## Next Steps — Phase 1/2 (2027 Plan)

### Phase 1: Modern Architecture
- Migrate to Vite + TypeScript + TanStack Query + Lit components
- Replace single-file HTML with component-based structure
- Add proper testing (Vitest + Playwright)

### Phase 2: Innovation
- AI-assisted raffle creation (copy, images, pricing)
- Optimistic UI with Realtime sync + conflict resolution
- Offline-first PWA (service worker, IndexedDB, background sync)

### Phase 3: Scale
- Multi-tenant organizations with row-level isolation
- Edge Functions for draw verification + webhooks
- Observability (Sentry, custom metrics)

---

## Useful Commands

```bash
# Local dev (static)
npx serve .

# Deploy to Vercel
vercel --prod

# Git workflow
git add -A && git commit -m "message" && git push origin main
```

---

## Related Memories
- [[rifas-phase0-complete]] — Phase 0 execution summary
- [[rifas-sql-phase0]] — SQL for RLS, ticket_history, RPC grants
- [[rifas-supabase-connection]] — Supabase connectivity verified

*Generated: 2026-11-29 | Commit: accc282*