# Saadiyat Resale Hub — product requirements

The existing protected real-estate platform manages developer inventory, separately maintained NAS resale listings, maps, owner records and approved OneDrive documents. Keep current website identity, routes, framework, database and access grants intact. Other Aldar inventory remains Master-only. Owner information, ownership documents, credentials and private source archives must not become public.

## Official inventory integrity

Each card, detail, search result and mapped unit must refer to the same exact canonical unit identity. Raw Aldar source state is separate from NAS operational/resale availability and municipal transaction history. Never infer Sold or Available from an absent source record, missing price or a New label. Green denotes confirmed Available, not New or a generic source label. AED 1, zero, blank or invalid amounts are not selling prices. Reservation amounts and project starting prices are not exact unit prices. Preserve prior data and scope imports to the projects actually captured; partial feeds must not remove unrelated or unseen units. Changes are recorded in the inventory history.

## The Grounds — all published source phases

Import all officially exposed The Grounds data from `https://world.aldar.com/uae/dubai/thegrounds`, updating the already imported Arden 1 and adding Arden 2 and Arden 3B as separate selectable phases under Dubai → The Grounds. Retain the canonical project slug `the-grounds` and phase slugs `arden1`, `arden2`, `arden3b`. The verified 15 December 2026 source covers 1,601 units: Arden 1 has 796, Arden 2 has 520, and Arden 3B has 285. Arden 1/2 phase pages are published; Arden 3B units are present in the parent source but its phase page returns 404.

The default ordering remains Official API order. Preserve each phase's original API array order and record parent-array sequence as well. Numeric/status/price sorting remains an explicit option and other projects retain their defaults. Exact Aldar links must match each unit's actual official unitSearch response, including distinct TH, SV and V identifiers where visible numbers overlap. Published phase links stay phase-specific. Unpublished Arden 3B must open the verified parent explorer, clearly identified as a fallback rather than an exact unit link.

Capture every public detail/search response, all unit fields, plots, suite/saleable/balcony/garage areas and floorplan/exploration flags without inventing missing media or map coordinates. Raw Available labels in the current uniform feed are explicitly generic and must not create green confirmed availability, live-stock totals or NAS listings. Preserve existing operational status and known prices when the source omits them. Unknown selling prices remain null; callback and reservation amounts are not selling prices.

Expansion is a verified non-destructive patch: retain all existing exact unit identities, owner/custom fields, NAS resale data, documents and access grants; record additions in the project-scoped inventory history. Keep the complete three-phase snapshot in both the imported registry and published baseline so later baseline syncs do not remove new phases. Archive original public evidence privately in the approved OneDrive folder. This update adds no new recurring schedule and does not broaden access.
