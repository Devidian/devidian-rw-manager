# Server Gallery

The Manager frontend displays approved screenshots in server details and, when enabled, as a layer on the existing map including embedded guest maps. Each marker represents one screenshot or a group of nearby screenshots.

The OZ Server Gallery plugin owns capture, moderation and consent. The Manager backend owns the guest API and verifies publication independently for image requests. This frontend probes availability and uses the public Manager URLs for metadata and images.

- [x] Add a server detail tab with incremental loading and lazy thumbnails.
- [x] Share the full-size viewer with the map layer and provide selection within clustered markers.
- [x] Use the existing coordinate conversion and marker grouping. Handle multiple screenshots at identical coordinates.
- [x] Add German and English labels.
- [x] Validate the frontend build and cover the guest API boundary, loading and cluster selection with automated tests.
- [x] Guest browsing, map focus and cluster selection verified on the RC. The user accepted mobile and desktop presentation and controls and confirmed live withdrawal of image approval.
- [ ] Verify the disabled gallery state through the paired Manager.

Map tiles follow the existing server-to-map association. Verify that association after a world switch. Reverting the frontend code removes the tab and layer without affecting stored images or the Manager backend.
