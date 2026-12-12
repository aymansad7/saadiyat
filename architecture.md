# Saadiyat Resale Hub — architecture

## Existing platform

React 19, Tailwind 4 and Wouter render the existing luxury real-estate interface. Express and tRPC provide authenticated server APIs. Drizzle uses the existing managed MySQL-compatible database, shared by Preview and production. Preserve current typography, visual identity, community/card layouts, EmailGate, Master-only Other Aldar access and field-level owner/pricing permissions. The platform-managed development command is `pnpm dev`, serving the existing Express/Vite application on port 3000. Build remains `pnpm build`; no framework or dependency replacement is involved.

Developer source snapshots live in `server/data`, with validated complete imported project objects retained in `inventory_imported_projects` and overlaid by `mergeImportedAldarProjects`. `inventorySync` records scoped source-state and price history separately from NAS listings. OneDrive is the existing private archival/backup destination. Tests must isolate any database writes from the production database.

## The Grounds / Arden 1 capture

`theGroundsArdenOfficialCapture` reads the official public page's unit payload without sorting it, then checks each source location against the public same-origin `/api/unit-detail` endpoint and validates the exact link returned by `/api/unitSearch`. Bounded concurrency retains source-array result positions. AED 1/zero/blank values are excluded, and reservation-only `CALLBACK_ONLY` responses never become selling prices.

The importer validates the complete 796-unit phase and refuses replacement of any existing registry. Its sync is scoped to `other/the-grounds`. A verified baseline copy keeps existing baseline-only sync and global search behavior intact without a database migration. The frontend adds Official API order only for source-ordered projects and reuses all existing card/detail routes. Arden uses Dubai → The Grounds → Arden 1; the official link resolver preserves the nested phase and uses stored, exact verified links.

This change does not create a new schedule, broaden access, infer map coordinates or alter owner/resale records. Source evidence remains private and is archived to the approved OneDrive root separately from public website source control.
