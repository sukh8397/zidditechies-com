#requires -Version 5.1
<#
  Deploys the .com site to Cloudflare Workers (static assets).

  Why this exists
  ---------------
  Netlify blocks new deploys once the account credit limit is hit. Cloudflare
  Workers static assets serve the same files for free, and the domain already
  sits on Cloudflare DNS, so a zone route can point traffic at the Worker
  without changing any DNS record.

  What it does
  ------------
  1. Copies the repo (minus .git) to a temp build directory.
  2. Generates _redirects and _headers from netlify.toml, which stays the single
     source of truth for redirect rules.
  3. Adds the three rules that html_handling "none" needs (/, /insights, /insights/).
  4. Writes wrangler.jsonc and the worker script.
  5. Runs `wrangler deploy`.

  html_handling is "none" on purpose: Cloudflare's default rewrites /page.html
  to /page with a 308, which fights the site's .html canonicals and creates a
  redirect loop with the extensionless 301 rules.

  Usage
  -----
    powershell -NoProfile -ExecutionPolicy Bypass -File deploy\cloudflare.ps1

  Requires the Wrangler OAuth login (or CLOUDFLARE_API_TOKEN) plus a
  CLOUDFLARE_ACCOUNT_ID for the account that owns zidditechies.com.
#>

$ErrorActionPreference = 'Stop'

$repo = Split-Path -Parent $PSScriptRoot
$dst  = Join-Path ([System.IO.Path]::GetTempPath()) 'opencode\zt-cf-build'

if (Test-Path $dst) { Remove-Item $dst -Recurse -Force }
New-Item -ItemType Directory -Path $dst -Force | Out-Null

Get-ChildItem $repo -Force | Where-Object { $_.Name -notin @('.git', 'deploy', '.wrangler', '.netlify', 'node_modules') } | ForEach-Object {
    if ($_.PSIsContainer) { Copy-Item $_.FullName -Destination $dst -Recurse -Force }
    else { Copy-Item $_.FullName -Destination $dst -Force }
}

# The Ziddi Ladki case study is written but awaiting owner sign-off, so it must
# never reach production just because a deploy ran. Removing it here (rather than
# relying on git status) keeps a stray `deploy` from publishing it.
$withheld = Join-Path $dst "case-studies\ziddi-ladki.html"
if (Test-Path $withheld) {
    Remove-Item $withheld -Force
    Write-Host "Withheld case-studies/ziddi-ladki.html (awaiting sign-off)"
}

$toml = Get-Content (Join-Path $repo "netlify.toml") -Raw

# --- redirects -----------------------------------------------------------------
$blocks = [regex]::Matches($toml, '(?s)\[\[redirects\]\](.*?)(?=\[\[|\z)')
$lines = New-Object System.Collections.Generic.List[string]
$lines.Add("# Generated from netlify.toml - do not edit by hand")
$lines.Add("/  /index.html  200")
$lines.Add("/insights  /insights/  301")
$lines.Add("/insights/  /insights/index.html  200")
foreach ($b in $blocks) {
    $body   = $b.Groups[1].Value
    $from   = ([regex]::Match($body, 'from\s*=\s*"([^"]+)"')).Groups[1].Value
    $to     = ([regex]::Match($body, 'to\s*=\s*"([^"]+)"')).Groups[1].Value
    $status = ([regex]::Match($body, 'status\s*=\s*(\d{3})')).Groups[1].Value
    if (-not $status) { $status = "301" }
    if ($from -and $to) { $lines.Add("$from  $to  $status") }
}
[System.IO.File]::WriteAllText((Join-Path $dst "_redirects"), ($lines -join "`n") + "`n", (New-Object System.Text.UTF8Encoding($false)))

# --- headers -------------------------------------------------------------------
$hblocks = [regex]::Matches($toml, '(?s)\[\[headers\]\](.*?)(?=\[\[|\z)')
$hlines = New-Object System.Collections.Generic.List[string]
$hlines.Add("# Generated from netlify.toml - do not edit by hand")
foreach ($b in $hblocks) {
    $body = $b.Groups[1].Value
    $path = ([regex]::Match($body, 'for\s*=\s*"([^"]+)"')).Groups[1].Value
    if (-not $path) { continue }
    $hlines.Add($path)
    foreach ($m in [regex]::Matches($body, '(?m)^\s{4}([A-Za-z0-9\-]+)\s*=\s*"([^"]*)"')) {
        if ($m.Groups[1].Value -ieq 'for') { continue }
        $hlines.Add("  $($m.Groups[1].Value): $($m.Groups[2].Value)")
    }
    $hlines.Add("")
}
[System.IO.File]::WriteAllText((Join-Path $dst "_headers"), ($hlines -join "`n"), (New-Object System.Text.UTF8Encoding($false)))

# --- worker config -------------------------------------------------------------
$wrangler = @'
{
  "$schema": "https://unpkg.com/wrangler/config-schema.json",
  "name": "zidditechies-com",
  "main": "src/worker.js",
  "compatibility_date": "2026-12-09",
  "assets": {
    "directory": ".",
    "binding": "ASSETS",
    "html_handling": "none",
    "not_found_handling": "404-page",
    "run_worker_first": true
  }
}
'@
[System.IO.File]::WriteAllText((Join-Path $dst "wrangler.jsonc"), $wrangler, (New-Object System.Text.UTF8Encoding($false)))

$srcDir = Join-Path $dst "src"
New-Item -ItemType Directory -Path $srcDir -Force | Out-Null
Copy-Item (Join-Path $PSScriptRoot "worker.js") (Join-Path $srcDir "worker.js") -Force

# --- deploy --------------------------------------------------------------------
$npmCli = Join-Path $env:ProgramFiles "nodejs\node_modules\npm\bin\npm-cli.js"
if (-not (Test-Path $npmCli)) { throw "npm-cli.js not found; check the Node install path." }

$env:WRANGLER_SEND_METRICS = "false"
Push-Location $dst
try {
    node $npmCli exec --yes --package wrangler@latest -- wrangler deploy
} finally {
    Pop-Location
}
