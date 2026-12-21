# Contributing to ArkheCoplay (源创)

Thank you for contributing to **ArkheCoplay (源创)** — the self-hostable launch, playable discovery, co-creation, crowdfunding, and revenue-split platform for indie games and micro-apps.

---

## Core Engineering Principles

1. **100% Zero-GPL Commercial Cleanliness**:
   - Every npm dependency and every built-in sample work (`db/seed-content/`) must use commercial-friendly permissive licenses (`MIT`, `Apache-2.0`, `BSD`, `ISC`, `0BSD`).
   - Do not introduce GPL, AGPL, LGPL, or non-commercial dependencies, binaries, or sample assets.
2. **Sandbox & Upload Security Invariants**:
   - Hosted `.ZIP` and `.HTML` works run inside `api/routes/runtime.ts` with strict Content-Security-Policy and `sandbox="allow-scripts allow-pointer-lock allow-forms allow-modals"`. **Never add `allow-same-origin`** to user-uploaded runtime iframes.
   - Package validation in `api/services/package-service.ts` must continue rejecting Zip Bombs, Unix symlinks, path traversal, duplicate paths, and server/executable extensions.
3. **Exact Integer Basis-Point Accounting (`10000 bps`)**:
   - All single-title unlocks, Coplay Pass subscriptions, crowdfunding pledges, and brand contest sponsorships settle through the integer Largest Remainder split engine in `contracts/coplay.ts`. Never use floating-point currency math.
4. **Honest Documentation**:
   - Describe features in clear, plain human language aligned with actual running code, and state engineering boundaries transparently.

---

## Local Development Setup

### Option A: Node.js (`>= 20`)

```bash
git clone https://github.com/jiangweiken22-cmd/arkhe-coplay.git
cd arkhe-coplay

# Installs dependencies, bootstraps 41 SQLite tables, seeds 9 sample works + 3 demo accounts, and starts on port 3300
npm run local:up
```

Open `http://127.0.0.1:3300`.

### Option B: Docker Compose

```bash
docker compose up -d --build
```

SQLite data and uploaded packages persist in `./data`.

---

## Mandatory Verification Before Opening a Pull Request

Every pull request must pass all four checks cleanly (matching `.github/workflows/ci.yml`):

```bash
npm run lint    # ESLint static & React 19 hooks check (0 errors, 0 warnings)
npm run check   # Full TypeScript type-check (tsc -b)
npm test        # Vitest automated suite (84+ tests)
npm run build   # Vite client bundle + PWA + Node server bundle (dist/boot.js)
```

---

## Pull Request Workflow

1. Fork the repository and create a focused branch from `main`.
2. Add or update unit/integration tests (`api/*.test.ts`, `src/lib/*.test.ts`, `verifier/**`) for any behavioral, security, or split-ledger change.
3. Run `npm run lint && npm run check && npm test && npm run build` locally and confirm all four exit with `0`.
4. Open a pull request filling out `.github/PULL_REQUEST_TEMPLATE.md`.

By contributing to ArkheCoplay, you agree that your contributions will be licensed under the [MIT License](./LICENSE).
