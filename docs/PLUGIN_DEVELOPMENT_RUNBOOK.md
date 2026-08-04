# Plugin Development Runbook

Status: current

This repository is the canonical source for Max Commander plugins. Max Commander itself owns the
plugin runtime, permissions, host APIs, UI surfaces, packaging format, and installed-plugin
directory. Do not develop plugins inside the Max Commander host repository.

## Layout

```text
mc-plugins/
  plugins/<plugin-id>/       Version-controlled source
  plugins/<plugin-id>/dev/   Specs, fixtures, and tests; excluded from packages
  plugins/packed/            Generated .mcx packages; ignored by Git
  docs/                      Shared plugin conventions and decisions

mc/
  plugins/<plugin-id>/       Ignored runtime installation used by the development app
```

## Create Or Change A Plugin

1. Read the host contract at `mc/docs/reference/plugin_agent_contract.md` and the bundled
   `max-commander-plugin-author` skill.
2. Create or update `plugins/<plugin-id>/plugin.json`, `index.js`, `README.md`, and
   `dev/SPEC.md` here.
3. Validate from the MC host repository:

   ```powershell
   node docs/reference/skills/max-commander-plugin-author/scripts/validate-plugin.mjs D:\Personal\source\mc-plugins\plugins\<plugin-id>
   ```

4. Package the plugin:

   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File D:\Personal\source\mc\docs\reference\skills\max-commander-plugin-author\scripts\pack-mcx.ps1 -PluginDirectory D:\Personal\source\mc-plugins\plugins\<plugin-id>
   ```

5. Install the development build into MC:

   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\install-dev-plugin.ps1 -PluginId <plugin-id>
   ```

6. Restart Max Commander or disable/re-enable the plugin so its Worker is recreated.
7. Run the plugin's contract, security, and scenario checks before committing the plugin source.

## Installation Rules

- `mc/plugins/` is an ignored runtime deployment directory, never a source-of-truth location.
- The installer copies only direct package files. `dev/` never reaches the app runtime or `.mcx`.
- The app's Settings > Plugins > Load Plugin flow remains the equivalent production installation
  path for a packaged `.mcx`.
- Do not copy secure values into source, README files, packages, or test fixtures. Use the
  namespaced secure vault API and declare `secure.vault` permission when needed.
- Increment the manifest version whenever the runtime contract changes. Repackage and reinstall
  after every version change.

## Release Checklist

1. Validate manifest, permissions, and runtime contract.
2. Test empty, loading, success, offline, authentication, pagination, large-file, and error paths
   relevant to the provider.
3. Confirm the plugin does not request broader permissions than it uses.
4. Package, install the package into a clean MC runtime folder, and smoke-test the installed copy.
5. Commit source and specifications here. Do not commit generated `.mcx` output unless a release
   process explicitly requires immutable binary artifacts.
