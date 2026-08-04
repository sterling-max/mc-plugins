# Sample Tool Plugin

This plugin demonstrates the capabilities of **Tool** plugins in Max Commander.

## Features
- **Global Commands**: Register commands in the Command Palette (Ctrl+P).
- **Tools Menu**: Launch directly from the Toolbar's Tools menu.
- **Dashboard UI**: A rich, interactive interface with headers, groups, progress bars, and inputs.
- **Host Dialogs**: Opens the plugin dialog surface through `API.appAPI.showDialog(id)`.
- **Host Notifications**: Uses `API.appAPI.showProgress()` for transient status messages.

## Manifest Notes
- Declares `commands.palette` because it exposes `getCommands()`.
- Declares `ui.dashboard` because it exposes `getUI()` and `handleUIAction()`.
- Declares `ui.dialog` because it calls `API.appAPI.showDialog(id)`.

## Packaging
From Max Commander's plugin tools, package the `sample-tool` folder into `plugins/packed/sample-tool.mcx`.
Only direct files in the plugin folder are included, so development notes should live under a subfolder such as `dev/`.
