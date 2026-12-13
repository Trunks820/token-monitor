[Console]::InputEncoding = [Text.Encoding]::UTF8
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$d = [Console]::In.ReadToEnd() | ConvertFrom-Json

Write-Output "账号: $($d.email)  [$($d.plan_tier)]"

function GetField($o, $k) {
    try { if ($null -ne $o) { return $o.$k } } catch {}
    return $null
}

try {
    $cw = GetField $d 'context_window'
    $cu = GetField $cw 'current_usage'
    $qw = GetField (GetField $d 'quota') 'gemini-weekly'
    $rec = [ordered]@{
        ts           = (Get-Date).ToString("o")
        email        = $d.email
        plan_tier    = $d.plan_tier
        model        = GetField (GetField $d 'model') 'display_name'
        session_id   = GetField $d 'session_id'
        input        = GetField $cu 'input_tokens'
        output       = GetField $cu 'output_tokens'
        cache_make   = GetField $cu 'cache_creation_input_tokens'
        cache_read   = GetField $cu 'cache_read_input_tokens'
        total_in     = GetField $cw 'total_input_tokens'
        total_out    = GetField $cw 'total_output_tokens'
        quota_weekly = GetField $qw 'remaining_fraction'
    }
    if ($rec.email -and $rec.session_id -and ($rec.total_in -gt 0 -or $null -ne $rec.input)) {
        $fingerprint = "$($rec.email)|$($rec.session_id)|$($rec.total_in)|$($rec.total_out)|$($rec.input)|$($rec.output)|$($rec.cache_read)|$($rec.cache_make)|$($rec.quota_weekly)"
        $sha = [System.Security.Cryptography.SHA256]::Create()
        try { $hash = [BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($fingerprint))) } finally { $sha.Dispose() }
        $logFile = Join-Path ([Environment]::GetFolderPath('UserProfile')) 'agy-usage-log.jsonl'
        $hashFile = Join-Path ([IO.Path]::GetTempPath()) 'agy-usage-log.sha256'
        $prev = if (Test-Path -LiteralPath $hashFile) { [System.IO.File]::ReadAllText($hashFile).Trim() } else { "" }
        if ((-not (Test-Path -LiteralPath $logFile)) -or ($prev -ne $hash)) {
            [System.IO.File]::AppendAllText($logFile, ($rec | ConvertTo-Json -Compress) + "`n")
            [System.IO.File]::WriteAllText($hashFile, $hash)
        }
    }
} catch {
    try {
        $epath = Join-Path ([Environment]::GetFolderPath('UserProfile')) 'agy-statusline-error.txt'
        [System.IO.File]::AppendAllText($epath, (Get-Date).ToString("o") + "  " + $_.Exception.Message + "`n")
    } catch {}
}
