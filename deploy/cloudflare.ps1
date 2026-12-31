#requires -Version 5.1
<#
  Builds and deploys Ziddi Techies .COM with the canonical repository config.
  The same Node build is used by automated and manual deployments: canonical
  validation, theme asset hashes, redirects, headers and release marker.
  Requires Node.js, npm and authorized Wrangler credentials.
  Usage: powershell -NoProfile -File deploy\cloudflare.ps1
#>
$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$env:WRANGLER_SEND_METRICS = "false"

Push-Location $repo
try {
    node deploy/build-cloudflare.mjs
    if ($LASTEXITCODE -ne 0) { throw "Cloudflare asset build failed." }
    npm.cmd exec --yes --package wrangler@latest -- wrangler deploy --config wrangler.jsonc
    if ($LASTEXITCODE -ne 0) { throw "Cloudflare deployment failed." }
    node deploy/check-live.mjs
    if ($LASTEXITCODE -ne 0) { throw "Deployment completed but public smoke checks failed; inspect the production route and release marker." }
} finally {
    Pop-Location
}
