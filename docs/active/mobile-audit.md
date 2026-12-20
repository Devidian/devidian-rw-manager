# Manager mobile audit · 20 December 2026

Baseline f7178cc. The cross-server gallery has a separate candidate check below. These findings are backlog items. No fixes to existing layouts were applied.

## Method and coverage

Playwright Chromium with touch enabled, English labels and local synthetic API responses. Portrait P1 = 320×568, P2 = 390×844. Landscape L1 = 568×320, L2 = 844×390. Sizes are CSS pixels. Every row below was visited at all four sizes. P1 and L2 used the light system preference, P2 and L1 dark. The existing shell has a single dark palette under both preferences. Test data included a public server, simulated login and superadmin, a sample account, image metadata and map bounds. No real identities, tiles, live relay or writes. Screenshots are viewport captures. The gradient is a test JPEG.

We compared document, main and inner scroll widths, inspected visible controls and exercised navigation, the account state dropdown, gallery tab and viewer, layer collapse and Leaflet zoom. Width alone misses content clipped by fixed-height overlays. No document-wide horizontal scroll was observed. The main pane can still overflow independently.

| Routes | Observed state and limits |
| --- | --- |
| /, /serverliste, /teilnehmen | Signed-in empty dashboard, guest redirect to list, one row with sortable columns, participation instructions. [List](mobile/320-serverliste.png) |
| /server/:id | Overview and gallery with map capability, JPEG detail, unavailable server. Players tested with 61 records. Statistics and global market exercised with failed data responses. Plugins, events, bosses, config and owner-only flows were unavailable or untested. [Tabs](mobile/568-tab.png) |
| /spielerliste, /player/:id, /statistiken | Empty online list, profile without history, period/date filters and unavailable series. [Empty](mobile/320-spielerliste.png) · [Filters](mobile/320-statistiken.png) |
| /global-intercom, /chat/:serverId, /embedded-chat/:serverId | Missing configuration and [availability check](mobile/320-chat_one.png). No connected chat, message history or keyboard submission. |
| /embedded-map, /embedded-map/:serverId | Unavailable without ID, active Leaflet controls with synthetic bounds, layer error and [zoom after collapse](mobile/568-zoom.png). No real tiles, pinch performance, authenticated layer contents or marker overlap validation. |
| /admin/users, /admin/server-duplicates, /profile | Empty and populated user table, state dropdown, empty duplicate groups, [profile form](mobile/390-profile.png). No account mutation, merge preview, token generation or destructive dialogs. |
| /setup, /auth/login | Setup error and configured redirect, Steam entry and [privacy link](mobile/568-auth_login.png). |
| /auth/steam/callback and /auth/steam/callback appended to /embedded-map/:serverId, /chat/:serverId and /embedded-chat/:serverId | Missing callback parameters and return routes only. Successful provider redirects untested. |
| /imprint, /privacy, /terms, /community-rules, /report, unknown URL | Legal text, reporting instructions and 404 return link. External destinations not followed. |

## Prioritized backlog

Critical means a blocked primary workflow without a workaround. High covers obscured primary actions, medium covers recurring friction and low covers minor polish. No critical issue was verified.

| Priority and ownership | Reproduction and evidence | Suggested fix and acceptance |
| --- | --- | --- |
| High · ServerDetail | Open a server with gallery and map tabs. At P1, P2 and L1 the main pane measures 681 px wide inside 320, 390 and 568 px. [Header actions](mobile/320-server_one.png) and [later tabs](mobile/568-tab.png) extend past the edge. Without the map fixture the pane still reached 509 px on both portrait sizes. L2 also reproduced at 588 px available with the desktop sidebar expanded. | Wrap actions below the name. Constrain the tab strip to its own scroll region with an active-tab reveal. Assert main scrollWidth equals clientWidth across capability combinations. |
| High · AdminMapTab shared with embedded maps | Open [L1](mobile/568-embedded-map_one.png) or [L2](mobile/844-embedded-map_one.png) with authenticated layers expanded. Gallery starts at y=433 and ends at 453, below both viewport bottoms. The absolute panel has no independent vertical scroll. Compare [P1](mobile/320-embedded-map_one.png). | Limit panel height to available map height, scroll its content and leave zoom and dismissal accessible. Verify the last layer toggles without panning the map. |
| Medium · shared navigation | Open the [drawer at L1](mobile/568-menu.png). Branding and account controls leave just two navigation entries visible before scrolling. The sidebar trigger measures 28×28. | Compact the short-height header/footer, enlarge the hit area toward 44 px and indicate more links below. Retest signed in with admin entries. |
| Medium · shared dialog and footer | Open [image detail at L1](mobile/568-viewer.png). The 16 px close icon has little touch padding. The shared footer links measure 16 px high and login privacy 14 px. | Extend clickable padding, keep targets separated, and verify dismissal and link selection by touch at P1 and L1. Preserve intentional vertical dialog scrolling. |
| Medium · list and administration tables | At P1 [server list](mobile/320-serverliste.png) shows only the first column. Its 270 px inner area scrolls through 935 px of content. [User administration](mobile/320-dropdown.png) uses 220 px for 698 px. L2 with sidebar still hides later columns. Sorting and dropdowns are touch accessible. | Keep intentional table scrolling. Add an edge cue or sticky identifier and prioritize status/actions. Keep selects inside the viewport. |
| Medium · ServerDetail player search and paging | At P1 open Players with 61 rows, choose [page 2](mobile/320-page2.png) then enter Tester 60. The [filtered result](mobile/320-filtered.png) resets correctly to page 1 of 1 but the input shrinks to the search icon beside the database badge. The page count wraps to three lines. Compare [L1](mobile/568-page2.png). | Stack the badge below a full-width search field. Wrap the page-size group as a unit and enlarge arrow targets. Verify the current query remains legible while typing. |
| Medium · shared theme | Compare [P1](mobile/320-serverliste.png) with [P2](mobile/390-profile.png) or change system preference. The shell remains dark. | Establish a global light token set and test cards, map controls, popovers and portals in both modes. Keep the existing dark default available. |
| Low · Global Intercom | Disable relay configuration at P1. The [long configuration key](mobile/320-global-intercom.png) extends outside the notice card. | Wrap long tokens anywhere or replace the technical detail with a short unavailable message. |
| Low · shared toast, source review | In src/components/ui/toast.tsx the close control starts transparent and appears on group hover or focus. A touch user has no persistent visual cue. Runtime reproduction with a lasting toast remains pending. | Expose dismissal on coarse pointers. Verify touch dismissal without hover. |

## Candidate and remaining acceptance

The new /gallery route was checked separately at all four sizes plus 1280×800 with both system preferences. [Dark card](mobile/320-gallery.png) and [light viewer](mobile/390-viewer.png) use local gallery colors. Refresh, viewer, origin navigation and map transition worked with fixtures. The existing server detail overflow remains at the destination.

Open validation includes physical iOS Safari and Android Chrome, browser chrome and safe areas, virtual keyboard, large text, German long labels, real login and permissions, populated charts and pagination, private server management, connected chat and real map gestures. Repeat P1/L1 after fixes with a large catalog, several result pages, a long server name and multiple image groups. Verify filters survive rotation and the active row and dialog actions remain reachable.
