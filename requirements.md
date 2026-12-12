# Saadiyat Resale Hub — product requirements

The existing protected real-estate platform manages developer inventory, separately maintained NAS resale listings, maps, owner records and approved OneDrive documents. Keep current website identity, routes, framework, database and access grants intact. Other Aldar inventory remains Master-only. Owner information, ownership documents, credentials and private source archives must not become public.

## Official inventory integrity

Each card, detail, search result and mapped unit must refer to the same exact canonical unit identity. Raw Aldar source state is separate from NAS operational/resale availability and municipal transaction history. Never infer Sold or Available from an absent source record, missing price or a New label. Green denotes confirmed Available, not New. AED 1, zero, blank or invalid amounts are not selling prices. Reservation amounts and project starting prices are not exact unit prices. Preserve prior data and scope imports to the projects actually captured; partial feeds must not remove unrelated or unseen units. Changes are recorded in the inventory history.

## The Grounds / Arden 1 — 12 December 2026

Import the complete officially exposed Arden 1 release from `https://world.aldar.com/uae/dubai/thegrounds/arden1`, with all valid published unit prices and details, preserving the original API array order. Classify it as Dubai → The Grounds → Arden 1, using project slug `the-grounds` and phase/building slug `arden1`; do not merge any other phase or invent additional releases. The initial verified source covers 796 units: 728 Plex Houses and 68 Twin Villas, with 484 three-bedroom and 312 four-bedroom homes.

The default Arden inventory ordering is Official API order; numeric/status/price sorting remains an explicit user option and existing projects retain their defaults. Filtering retains the relative source order in that mode. Exact Aldar links must match each unit's official unitSearch response, including the different Twin Villa and Townhouse identifiers where visible numbers overlap. A fallback retains the Arden 1 phase path, not just the parent project.

A complete initial import requires verified coverage, distinct unit/location identities, exact source order and all public detail/link responses. Keep unpublished prices null and explain that request-callback/reservation-only responses do not publish selling prices. Store original source evidence privately in the approved OneDrive archive. Do not change NAS listings, owner records or access grants as part of this import. Retain the verified release in the baseline so later baseline syncs do not mark it removed. No additional recurring schedule is requested by this update.
