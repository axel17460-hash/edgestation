# Builds WoW Menu Keys from WowMenuKeys.cs, adds it to the Start menu and starts it.
# With -Remove, takes all of that away. No administrator rights, nothing outside your user folder.
param([switch]$Remove)
$ErrorActionPreference = 'Stop'

$folder = Join-Path $env:LOCALAPPDATA 'WowMenuKeys'
$exe = Join-Path $folder 'WowMenuKeys.exe'
$shortcut = Join-Path ([Environment]::GetFolderPath('Programs')) 'WoW Menu Keys.lnk'

Get-Process WowMenuKeys -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $exe } | ForEach-Object {
    $_.Kill()
    $_.WaitForExit()
}

if ($Remove) {
    if (Test-Path $shortcut) { Remove-Item $shortcut }
    if (Test-Path $exe) { Remove-Item $exe }
    if ((Test-Path $folder) -and -not (Get-ChildItem $folder)) { Remove-Item $folder }
    Write-Host 'WoW Menu Keys is removed.'
    exit
}

New-Item -ItemType Directory -Force $folder | Out-Null
if (Test-Path $exe) { Remove-Item $exe }
$source = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'WowMenuKeys.cs'))
Add-Type -TypeDefinition $source -ReferencedAssemblies 'System.dll' -OutputAssembly $exe -OutputType WindowsApplication

$link = (New-Object -ComObject WScript.Shell).CreateShortcut($shortcut)
$link.TargetPath = $exe
$link.Description = 'Presses the menu keys of the WoW Menus widget'
$link.Save()
Start-Process $exe
Write-Host 'Done. WoW Menu Keys is running, and the widget starts it by itself from now on.'
