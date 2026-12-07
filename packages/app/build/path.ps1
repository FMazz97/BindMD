# Adds or removes a folder in the user's PATH (HKCU\Environment), keeping %VARIABLES% unexpanded.
# Run by the installer and the uninstaller: -Add <folder> (a copy already there is not duplicated), -Remove <folder>.
param([string]$Add = '', [string]$Remove = '')
$key = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Environment', $true)
$old = [string]$key.GetValue('Path', '', [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames)
function Norm([string]$p) { $p.Trim().TrimEnd('\').ToLowerInvariant() }
$drop = @(@($Add, $Remove) | Where-Object { $_ } | ForEach-Object { Norm $_ })
$parts = @($old -split ';' | Where-Object { $_.Trim() -and ($drop -notcontains (Norm $_)) })
if ($Add) { $parts += $Add }
$new = $parts -join ';'
if ($new -ne $old) {
  if ($new) { $key.SetValue('Path', $new, [Microsoft.Win32.RegistryValueKind]::ExpandString) }
  else { $key.DeleteValue('Path', $false) }
}
$key.Close()
