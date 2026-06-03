# Frontend Architecture

The frontend is still a static app with no bundler, but the directory layout is now grouped by responsibility:

- `frontend/js/core/`
  - App state, persistence, main UI orchestration, canvas rendering
- `frontend/js/rendering/`
  - Three.js and other rendering-specific code
- `frontend/js/utils/`
  - Shared browser utilities such as language and localized image helpers
- `frontend/js/features/`
  - Product-specific features such as magical titles
- `frontend/js/ai/`
  - Provider/model configuration for AI-backed features
- `frontend/js/ui/`
  - UI-only helpers and icon glue
- `frontend/styles/`
  - Stylesheets

Current status:

- The repo is no longer a flat set of root-level frontend files.
- `frontend/js/core/app.js` is still the largest remaining monolith and should be the next split target.

Recommended next extraction order from `frontend/js/core/app.js`:

1. `core/state.js`
2. `core/storage.js`
3. `features/screenshots.js`
4. `features/text.js`
5. `features/elements.js`
6. `features/popouts.js`
7. `rendering/canvas.js`

That next step can be done incrementally while keeping plain script tags and without introducing a build process.
