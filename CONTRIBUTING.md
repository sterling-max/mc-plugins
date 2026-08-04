# Contributing to Max Commander Plugins

Thank you for considering a Max Commander plugin contribution. This repository is public, but its plugin collection and the Max Commander Plugin Store are curated by the maintainers.

Submitting code does not guarantee acceptance into this repository or publication in the Plugin Store. Those are separate maintainer decisions.

## Contribution paths

- **New plugin:** add one complete plugin under `plugins/<plugin-id>/`.
- **Existing plugin:** keep the change focused and preserve its public identity and paths.
- **Shared contract or documentation:** explain which plugins and workflows are affected.
- **Security issue:** do not open a public issue with exploit or credential details. Use [GitHub Security Advisories](https://github.com/sterling-max/mc-plugins/security/advisories/new).

Only repository maintainers can merge contributions. External contributors work in a fork and submit pull requests.

## Before authoring

1. Install Max Commander `0.9.1` or newer.
2. Install Codex, Claude Code, or Gemini CLI if you want AI-assisted authoring.
3. In Max Commander, open **Settings → Plugins → Install Agent skill** and install the **Max Commander Plugin Author** skill for your agent.
4. Read the [Plugin Development Runbook](docs/PLUGIN_DEVELOPMENT_RUNBOOK.md) and [Shared Plugin Conventions](docs/common-plugin-conventions.md).
5. Check existing plugin IDs and open pull requests before choosing a stable lowercase hyphen-case ID.

## Required plugin structure

```text
plugins/<plugin-id>/
├── plugin.json     manifest, capabilities, and explicit permissions
├── index.js        self-contained worker runtime
├── README.md       setup, permissions, compatibility, and limitations
└── dev/
    └── SPEC.md     contract, paths, operations, tests, and deferred work
```

Keep development notes, tests, and fixtures under `dev/`. Do not commit generated `.mcx` packages, logs, caches, local paths, or credentials.

## Required local validation

Use the validator and packer installed with the Max Commander Plugin Author skill:

```powershell
node <skill-directory>\scripts\validate-plugin.mjs plugins\<plugin-id>
powershell -NoProfile -ExecutionPolicy Bypass -File <skill-directory>\scripts\pack-mcx.ps1 -PluginDirectory plugins\<plugin-id>
```

Load the generated `.mcx` through **Max Commander → Settings → Plugins → Load Plugin (.mcx)** and smoke-test the installed package, not only the source folder.

At minimum, test the relevant empty, loading, success, offline, authentication, pagination, large-file, error, disable/re-enable, and application-restart paths. State the tested Max Commander version in the plugin README and specification.

## Review gates

### Contract and architecture

- Folder name, manifest ID, filesystem scheme, and package name are stable and aligned.
- The plugin uses Max Commander panes, dialogs, viewers, operations, theme, and accessibility surfaces instead of shipping a parallel UI.
- Filesystem plugins return complete canonical paths and implement the required provider methods.
- Runtime changes increment the manifest version and document compatibility.

### Security

- No live API keys, tokens, passwords, cookies, private keys, personal paths, or credentials are present anywhere in the contribution.
- Manifest permissions exactly match the APIs used; dangerous permissions are justified in the README and specification.
- Secrets are never exposed through paths, metadata, file contents, logs, errors, thumbnails, stream URLs, or clipboard writes without direct user action.
- Internet and localhost access are constrained, time-bounded, and handle offline, timeout, authentication, rate-limit, and malformed-response cases.
- Clipboard, shell, execution, write, delete, and rename operations happen only after an explicit user action.
- Destructive actions are clearly labeled, confirmed, and verified against the external system.

### Quality and product fit

- The plugin provides a useful filesystem model or focused tool workflow.
- Empty, loading, success, and failure states are understandable and actionable.
- Caches are bounded; paths and identifiers remain stable; errors do not leak implementation details.
- The README explains setup, every requested permission, tested MC version, known limitations, and unsupported scenarios.
- The contributor has the right to submit the code and the integration does not encourage bypassing access controls or violating an external service's terms.

## Pull request procedure

1. Fork `sterling-max/mc-plugins`.
2. Create a focused branch in your fork.
3. Add or update one plugin and its documentation.
4. Run the validator, build the `.mcx`, and smoke-test it in Max Commander.
5. Push the source change without generated packages or credentials.
6. Open a pull request against `master` and complete every applicable template section.
7. Respond to maintainer review and update the same pull request until it is approved or closed.

Pull requests require maintainer approval. Reviews may request architectural, security, UX, legal, documentation, or maintenance changes beyond static validator output.

## Approval outcomes

- **Changes requested:** the proposal remains open while specific issues are addressed.
- **Approved for the repository:** source may be merged into `master` under the MIT license.
- **Approved for the Plugin Store:** a separate release decision confirms packaging, compatibility, supportability, and product fit.
- **Declined:** maintainers may close submissions that are unsafe, duplicative, unmaintainable, legally problematic, outside product scope, or not ready for long-term support.

Repository acceptance does not promise Plugin Store publication, promotion, compatibility forever, or a release schedule. Store listings may be delayed, withheld, or removed when security, compatibility, maintenance, or policy requirements are no longer met.

## Licensing

This repository is licensed under the [MIT License](LICENSE). By submitting a contribution, you agree that it may be distributed under the same license and confirm that you have the right to provide it.
