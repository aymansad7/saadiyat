# Saadiyat Resale Hub — architecture

## Existing platform

React 19, Tailwind 4 and Wouter render the existing luxury real-estate interface. Express and tRPC provide authenticated server APIs. Drizzle uses the existing managed MySQL-compatible database, shared by Preview and production. Preserve current typography, visual identity, community/card layouts, EmailGate, Master-only Other Aldar access and field-level owner/pricing permissions. The platform-managed development command is `pnpm dev`, serving the existing Express/Vite application on port 3000. Build remains `pnpm build`; no framework or dependency replacement is involved.

Developer source snapshots live in `server/data`, with validated complete imported project objects retained in `inventory_imported_projects` and overlaid by `mergeImportedAldarProjects`. `inventorySync` records scoped source-state and price history separately from NAS listings. OneDrive is the existing private archival/backup destination. Tests must isolate any database writes from the production database.

## The Grounds complete source capture

`theGroundsAllPhasesOfficialCapture` reads the parent source and the official Arden 1/2 phase arrays without sorting, verifies their exact identities against the parent, and retains Arden 3B in parent-array order when its phase route returns 404. All 1,601 source locations are checked against the public same-origin `/api/unit-detail` endpoint and the exact `/api/unitSearch` response. Bounded concurrency preserves result positions. The original Arden 1 initial-capture helper remains backwards-compatible.

Each unit stores its canonical name/location, per-phase and parent API sequence, raw public source record, normalized areas including garage, source action, exact search response and phase publication flag. AED 1/zero/blank amounts are excluded. Reservation-only CALLBACK_ONLY/RESERVE_NOW responses never become selling prices. Uniform raw Available source labels carry an explicit generic flag; presentation, aggregates and search use neutral/unverified state unless operational availability is known.

The expansion importer validates coverage before writing, merges by exact canonical identity, refuses removals or changed source-location identities and preserves previous operational/owner/custom fields and known prices. Ledger state is preserved before running the existing scoped `other/the-grounds` sync. The complete source project is also persisted in the bundled baseline, without changing other project objects, so global search and baseline-only sync see all three phases.

The existing protected `/aldar-other/the-grounds/:phase/:unit` routes render the same source unit and resale controls. Official links validate full phase/type/number identity against stored verified records. Arden 1/2 exact links retain their nested phase; unpublished Arden 3B uses the verified Grounds parent fallback. Source evidence is stored outside the repository and privately archived in the approved OneDrive root. No new schedule, database migration, map-coordinate inference or access broadening is introduced.
