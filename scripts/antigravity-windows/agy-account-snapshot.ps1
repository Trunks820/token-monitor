try {
    $email = (Get-Content "$env:APPDATA\Antigravity\app_storage.json" -Raw -Encoding UTF8 | ConvertFrom-Json).'agy.onboarding.lastLoginUsername'
    if ($email) {
        $logFile = Join-Path ([Environment]::GetFolderPath('UserProfile')) 'agy-account-windows.jsonl'
        $last = ""
        if (Test-Path -LiteralPath $logFile) {
            $lines = [System.IO.File]::ReadAllLines($logFile)
            if ($lines.Count -gt 0) { $last = ($lines[-1] | ConvertFrom-Json).email }
        }
        if ($last -ne $email) {
            $rec = [ordered]@{ ts = (Get-Date).ToString("o"); email = $email } | ConvertTo-Json -Compress
            [System.IO.File]::AppendAllText($logFile, $rec + "`n")
        }
    }
} catch {}
