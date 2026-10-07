# Sample Filesystem

An offline developer reference for canonical virtual folders, custom columns, breadcrumbs, thumbnails, text reads, and binary copying.

Browse `sample://`: Docs contains a Markdown document; Media contains a tiny generated PNG; config.json contains clearly identified demonstration data. Sizes match the bytes returned by readFile. Missing paths report errors. The dashboard explains that this example has no service connection.

## Permissions
- `filesystem.read`: list and read generated virtual content.
- `ui.dashboard`: display the host-rendered explanatory dashboard.

No server, account, credential, network, or real storage service is used. No fabricated video stream or simulated cloud connection.

## Compatibility
Target minimum MC 0.9.10, Windows. Automated provider tests cover listing, direct stat, copying, folder sizes, breadcrumbs, and missing paths. Native UI smoke is pending.

## Release 1.1.1
Bundle the required store icon and catalog metadata in one self-contained .mcx.

### Previous changes in 1.1.0
Canonical paths, accurate content and sizes, Plugin UI v2, explicit compatibility, and honest offline behavior replace the legacy mock integration.
