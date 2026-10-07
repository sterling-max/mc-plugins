# MC extension development workflow

MC owns runtime APIs, native panes/viewers/forms, permissions and installation. Develop plugin source in its own repository; installed copies and generated archives are not the source of truth. Filesystem plugins expose a useful hierarchy; tool plugins expose focused commands/forms. Both are self-contained JavaScript providers, not Node applications or arbitrary web panels.

## Start with the developer kit

The Max Commander Plugin Author kit contains the skill, API references, examples, validator and packer. AI-assisted development uses the skill in Codex, Claude Code or Gemini CLI; a developer can use the same documentation/scripts manually without an AI agent. MC's local Plugins settings implements skill installation; the official download/installed kit must match the host contract being targeted. This preparation targets forthcoming MC 0.9.10 and does not prove that those changes are deployed or in every installed kit.

Keep source under plugins/<stable-id>/:

~~~text
plugin.json       identity, version, compatibility, explicit permissions
index.js          self-contained runtime implementation
README.md         setup, permissions, limitations and verification
catalog.json      required when publishing in the official catalog
media/icon.png    original/licensed 512×512 static PNG for the catalog
media/screenshots/01.png   optional real native screenshots, consecutive 01..08
dev/SPEC.md       design, assumptions and test plan; not packaged
dev/test.mjs      relevant fixtures/tests; not packaged
~~~

Keep IDs/schemes stable across updates. Credentials use built-in secure.vault; installing the separate Vault plugin is unnecessary. Ordinary non-secret settings use the host schema/config APIs. Network, clipboard, shell, dialogs and mutation APIs need their specific permissions; direct-action APIs must run within a host-owned user action. Use MC's Markdown viewer for descriptions and host UI blocks for forms.

## Route A — private/local extension

1. Implement manifest, provider, README and relevant tests using the kit contract.
2. Run the kit's ordinary validator and packer. Ordinary local packages do not require catalog.json or store artwork.
3. Load the .mcx in MC Settings → Plugins, review permissions and enable it explicitly.
4. Test the actual installed copy: navigation, previews, settings/actions, missing configuration, denied permissions, offline/auth errors, disable/re-enable and restart.
5. Iterate in the source repository, rebuild and reinstall. Keep the source-copy staging helper for internal development only; it is not an official archive/media verification route.

From the kit directory:

~~~powershell
node ./scripts/validate-plugin.mjs <source-directory>
& ./scripts/pack-mcx.ps1 -PluginDirectory <source-directory>
~~~

MC's ordinary Export to .mcx is an alternative export route for an installed plugin. A private package can later be promoted to the official format by completing Route B; there is no separate runtime implementation.

## Route B — official catalog extension

1. Complete catalog.json with category, short summary, user-facing Markdown description and changelog. Do not duplicate manifest identity/version/permissions in it.
2. Add media/icon.png. Optional screenshots must capture the real MC app and declare caption/native_capture provenance; omit screenshots until they exist. No external image uploads or URLs in the submission.
3. Run strict source validation and the official packer; it verifies both source and the actual ZIP. Or use MC's separate Export for store action against an installed source with all required assets.
4. Install that exact archive in the target host and collect native smoke evidence; static validation does not prove UX, remote service operation or credential safety.
5. Deliver one <id>-<version>-store.mcx to the Sterling catalog operator. No public self-service developer registration/approval workflow is established by this local implementation; admin publication belongs to the operator.
6. Sterling independently revalidates the archive, derives identity/size/SHA-256, extracts descriptions and images, and publishes immutable package/media resources after review and authorization. The developer does not supply hosting URLs or separate metadata files.
7. MC's catalog reads the published release, displays description/media/version/date, and delegates explicit Install/Update to the host permission-review flow. Updates preserve settings and vault namespaces.

~~~powershell
node ./scripts/validate-plugin.mjs <source-directory> --official-release
& ./scripts/pack-mcx.ps1 -PluginDirectory <source-directory> -OfficialRelease
node ./scripts/validate-plugin.mjs <id>-<version>-store.mcx --official-release --archive
~~~

An official package also works for direct local installation. Export does not publish. Passing strict package validation is structural eligibility; release approval also requires behavioral/security/native checks. See [OFFICIAL_PLUGIN_PACKAGE.md](OFFICIAL_PLUGIN_PACKAGE.md) for exact image, text, ZIP and compatibility limits.

## Updates and repository convention

Increment the version before changing any published bytes, including description/icon edits. A published id/version is immutable; never rebuild different bytes under it. Keep changelog, manifest and archive filename coherent. Repeat relevant tests, strict packaging and native smoke, then submit the new single archive through the same review path.

This repository retains one latest official archive per plugin in plugins/packed/. All ten now have the official source/media shape. scripts/prepare-store-publication.mjs discovers every canonical plugin and creates an internal archive-only operator batch. That batch and generated review files are not extra developer submissions. Publication is held pending the target host, native checks and explicit approval. qBittorrent/YTS optional credentials still need modernization before release; complete catalog packaging does not hide that limitation.

### Public release selection

The current public batch contains nine plugins. YTS remains personal/local and is excluded by the generator, even when its complete local archive exists. qBittorrent 0.1.3 supersedes the prior config-credential release blocker with verified direct-action Vault migration; native/service checks remain separate. Screenshots are optional and will be supplied by Max later; changing a published package to add them requires a new version.
