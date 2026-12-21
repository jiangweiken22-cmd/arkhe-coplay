# Security Policy

## Supported Releases

| Release | Supported |
| :--- | :---: |
| `1.0.x` (`main`) | Yes |

---

## Built-In Security Boundaries

ArkheCoplay runs third-party HTML5 indie games and micro-apps, so runtime isolation and package inspection are treated as first-class security boundaries:

1. **Upload Package Guard (`api/services/package-service.ts`)**:
   - Inspects `.ZIP` and `.HTML` uploads before extraction or storage.
   - Enforces file count (`<= 1,500`), total uncompressed size (`<= 500 MB`), single-file size (`<= 100 MB`), and compression ratio limits (`<= 250x` above `1 MB` to block Zip Bombs).
   - Rejects Unix symlinks, relative path traversal (`..`), absolute paths, Windows drive letters, duplicate normalized paths, and dangerous executable or server script extensions (`.php`, `.jsp`, `.asp`, `.sh`, `.bat`, `.exe`, `.dll`, `.py`, `.rb`, `.jar`, etc.).
2. **Opaque-Origin Runtime Sandbox (`api/routes/runtime.ts`)**:
   - Serves playable builds under strict Content-Security-Policy and iframe `sandbox="allow-scripts allow-pointer-lock allow-forms allow-modals"` (**never `allow-same-origin`**), isolating hosted works from platform cookies, `localStorage`, and authenticated APIs.
   - Draft works are restricted to their owning creator or platform administrators (`HTTP 403` for anonymous visitors).
3. **Storage & Session Integrity**:
   - Local object reads/writes validate HMAC-signed expiration URLs (`403` on tampered or expired signatures).
   - Server wall-clock clamping (`clampReportedSeconds`) prevents forged play-duration submissions on the 60-second playtester bounty gate.

---

## Production Hardening Checklist

When deploying ArkheCoplay on a public network:

- Set a strong, high-entropy `APP_SECRET` (never keep the default local placeholder).
- Set `ALLOW_DEV_QUICK_LOGIN=false` so preset local demo accounts cannot be used in production.
- Place the service behind an HTTPS reverse proxy (Nginx, Caddy, Cloudflare, or cloud load balancer).
- If serving user-uploaded runtime content at scale, consider routing `/api/runtime/*` through a dedicated sandbox subdomain in addition to the built-in opaque-origin CSP sandbox.

---

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities (such as sandbox escapes, ZIP traversal bypasses, authentication flaws, or split-ledger manipulation).

Instead, report vulnerabilities privately via **GitHub Security Advisories**:

- **Private Advisory Submission**: https://github.com/jiangweiken22-cmd/arkhe-coplay/security/advisories/new

Include:
- The affected route, service file, or endpoint;
- Minimal reproduction steps or proof-of-concept payload;
- Expected impact and any suggested remediation.

We review private security reports promptly and coordinate disclosure once a verified fix is published.
