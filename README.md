# Alivio 1.3.0 — Tiny Apps, Discover and step help

This is a complete update to the existing Alivio PWA, not an independent demo. It retains the same original assets, routes, existing templates, and IndexedDB name. The new app can read schema-1 backups; new backups use schema 2.

## Changes
- Tiny Apps: evidence-first 5-part playbook from the supplied Marketing Against the Grain video, extended into 11 actionable project checklist steps. Create a fresh project or append the checklist to an existing project without replacing its tasks.
- Recommended websites on all existing and new step detail screens, including Paystack, PayPal, Payfast, and Payhip.
- Discover: 12 offline starter ideas and optional AI-generated suggestions, with saved/liked/skipped feedback and sales-count learning for ideas converted to projects.
- Ask AI about this step: optional in-app answer on every project step. Copy-prompt options remain for use without API setup. Live answers stay in the current browser session.
- No new emoji decoration. Existing Wishes data remains unchanged.
- Bumped service-worker cache to 1.3.0 so the installed PWA can detect the update.

## Updating GitHub
Use a review branch based on the current main branch. Upload the changed source and new files in the correct directories; do not upload this ZIP as a file to the app. Review the changes, open a pull request from that branch into main and merge only after approval. GitHub Pages can then deploy the update using its existing publishing configuration; on the phone open Alivio and tap Update when the banner appears. Back up in the app before merging. Do not uninstall the PWA or clear browser data.

Changed or new paths: index.html, css/style.css, js/app.js, js/logic.js, js/tiny.js, js/discover.js, sw.js, README.md, api/README.md, api/worker.mjs, api/wrangler.toml, tests/logic.test.cjs, tests/render.test.cjs, tests/worker.test.mjs. Other source/assets are unchanged.

## AI setup
See [api/README.md](api/README.md). Live AI is not enabled merely by merging the GitHub update. API billing and separately deployed private server are required. No secrets should ever be saved into GitHub, backups or the app.
 
## Verification
Run with Node:
- node tests/logic.test.cjs
- node tests/render.test.cjs
- node tests/worker.test.mjs

These verify data cleaning, backup import/merge, keeping existing checklist data, website links, local ranking, UI rendering/actions in a lightweight execution harness, and mocked API responses and security checks. Full browser and phone testing is still needed before release. The live API has not been called.
