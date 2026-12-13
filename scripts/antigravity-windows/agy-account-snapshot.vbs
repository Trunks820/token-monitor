Option Explicit
Dim sh, fs, runner, scriptPath, cmd
Set sh = CreateObject("WScript.Shell")
Set fs = CreateObject("Scripting.FileSystemObject")
scriptPath = fs.BuildPath(fs.GetParentFolderName(WScript.ScriptFullName), "agy-account-snapshot.ps1")
runner = sh.ExpandEnvironmentStrings("%LOCALAPPDATA%\Programs\PowerShell\7\pwsh.exe")
If Not fs.FileExists(runner) Then runner = sh.ExpandEnvironmentStrings("%ProgramFiles%\PowerShell\7\pwsh.exe")
If Not fs.FileExists(runner) Then runner = "pwsh.exe"
cmd = """" & runner & """ -NoProfile -WindowStyle Hidden -File """ & scriptPath & """"
WScript.Quit sh.Run(cmd, 0, True)
