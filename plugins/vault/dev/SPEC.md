# Vault Plugin Spec

Status: active development spec

## Goal

Expose Max Commander Secret Vault records through the orthodox filesystem model:

- categories as folders
- secrets as files
- create/edit/copy/delete through explicit plugin UI and item actions

## Security Model

- Requires `secure.vault`.
- Uses host-provided namespaced storage under `plugin:vault:`.
- Does not receive or process the MC master password; unlock remains a host/settings responsibility.
- Does not persist plaintext secrets in plugin config or plugin files.
- Uses `clipboard.write` only for explicit Copy Secret actions.
- `readFile()` returns a redacted summary and never reveals the secret value.

## UI Model

- Requires `pluginUiVersion: 2`.
- Uses contextual dialogs:
  - `dashboard`: vault status and category counts
  - `create`: new secret form
  - `edit`: edit secret form
  - `confirm`: delete confirmation

## Deferred

- DPAPI / Windows Hello backend for MC core.
- Dash DPAPI vault import.
- Clipboard auto-clear.
- Structured core vault records beyond the current plugin-owned JSON payloads.
