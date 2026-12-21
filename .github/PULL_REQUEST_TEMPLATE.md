## Summary

<!-- Describe what this PR changes and why in plain human language. -->

## Related Issue

<!-- Example: Closes #12 -->

## Affected Area

- [ ] Rings 1–2: Vertical Scroll-to-Play Feed / Package Guard / Runtime Sandbox
- [ ] Ring 3: 30s Lossless Trial / Coplay Pass / Checkout
- [ ] Ring 4: Browser 9:16 QR Recorder / 30-Day Referral Attribution / Traffic Pool
- [ ] Ring 5: 60s Playtester Annotator / Crowdfunding / Partner Contracts / `10000-bps` Split Ledger
- [ ] Rings 6–7: IP Racing Leaderboard / Series Universes / Brand Theme Contests
- [ ] Ring 8: Creator Studio / Iteration Tickets / One-Click Fork & Remix
- [ ] Operations Hub (`/ops`) / Docker / CI / Documentation

## Safety & Cleanliness Checklist

- [ ] **Zero-GPL verified**: All added dependencies or sample assets use permissive licenses (`MIT`, `Apache-2.0`, `BSD`, `ISC`, `0BSD`).
- [ ] **Sandbox isolation preserved**: No `allow-same-origin` added to third-party runtime iframes; upload package guard rules remain intact.
- [ ] **Exact integer ledger preserved**: Any split or payout change maintains exact `10000-bps` integer conservation.

## Local Verification (`4/4` Required)

- [ ] `npm run lint` passes (`0` errors, `0` warnings)
- [ ] `npm run check` passes (`tsc -b`)
- [ ] `npm test` passes (all Vitest suites green)
- [ ] `npm run build` passes (client + `dist/boot.js` bundle)
