# Agent Instructions: Personal-Profile-Prototype (`taichi112.works`)

Workspace-specific invariants for Next.js App Router + Prisma + AI Bridge micro-apps. Global monorepo rules live in root `../../GEMINI.md`.

## Strict TypeScript & Coding Standards
- **ZERO `any` TYPE:** `any` and `as any` are strictly forbidden (enforced by ESLint `@typescript-eslint/no-explicit-any`). Type unknown runtime data as `unknown` and narrow with Zod or type guards.
- **Completeness & SSOT:** Check responsive Desktop/Mobile, Dark/Light themes, and Shared Contracts (`app/lib/**`) together when modifying features. Keep UI minimalist with standard Tailwind CSS utilities and `lucide-react` icons only (zero emojis).

## Verified Stack & Boundaries
- **Stack:** Next.js 16 (App Router) + React 19 + TS 5.9 + PostgreSQL 16 + Prisma (`./node_modules/.bin/prisma` 5.22 pinned for schema validation/client) + NextAuth v5 + Fumadocs MDX (`/docs`) + Tailwind CSS 4 + Bun.
- **Package Manager:** Bun only (`bun.lock` is canonical; never run `npm install` or modify `package.json` without approval).
- **Protected Files (Explicit Approval Required):** `.env*`, `auth.ts`, `Dockerfile`, `docker-compose*.yml`, `.github/workflows/deploy.yml`, `next.config.ts`, `source.config.ts`. Never read or expose real secret values.

## AI Bridge, Circuit Breaker & PII Firewall (Mandatory for LLM Routes)
- Route all LLM endpoints (`app/api/**`, `app/services/**`) through `executeGeminiBridge` (`generateObject`) or `runWithCircuitGuard` (`streamText` / external SDKs) + `redactPiiPayload` / `redactPiiString` from `@/app/lib/ai/bridgeRuntime.ts`.
- Register every `routeKey` in `KNOWN_AI_BRIDGE_ROUTES` (`@/app/lib/ai/healthContract.ts`) and pass `{ routeKey }` into redaction helpers for bounded `O(routes)` telemetry at `/api/health/ai-bridge`.
- Preserve the optional-whitespace Thai honorific PII regex (`/(?:นาย|นางสาว|นาง)\s*[\u0E01-\u0E4EA-Za-z]{2,}(?:[ \t]+[\u0E01-\u0E4EA-Za-z]{2,})?/g`), scrub audit logs via `sanitizeAuditDetail`, enforce `8_000ms` client `AbortController` timeouts + `AUTO`/`LOCAL_ONLY` fallback toggles, and keep `app/lib/ai/` free of `bun:*` imports.
- Report token usage inside `runWithCircuitGuard` `execute(abortSignal, helpers)` via `helpers.reportUsage(...)`, treat `BUDGET_EXCEEDED` global status as `DEGRADED`, and return HTTP `200` `FALLBACK_TRIGGERED` envelopes on upstream outages or budget caps.
- In `tests/mini-apps/`, import `{ mockGenerateObject, mockStreamText, registerAiSdkMocks }` from `tests/mini-apps/helpers/aiSdkMock.ts` (never define per-file `mock.module("ai", ...)`) and reset injected state stores/archives (`null`) in `afterEach`.

## Database & Verification Commands
- **Prisma Schema Changes (Approval Required):** Never edit applied migrations. Validate inside `workspaces/Personal-Profile-Prototype/`:
  `./node_modules/.bin/prisma validate && ./node_modules/.bin/prisma generate`
- **Dev / Integration / Gate:** `bun run dev`, `bun run build`, `bun run lint`, `bun run integration:http-crud`, and root `bun run verify:gate --cwd workspaces/Personal-Profile-Prototype --scope <domain> --tests <files>`.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
