# UI and client state
<!-- codemap-id: devidian-rw-manager/ui -->

## Responsibility

Routes, server management, maps and player workflows. React context coordinates authentication and configured storage.

## Source and tests

- [`App`](../../src/App.tsx) assembles providers and routing. [Pages](../../src/pages/) and [components](../../src/components/) contain user workflows.
- [Public player names](../../src/hooks/usePublicOnlinePlayers.ts) supplement incomplete exports on the player list and server player tab, one request at a time. Other pages use existing server counts for navigation. [Request tests](../../src/test/player-list-page.test.tsx).
- [Responsive catalogs](../../src/catalog.css) adapt the server and player lists and detail tabs to available width. [Card sorting](../../src/components/CatalogSort.tsx) shares the desktop sort handlers.
- [Theme initialization](../../index.html) and the [provider](../../src/main.tsx) share the local `rwm-theme` preference. [Sidebar](../../src/components/AppSidebar.tsx) selects the mode and [global styles](../../src/index.css) define semantic colors. [Mobile browser audit](../../scripts/mobile-audit.mjs) exercises responsive layouts and themes.
- [Marketplace offers](../../src/components/MarketplaceOffers.tsx) owns the shared offers dialog and table used by the map and [global marketplace](../../src/components/GlobalMarketplaceTab.tsx). Map selection and portal placement remain in [AdminMapTab](../../src/components/AdminMapTab.tsx).
- [Server Gallery](../../src/components/ServerGallery.tsx) shares its image viewer with the [gallery map layer](../../src/components/GalleryMapLayer.tsx) in server details and embedded maps. It groups screenshots using [map marker grouping](../../src/lib/mapMarkerGroups.ts), including images at identical coordinates.
- [Cross-server gallery](../../src/pages/GalleryPage.tsx) shares the card and viewer, links to the originating gallery and resolves optional map focus from current public images. [Interaction tests](../../src/test/cross-gallery.test.tsx).
- [Trader management](../../src/components/traders/TraderManagement.tsx) appears in [server details](../../src/components/ServerDetail.tsx) only after Shop reports enabled or disabled status. [Trader panels](../../src/components/traders/TraderPanels.tsx) open the existing map at a read-only position. [Offer files](../../src/components/traders/OfferFiles.tsx) share a draft across JSON and [visual editing](../../src/components/traders/VisualEditor.tsx). [Game data](../../src/components/traders/GameData.tsx) supplies item selection and recipe browsing. [Recipe prices](../../src/components/traders/RecipePrices.tsx) compares ingredient prices by file and variant.
- [Contexts](../../src/context/) and [hooks](../../src/hooks/) hold state and subscriptions. [Translations](../../src/i18n/) provide labels.
- [UI tests](../../src/test/) cover screens, state and interaction. See [integration](integration.md) for backend calls.
