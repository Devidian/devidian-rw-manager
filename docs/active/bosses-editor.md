# Bosses editor

## Objective and constraints

Provide a verified server administrator with an online Bosses and loot editor. The game server owns configuration and validation. Preserve unknown attributes and protect unsaved changes. Definition selectors are reusable and independent of Bosses.

## Work

- [x] Integrate capability-gated server tab and authenticated API.
- [x] Build boss and loot group forms with create, duplication, deletion and conflict handling.
- [x] Add reusable definition retrieval and selectors.
- [x] Run build, lint, type check and automated tests.
- [x] Validate the editor in a browser against the isolated Development game server.
- [x] Verify loot-group display-name persistence against the game server.
- [x] Guard browser history navigation for unsaved drafts.

## Risks and validation

Mixed versions, disconnected servers, authorization changes, uncertain request timeouts and concurrent updates must be shown without assuming success. Confirm normal and failing requests against the backend contract and run frontend checks. Native integration requires the complete Development stack.

## Evidence

2026-12-04: Frontend build succeeded. Existing suite passed 142 tests, and focused tests verify explicit duplication save, copied loot references, unknown attribute preservation and timeout reconciliation. Lint completed with warnings. Cross-service and native acceptance remain open.

2026-12-04: Mutation responses require a valid revision and payload before the draft is marked saved. A malformed success response is treated as an uncertain outcome. Capability changes are scoped to the selected server, and withdrawn capability disables mutations while retaining the draft. Focused tests cover these cases.

Final frontend checks on 2026-12-04 passed the build, TypeScript, 147 tests and lint with 44 warnings. CodeMap validation reported no errors and three change-review warnings. An isolated browser connected to the native Development clone opened the water boss and successfully duplicated, saved and deleted a temporary boss while preserving its loot references.

## Name groups and equipment

- Name groups are shown when the server advertises their independent capability. Drafts retain their revision and survive capability withdrawal. The server remains authoritative for references and saved identifiers.
- Weapons use the item catalogue and each outfit uses the clothing catalogue. Unknown existing IDs remain visible. Missing catalogues disable the corresponding equipment controls. Empty and absent outfit lists retain their distinct meanings.
- The sidebar sections can be collapsed independently without discarding the active draft.

## Isolated Development gateway

The static test gateway serves the Vite output directly. Build this candidate
with the gateway's actual `VITE_BASE`, `VITE_FIXED_BACKEND_URL` and feature
settings. The standard production build uses placeholders for runtime
substitution by the Manager frontend server. Verify that the static
candidate loads in a browser and that its script and stylesheet requests
return those assets.
