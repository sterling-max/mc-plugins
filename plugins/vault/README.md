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

## Release 0.1.1 — host security adaptation

Requires the forthcoming MC 0.9.10 host. Hide notes and previous-secret history from passive previews and metadata; preserve stored records and direct Edit access. Native in-app verification is pending.

## Release 0.1.2 — complete catalog package

Bundle the catalog presentation and original lock icon; declare README. Existing record identities, encrypted storage and passive secret-history protection are retained. Optional screenshots are omitted until captured in the actual app.

Validate and package with the Plugin Author kit using `--official-release` and `-OfficialRelease`. Output: `vault-0.1.2-store.mcx`. Submit this single archive; no separate image or metadata upload is needed.
