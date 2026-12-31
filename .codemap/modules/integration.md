# Backend and live integrations
<!-- codemap-id: devidian-rw-manager/integration -->

## Responsibility

Client storage, API and live-event integration. Backend owns the corresponding server-side API. Read both implementations when changing a contract.

## Source and tests

- [Storage adapters](../../src/lib/storage.ts), [authentication API](../../src/lib/authApi.ts), and [server live client](../../src/lib/serverLive.ts) provide client entry points.
- [Auth context](../../src/context/AuthContext.tsx) shares the private `showSystemOfferFiles` preference across servers and saves it via `PATCH /api/auth/self/offer-files`. The [offer files](../../src/components/traders/OfferFiles.tsx) and [assignment panel](../../src/components/traders/TraderPanels.tsx) use Shop's `editable` flag.
- The [catalog hook](../../src/hooks/useServers.ts) refreshes and expires discovery-only REST observations. The [statistics page](../../src/pages/StatisticsPage.tsx) consumes the optional anonymous hourly buckets alongside participating-server history.
- [Events tab](../../src/components/EventsTab.tsx) uses the [session event store](../../src/lib/eventsLive.ts) and shared status socket for bounded per-server memory and session counts across routes. [Tests](../../src/test/events-live.test.tsx) exercise filtering and authorization loss.
- [Map live subscription](../../src/hooks/useMapLiveSubscription.ts) and [map live client](../../src/lib/mapLive.ts) consume live map updates.
- The [embedded map](../../src/pages/EmbeddedMapPage.tsx) forwards the `allowSat=1` opt-in to the server-specific public data endpoint and uses its optional satellite metadata in the shared map controls.
- [Map live tests](../../src/test/map-live.test.ts) and [admin mapping contract tests](../../src/test/admin-mapping-contract.test.ts) exercise client behavior.

- [Shop administration](../../src/lib/traders.ts) uses authenticated server-specific capability and operation endpoints. The visual offer editor requests Wallet currencies and read-only per-trader stock and prices via `previewTraderOffer`. [Session access](../../src/hooks/useTraderAccess.ts) and [trader subscriptions](../../src/lib/traderLive.ts) share the server status socket. [Tests](../../src/test/trader-management.test.tsx) cover denial, stale responses, targeted stock updates, conflict handling and uncertain writes.
- [Game definitions](../../src/lib/gameDefinitions.ts) and [definition selection](../../src/components/DefinitionSelect.tsx) provide authenticated item, NPC and clothing retrieval and searchable equipment selection for the [Bosses editor](../../src/components/BossesTab.tsx), which gates name-group editing by server capability and preserves draft revisions.

- [Server Gallery API](../../src/lib/gallery.ts) reads paginated public metadata and builds Manager image URLs. [Availability](../../src/hooks/useServerGallery.ts) gates the Gallery tab and guest map layer. [Thumbnail loading](../../src/hooks/useGalleryThumbnail.ts) limits concurrent requests and cancels them when the image leaves the page. [Tests](../../src/test/server-gallery.test.tsx) cover image loading and cluster selection.
- `fetchSamples` sends prior server/image pairs to `POST /api/data/gallery/random` and validates each returned card independently.
- The [shared Advanced Chat view](../../src/components/AdvancedChat.tsx) handles authenticated subscriptions in server detail and the [standalone and embed routes](../../src/pages/AdvancedChatPage.tsx).
- [Chat metadata](../../src/components/ChatMetadata.tsx) displays origin and language using tooltips and bundled flag assets.

## Dependencies

- `rw-manager-backend/api` — REST data and storage modes. [Storage adapter](../../src/lib/storage.ts)
- `rw-manager-backend/live` — live WebSocket subscription. [Map subscription](../../src/hooks/useMapLiveSubscription.ts)
- `rw-girs/relay` — browser WebSocket client for chat and server presence. [Call site](../../src/context/GlobalIntercomContext.tsx)
