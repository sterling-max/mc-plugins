# Sample Tool

An offline developer reference for Command Palette integration, host-rendered Plugin UI v2, and simulated progress.

Run **Sample Tool: Open example**, then **Run progress example**. The example reports 50% and then 100%; it does not measure CPU, memory, system health, or external service status.

## Permissions
- `commands.palette`: register the example command.
- `ui.dialog`: open its host-rendered tool dialog.
- `ui.dashboard`: provide the tool UI.

No network, account, credential, local filesystem access, or settings are required.

## Compatibility
Target minimum MC 0.9.10, Windows. Automated tests cover command routing, UI labels, and progress actions. Native UI smoke is pending.

## Release 1.1.1
Bundle the required store icon and catalog metadata in one self-contained .mcx.

### Previous changes in 1.1.0
Modern Plugin UI v2 and compatibility metadata; removes misleading telemetry and unused endpoint settings.
