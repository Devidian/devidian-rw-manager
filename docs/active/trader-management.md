# Trader management

The server detail tab is hidden for unavailable or unsupported servers. An explicit disabled status confirms support and displays the setting hint. Only enabled status permits data requests.

The visual editor checks recipes by result and variant. It batches ingredient names in one read and excludes the open file. The browser remembers whether to include built-in defaults, complete and tier catalogs per server. No offer data is stored in browser preferences. Clothing colors are read-only. Canceling a tab switch keeps the draft.

The Manager frontend owns a server detail tab for verified administrators. It depends on the Manager backend trader endpoints, the shared live socket and OZ Shop. Shop owns file revisions, economic validation, clothing and persistence. Positions and balances are display-only.

- [x] Scope access, requests and subscriptions by authenticated server session.
- [x] Implement traders, stock, clothing, cycles, files, dual editor, game data and map focus.
- [x] Verify authorization loss, outdated responses, conflicts, failed writes and reconnects.
- [x] Run TypeScript, lint, tests and build. All 181 tests passed. Lint reported 45 warnings and no errors. The mocked browser preview covered seven screens at 390 and 1280 pixels in both themes.
- [ ] Exercise the connected Development workflow on mobile and desktop in both themes.

Preserve unknown offer fields. Keep drafts on validation and revision errors. Never retry a mutation automatically. Missing game icon bytes use placeholders. Roll back by disabling management in Shop and reverting the frontend before backend changes.

## Visual offer editor

The editor keeps all fields in the JSON document and exposes only the current Shop settings. Units per trade control the size of one transaction. Initial stock applies to newly initialized offers. Use the trader's Stock tab to modify current inventory.

The authenticated Shop operation `previewTraderOffer` supplies currency codes and calculates prices from one draft offer after a short delay. Assigned traders use their own current stock and effective currency. An unassigned offer uses initial stock and the server's fallback currency. Stock changes invalidate the preview. Switch to JSON to inspect legacy fields.
