param(
    [string]$Intermediates = (Join-Path $PSScriptRoot '../android/app/build/intermediates'),
    [string]$ApkRoot,
    [string]$BuildTools,
    [string]$Analyzer,
    [ValidateSet('sideload', 'play')][string[]]$Flavors = @('sideload', 'play')
)

$ErrorActionPreference = 'Stop'
$android = 'http://schemas.android.com/apk/res/android'
$config = (Get-Content -LiteralPath (Join-Path $PSScriptRoot '../app.json') -Raw | ConvertFrom-Json).expo

if ($ApkRoot) {
    $signer = Join-Path $BuildTools $(if ($env:OS -eq 'Windows_NT') { 'apksigner.bat' } else { 'apksigner' })
    $expected = (Get-Content -LiteralPath (Join-Path $PSScriptRoot 'android-release-cert.sha256') -Raw).Trim()
    if ($expected -notmatch '^[a-f0-9]{64}$') { throw 'Invalid release certificate fingerprint.' }
}

foreach ($flavor in $Flavors) {
    $variant = "${flavor}Release"
    if ($ApkRoot) {
        $apk = Join-Path $ApkRoot "$flavor/release/app-$flavor-release.apk"
        if (!(Test-Path -LiteralPath $apk -PathType Leaf)) { throw "Missing signed APK for $variant." }
        $result = & $signer verify --print-certs $apk
        if ($LASTEXITCODE -ne 0) { throw "$variant APK signature verification failed." }
        # Build Tools use both "Signer #1" and "V2 Signer" prefixes.
        $digests = @($result | ForEach-Object {
            if ($_ -match 'certificate SHA-256 digest:\s*([a-f0-9]{64})\s*$') { $Matches[1] }
        } | Sort-Object -Unique)
        if ($digests.Count -ne 1 -or $digests[0] -ne $expected) { throw "$variant release signer missing or unexpected." }
        $manifest = & $Analyzer manifest print $apk
        if ($LASTEXITCODE -ne 0) { throw "Cannot read packaged manifest for $variant." }
        [xml]$xml = $manifest -join "`n"
        Write-Output "$variant APK signature and release certificate verified."
    } else {
        $directory = Join-Path $Intermediates "merged_manifest/$variant"
        # Expo also emits an override manifest alongside the Gradle main manifest.
        $files = @(Get-ChildItem -LiteralPath $directory -Filter AndroidManifest.xml -Recurse -File |
            Where-Object { $_.Directory.Name -eq "process${variant}MainManifest" })
        if ($files.Count -ne 1) { throw "Expected one merged main manifest for $variant. Run the Gradle manifest tasks first." }
        [xml]$xml = Get-Content -LiteralPath $files[0].FullName -Raw -Encoding UTF8
    }
    $root = $xml.DocumentElement
    $app = $root.SelectSingleNode('application')
    if ($root.GetAttribute('package') -ne $config.android.package -or
        $root.GetAttribute('versionCode', $android) -ne [string]$config.android.versionCode -or
        $root.GetAttribute('versionName', $android) -ne $config.version) {
        throw "$variant package or version differs from app.json."
    }
    foreach ($flag in 'allowBackup', 'usesCleartextTraffic') {
        if ($app.GetAttribute($flag, $android) -ne 'false') { throw "$variant must explicitly disable $flag." }
    }
    if ($app.GetAttribute('debuggable', $android) -eq 'true') { throw "$variant is debuggable." }
    $permissions = @($root.SelectNodes('uses-permission|uses-permission-sdk-23') | ForEach-Object { $_.GetAttribute('name', $android) })
    foreach ($permission in 'android.permission.READ_SMS', 'android.permission.RECEIVE_SMS') {
        if (($permissions -contains $permission) -ne ($flavor -eq 'sideload')) {
            throw "$variant has an unexpected declaration for $permission."
        }
    }
    $components = @{
        'expo.modules.kharchasms.SmsReceiver' = 'android.permission.BROADCAST_SMS'
        'expo.modules.kharchasms.UpiNotificationListener' = 'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE'
    }
    foreach ($name in $components.Keys) {
        $matchesForName = @($app.SelectNodes('receiver|service') | Where-Object { $_.GetAttribute('name', $android) -eq $name })
        if ($flavor -eq 'play') {
            if ($matchesForName.Count) { throw "Play contains $name." }
        } elseif ($matchesForName.Count -ne 1 -or
                  $matchesForName[0].GetAttribute('permission', $android) -ne $components[$name] -or
                  $matchesForName[0].GetAttribute('exported', $android) -ne 'true') {
            throw "Missing or incorrectly protected component $name in $variant."
        }
    }
    $listeners = @($app.SelectNodes('service') | Where-Object {
        $_.GetAttribute('permission', $android) -eq 'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE'
    })
    if ($flavor -eq 'play' -and $listeners.Count) { throw 'Play contains a notification listener.' }
    Write-Output "$variant passed package, version, backup, cleartext and capture checks."
}
