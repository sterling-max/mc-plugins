# Vault Plugin

Status: development plugin

The Vault plugin exposes Max Commander's secure vault as an orthodox virtual filesystem.

## Layout

```text
vault://
vault://Login/
vault://Login/GitHub.secret
vault://Key/OpenAI API.secret
vault://Server/Production VPS.secret
vault://Other/Recovery Codes.secret
```

Categories are folders. Secrets are files. Opening `+ New Secret.action` in a category opens a plugin UI v2 form for a new record in that category.

## Security

The plugin requires `secure.vault`. It does not write plaintext secrets to plugin config or local plugin files. Secret records are stored through Max Commander's namespaced Secret Vault API under the `plugin:vault:` key prefix.

The current backend is Max Commander's master-password vault. The plugin can use its namespaced storage only after the vault is already unlocked by MC; plugin JavaScript never receives the master password. A future Windows-native backend can keep the same plugin API while using DPAPI and Windows Hello/PIN in core.

## Actions

- `Vault: Open` command navigates to `vault://`.
- `Vault: New Login Secret` opens the creation form.
- Secret file actions include edit, copy secret, and delete.
- Secret rotation appends the previous secret value to notes.
