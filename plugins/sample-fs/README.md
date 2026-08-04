# Sample FileSystem Plugin

This plugin demonstrates the capabilities of **FileSystem** plugins in Max Commander.

## Features
- **Virtual File System**: Browse a mock hierarchy at `sample://`.
- **Custom Columns**: Added a "Rating" column with full i18n support.
- **Thumbnails**: On-the-fly generation of thumbnails for media items.
- **Path Resolution**: Friendly display names in the address bar (Breadcrumbs).
- **Metadata**: Displaying extra fields in the file list.
- **Settings Schema**: Demonstrates plugin settings fields managed by Max Commander.
- **Dashboard UI**: Shows declarative `header`, `group`, `text`, `progress`, `button`, and `input` blocks.

## Manifest Notes
- Declares `filesystem.read` because it provides panel contents.
- Declares `ui.dashboard` because it exposes `getUI()` and `handleUIAction()`.
- Uses `preferredViewMode: "thumbnails"` so panels switch to thumbnail mode when entering `sample://`.

## Packaging
From Max Commander's plugin tools, package the `sample-fs` folder into `plugins/packed/sample-fs.mcx`.
Only direct files in the plugin folder are included, so development notes should live under a subfolder such as `dev/`.
