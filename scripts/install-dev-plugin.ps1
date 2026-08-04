param(
    [Parameter(Mandatory = $true)]
    [ValidatePattern('^[a-z0-9][a-z0-9-]*$')]
    [string]$PluginId,

    [string]$PluginRoot,
    [string]$RuntimeRoot = 'D:\Personal\source\mc\plugins'
)

if ([string]::IsNullOrWhiteSpace($PluginRoot)) {
    $PluginRoot = Join-Path $PSScriptRoot '..\plugins'
}

$source = Join-Path $PluginRoot $PluginId
$manifest = Join-Path $source 'plugin.json'
if (-not (Test-Path -LiteralPath $manifest -PathType Leaf)) {
    throw "Plugin source is missing plugin.json: $source"
}

$validator = 'D:\Personal\source\mc\docs\reference\skills\max-commander-plugin-author\scripts\validate-plugin.mjs'
if (Test-Path -LiteralPath $validator -PathType Leaf) {
    & node $validator $source
    if ($LASTEXITCODE -ne 0) {
        throw "Plugin validation failed for $PluginId"
    }
}

$target = Join-Path $RuntimeRoot $PluginId
$staged = Join-Path $RuntimeRoot (".$PluginId.install-" + [guid]::NewGuid().ToString('N'))
$backup = Join-Path $RuntimeRoot (".$PluginId.backup-" + [guid]::NewGuid().ToString('N'))

New-Item -ItemType Directory -Path $RuntimeRoot -Force | Out-Null
New-Item -ItemType Directory -Path $staged -Force | Out-Null

try {
    Get-ChildItem -LiteralPath $source -File | Copy-Item -Destination $staged

    if (Test-Path -LiteralPath $target) {
        Move-Item -LiteralPath $target -Destination $backup
    }
    Move-Item -LiteralPath $staged -Destination $target

    if (Test-Path -LiteralPath $backup) {
        Remove-Item -LiteralPath $backup -Recurse -Force
    }
    Write-Output "Installed development plugin '$PluginId' to $target"
} catch {
    if ((Test-Path -LiteralPath $backup) -and -not (Test-Path -LiteralPath $target)) {
        Move-Item -LiteralPath $backup -Destination $target
    }
    throw
} finally {
    if (Test-Path -LiteralPath $staged) {
        Remove-Item -LiteralPath $staged -Recurse -Force
    }
}
