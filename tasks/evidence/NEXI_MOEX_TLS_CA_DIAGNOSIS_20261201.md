# NEXI — MOEX USD/RUB HTTPS transport diagnosis (2026-12-01)

## Verified from canonical VM
- NEXI source: `backend/src/market/moex-usdrub.adapter.ts` requests `https://iss.moex.com/iss/engines/currency/markets/selt/boards/CETS/securities/USD000UTSTOM.json` through existing `requestMarketProvider` and preserves a 10s abort timeout, source-specific history/fallback and explicit OPEN/CLOSED market-session semantics.
- DNS resolved `iss.moex.com` to `85.118.181.24` and TCP port 443 connected. Normal verified `curl` failed exit 60 with `SSL certificate problem: self-signed certificate in certificate chain`; Node `fetch failed` logs historically lacked this cause.
- TLS certificate subject `CN=*.moex.com`, issuer `Russian Trusted Sub CA`, parent `Russian Trusted Root CA`; leaf expires 2027-04-06. Presented root SHA256 fingerprint `D2:6D:2D:02:31:B7:C3:9F:92:CC:73:85:12:BA:54:10:35:19:E4:40:5D:68:B5:BD:70:3E:97:88:CA:8E:CF:31`. OpenSSL verify return code 19. The certificate root is not in the VM default CA bundle.
- One explicit **diagnostic-only** `curl -k` GET returned HTTP 200 with JSON body (~995 bytes), showing reachability if certificate verification is disabled. This MUST NOT be copied into production code or runtime configuration.
- Official Moscow Exchange Aug/Sep 2026 notice: https://www.moex.com/n103531 (and https://www.moex.com/en/keeping-access-to-moex-services) confirms official migration to Russian national root and resulting third-party API TLS failures; official CA reference https://www.gosuslugi.ru/crt. The current root SHA presented over the unverified endpoint alone is not out-of-band assurance of policy suitability.

## Engineering disposition
- Root cause of direct MOEX `fetch failed` from THIS VM is missing CA trust, not demonstrated Redis/SQLite contention, wrong market instrument, or a broken Backend endpoint.
- No automatic system-wide CA installation, no `NODE_TLS_REJECT_UNAUTHORIZED=0`, no insecure `rejectUnauthorized:false`, no provider substitution or trading price-authority change.
- Trusting a national root affects financial API authenticity; prefer independently verified certificate material and a MOEX-only trust boundary. Native Node global fetch has no configured per-host CA owner in NEXI; adding `undici`/dispatcher as a dedicated dependency would be a separate scoped implementation with source and deployment constraints.
- All Backend/Admin/Public services were inactive. No financial operation, deployment, database writes or trust-store changes.
- Remaining MOEX phase is blocked on appropriate trust-policy approval and a version-specific minimal implementation; not evidence of persistent functional feed failure after the TLS cause is corrected.
