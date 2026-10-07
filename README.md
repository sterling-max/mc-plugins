<div align="center">

# ⚡ Max Commander Plugins

### Small extensions. Native workflows. A much bigger commander.

[![Max Commander](https://img.shields.io/badge/Max_Commander-0.9.10%2B-6C63FF?style=for-the-badge&logo=windows11&logoColor=white)](https://sterling.ltd/products/max-commander)
[![Plugin catalog](https://img.shields.io/badge/plugins-10-00BFA6?style=for-the-badge&logo=plug&logoColor=white)](#-plugin-catalog)
[![Plugin Store](https://img.shields.io/badge/Plugin_Store-approved_extensions-EC4899?style=for-the-badge&logo=windows-terminal&logoColor=white)](https://sterling.ltd/products/max-commander/plugins)
[![Authoring skill](https://img.shields.io/badge/authoring_skill-1.1.0-FF8A3D?style=for-the-badge&logo=openai&logoColor=white)](#-build-with-ai)
[![Platform](https://img.shields.io/badge/platform-Windows-258FFA?style=for-the-badge&logo=windows&logoColor=white)](https://sterling.ltd/products/max-commander)
[![License](https://img.shields.io/badge/license-MIT-F5C518?style=for-the-badge)](LICENSE)

Source-first plugins for [Max Commander](https://sterling.ltd/products/max-commander), the modern dual-pane file manager for Windows.
Each plugin is isolated, permissioned, independently documented, and packaged as a portable `.mcx` extension.

[Plugin Store](https://sterling.ltd/products/max-commander/plugins) · [Explore source](#-plugin-catalog) · [Submit a plugin](#-plugin-approval) · [Build with AI](#-build-with-ai) · [Read the docs](#-developer-map)

</div>

---

## 🧩 Plugin catalog

| | Plugin | What it adds | Kind |
|---:|---|---|---|
| 🧩 | [**MC Plugins**](plugins/mc-plugins) | Discover free plugins, preview descriptions and images, and request host-reviewed installation or updates. | Filesystem |
| ☁️ | [**GitHub Releases**](plugins/github-releases) | Browse public releases, versions, and downloadable assets as folders and files. | Filesystem |
| 🎬 | [**Jellyfin**](plugins/jellyfin) | Navigate a Jellyfin media library and open playable media from MC. | Filesystem |
| ⏬ | [**qBittorrent Monitor**](plugins/qbittorrent) | Inspect local qBittorrent activity, status, and torrent operations. | Filesystem |
| 🎮 | [**Steam Library**](plugins/steam-library) | Browse installed Steam games with artwork, metadata, and launch actions. | Filesystem |
| 🔐 | [**Vault**](plugins/vault) | Work with MC Secure Vault records through a redacted filesystem model. | Filesystem |
| 🍿 | [**YTS**](plugins/yts) | Discover films, inspect metadata, and hand selected magnets to local tools. | Filesystem |
| 🗂️ | [**Sample Filesystem**](plugins/sample-fs) | Reference implementation for virtual paths, metadata, thumbnails, and dashboards. | Example |
| 🛠️ | [**Sample Tool**](plugins/sample-tool) | Reference implementation for commands, dialogs, and host-rendered tool UI. | Example |

Every plugin folder owns its manifest, worker runtime, setup guide, and—where needed—its development specification. Start with the plugin's README to review configuration, permissions, and limitations.

## ✅ Plugin approval

This is a public but **curated** repository. Anyone may fork it and propose a plugin through a pull request; only maintainers can approve changes into `master`. A submission is never an automatic listing in this repository or the [Max Commander Plugin Store](https://sterling.ltd/products/max-commander/plugins).

### Review procedure

1. **Submit** — fork the repository, create one plugin or focused change, and open a pull request using the repository template.
2. **Contract review** — maintainers verify the manifest, stable paths, runtime APIs, permissions, package structure, documentation, and Max Commander compatibility.
3. **Security review** — maintainers check for embedded credentials, unnecessary permissions, unsafe network access, secret exposure, hidden side effects, and destructive actions without explicit confirmation.
4. **Quality review** — the plugin is validated, packaged, smoke-tested, and evaluated for useful UX, error handling, maintainability, and external-service/legal constraints.
5. **Repository decision** — maintainers may approve, request changes, or decline the contribution. Only merged source is part of this repository.
6. **Store decision** — publication to the Plugin Store is a separate maintainer decision based on release readiness, supportability, packaging, and product fit. A merged plugin is not automatically store-approved.

See [CONTRIBUTING.md](CONTRIBUTING.md) for the complete submission contract and review checklist.

For store publication, developers supply one self-contained `.mcx` containing code, manifest, README, catalog metadata, the required icon and any screenshots. Follow the [official package standard](docs/OFFICIAL_PLUGIN_PACKAGE.md); the publisher derives all listing content from the archive. Source contributions through pull requests remain a separate repository workflow.

## 📦 Install a plugin

Max Commander installs distributable `.mcx` packages:

1. Download an approved package from the [Plugin Store](https://sterling.ltd/products/max-commander/plugins), obtain it from its release, or [build it from source](docs/PLUGIN_DEVELOPMENT_RUNBOOK.md).
2. Open **Max Commander → Settings → Plugins**.
3. Select **Load Plugin (.mcx)** and choose the package.
4. Review the requested permissions, enable the plugin, and configure it from the same screen.

Generated packages live under `plugins/packed/` during development and are intentionally excluded from Git. Source remains the canonical artifact.

## 🤖 Build with AI

Max Commander ships the **Max Commander Plugin Author** skill: an AI authoring contract plus validation and packaging tools for building safe, native MC plugins. The current repository-owned kit targets the forthcoming Max Commander `0.9.10+` contract and supports local **Codex**, **Claude Code**, and **Gemini CLI** agents.

### Install the skill through Max Commander

1. Install at least one supported local AI agent: Codex, Claude Code, or Gemini CLI.
2. Open **Max Commander → Settings → Plugins**.
3. Open **Install Agent skill**.
4. Choose **Install to _agent_**, or **Install for All** when multiple agents are detected.
5. After installation, start a new agent task with:

   > Create a Max Commander plugin for an external system using the MC plugin contract.

The same menu reports the installed version and offers updates when a newer bundled skill is available.

### Authoring loop

```text
idea → spec → plugin.json + index.js → validate → package → install → smoke test
```

The host owns panes, navigation, viewers, dialogs, accessibility, destructive actions, and theme behavior. Plugins describe data and intent through explicit capabilities and permissions—without shipping a parallel UI framework.

## 🗺️ Developer map

| Resource | Use it for |
|---|---|
| [**Plugin Store**](https://sterling.ltd/products/max-commander/plugins) | Browse extensions explicitly approved for public distribution. |
| [**Contribution and Approval Policy**](CONTRIBUTING.md) | Submission procedure, security gates, review outcomes, and store eligibility. |
| [**Plugin Development Runbook**](docs/PLUGIN_DEVELOPMENT_RUNBOOK.md) | End-to-end create, validate, package, install, test, and release workflow. |
| [**Official Package Standard**](docs/OFFICIAL_PLUGIN_PACKAGE.md) | One `.mcx` submission with fixed catalog metadata and bundled PNG media. |
| [**Shared Plugin Conventions**](docs/common-plugin-conventions.md) | Repository layout, runtime baseline, naming, and tooling rules. |
| [**GitHub Releases v2 Authentication**](docs/github-releases-v2-authentication.md) | Design record for future authenticated GitHub access. |
| [**Official plugin documentation**](https://sterling.ltd/products/max-commander/docs) | Product-facing setup and platform documentation. |
| [`plugins/<plugin-id>/README.md`](plugins) | Plugin-specific setup, permissions, behavior, and limitations. |
| [`plugins/<plugin-id>/dev/SPEC.md`](plugins) | Contracts, scenarios, design decisions, and deferred work. |

```text
mc-plugins/
├── docs/                    shared contracts and development guidance
├── plugins/<plugin-id>/     independently versioned plugin source
├── plugins/packed/          generated .mcx packages (ignored)
└── scripts/                 local development helpers
```

## 🛡️ Trust model

- **Explicit permissions** — each `plugin.json` declares only the host capabilities it uses.
- **Source-first distribution** — plugin behavior is inspectable before packaging or installation.
- **No bundled credentials** — source, fixtures, logs, paths, and packages must never contain live secrets.
- **Contained networking** — internet and localhost access are separate permissions; the localhost bridge cannot call arbitrary remote hosts.
- **Conservative defaults** — plugins should remain read-only unless mutation is deliberate, visible, and tested.

Before contributing, run the skill validator, justify dangerous permissions in the plugin README and spec, and test authentication, offline, error, and empty states. Security issues can be reported privately through [GitHub Security Advisories](https://github.com/sterling-max/mc-plugins/security/advisories/new).

## ✨ Contributing

Plugin submissions are welcome through pull requests and are reviewed individually. Keep each change scoped to one plugin or one shared contract. Preserve stable plugin IDs and virtual paths, increment the manifest version for runtime changes, and never commit generated `.mcx` packages or local credentials.

Read [CONTRIBUTING.md](CONTRIBUTING.md) before submitting. The [development runbook](docs/PLUGIN_DEVELOPMENT_RUNBOOK.md) covers the implementation workflow; repository inclusion and Plugin Store publication remain discretionary maintainer decisions.

## 📄 License

Released under the [MIT License](LICENSE).

---

<div align="center">

Built for fast, keyboard-first work in **Max Commander**.

[Product](https://sterling.ltd/products/max-commander) · [Documentation](https://sterling.ltd/products/max-commander/docs) · [Plugin Store](https://sterling.ltd/products/max-commander/plugins)

</div>
