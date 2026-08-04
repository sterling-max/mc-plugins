# Shared Plugin Conventions

## Repository structure

- Put every plugin in `plugins/<plugin-id>/`.
- Keep the folder name, manifest `id`, scheme, and `.mcx` filename aligned.
- Keep distributable files at the plugin root: `plugin.json`, `index.js`, and `README.md`.
- Put specifications, tests, fixtures, and implementation notes under `dev/`; these are not packaged.
- Put knowledge shared by multiple plugins in this `docs/` folder.

## Runtime baseline

- Author filesystem plugins as self-contained worker scripts.
- Prefer read-only behavior and the minimum required permissions.
- Return complete canonical scheme paths from every filesystem method.
- Treat remote failures as explicit errors; an empty list means an existing empty directory.
- Keep remote-list caches bounded and short-lived.
- Never keep binary downloads in long-lived caches.

## Tooling baseline

Plugins in this repository are authored against Max Commander Plugin Author skill `1.1.0` and its Max Commander `0.9.1` contract baseline.

Validate and package with the scripts shipped by that skill. Generated packages belong under `plugins/packed/`.

