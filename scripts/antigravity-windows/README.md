# Windows 上的 Antigravity 账号归属

在使用 Antigravity 的 Windows 账号下安装 PowerShell 7，确认普通终端能运行 `pwsh -v`。只安装使用的采集端。脚本记录邮箱和本机用量信息，日志留在本机，不要从另一台电脑复制历史记录，也不要提交到 Git。

## 桌面端

1. 将本目录的 `agy-account-snapshot.ps1` 和 `agy-account-snapshot.vbs` 一起复制到当前用户主目录。若存在同名脚本，先比较内容。启动器按当前用户安装目录、系统安装目录、PATH 的顺序查找 PowerShell 7。
2. 登录 Antigravity，按 Win + R 打开 `taskschd.msc`，检查是否已有 `AgyAccountSnapshot`，避免重复创建。使用当前用户、仅在登录时运行、普通权限。
3. 触发器选一次，从当前时间开始，每 10 分钟重复，无限期。允许电池供电，错过计划后尽快启动。操作选启动程序，程序为 `wscript.exe`，参数为 `//B //Nologo "%USERPROFILE%\agy-account-snapshot.vbs"`。可把环境变量换成本机用户目录的绝对路径。若系统禁用 VBScript，可直接调度本机的 pwsh.exe，参数用 `-NoProfile -WindowStyle Hidden -File "%USERPROFILE%\agy-account-snapshot.ps1"`。
4. 手动运行任务一次，检查 `~/agy-account-windows.jsonl` 的末条记录是否与当前账号一致。脚本读的是 `%APPDATA%\Antigravity\app_storage.json` 的 `agy.onboarding.lastLoginUsername`，仅在首次发现账号或邮箱变化时追加。脚本会忽略读取错误，单看任务返回 0 无法确认采集成功。

时间以采样为准，切号后可以立即运行一次任务。两次采样之间的短暂切换可能漏记。任务不会切号，也不会推送账本。

## CLI

把 `statusline.ps1` 复制到 `~/.gemini/antigravity-cli/`。在 PowerShell 7 中运行下面的命令，生成适用于本机路径的配置片段。仅将 statusLine 合并到同目录的 settings.json，保留其他配置。若已有自定义状态栏，先协调原命令，避免覆盖。

```powershell
$scriptPath = Join-Path $HOME '.gemini\antigravity-cli\statusline.ps1'
@{ statusLine = @{
    type = ''
    command = 'pwsh -NoProfile -File "' + $scriptPath + '"'
    stack_with_default = $true
} } | ConvertTo-Json
```

重启 CLI，完成一次有用量的对话。状态栏显示登录邮箱和套餐，收到邮箱、会话 ID 和用量后写入 `~/agy-usage-log.jsonl`，相邻重复采样会跳过。异常可检查 `~/agy-statusline-error.txt`。CLI 无需计划任务。

## 验收

在 Token Monitor 的 antigravityAccountAliases 中确认本机实际登录邮箱已有非空别名，刷新后检查新会话。桌面端按采样时间段匹配，CLI 按会话 ID 匹配。仅配置别名无法补齐历史记录，未匹配的用量仍会显示 Unattributed。
