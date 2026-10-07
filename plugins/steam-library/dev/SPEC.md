# steam-library store release specification

Canonical source: plugins/steam-library/plugin.json, index.js, README.md.
Target compatibility: MC 0.9.10 Windows; automated contracts verified, native UI/client smoke pending.
Read-only provider; explicit permissions listed in README. No external publication in provider tests.
Run node --test scripts/store-provider.test.mjs. Validate then package using installed author-skill scripts.
New version is immutable and must not overwrite legacy archives.
Store metadata, icons, and screenshots are published by the Sterling workflow; actual package identity/permissions/compatibility/hash/size derive from the archive. Never invent screenshot provenance or compatibility smoke results.
