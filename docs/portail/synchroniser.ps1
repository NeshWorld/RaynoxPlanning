# Copie le portail, les livrables et les maquettes dans un dossier de publication.
# Usage : .\synchroniser.ps1 -Destination <dossier>
param([Parameter(Mandatory = $true)][string]$Destination)

$conception = Join-Path $PSScriptRoot '..\conception'
if (Test-Path $Destination) { Remove-Item -Recurse -Force $Destination }
New-Item -ItemType Directory -Force (Join-Path $Destination 'docs\rapports'), (Join-Path $Destination 'maquettes') | Out-Null

Copy-Item (Join-Path $PSScriptRoot 'index.html') $Destination
Copy-Item (Join-Path $conception '*.md') (Join-Path $Destination 'docs')
Copy-Item (Join-Path $conception 'rapports\*.md') (Join-Path $Destination 'docs\rapports')
Copy-Item (Join-Path $conception 'maquettes\*.html') (Join-Path $Destination 'maquettes')
Get-ChildItem $Destination -Recurse -File | ForEach-Object { $_.FullName.Substring($Destination.Length + 1) }
