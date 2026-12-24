Set shell = CreateObject("WScript.Shell")
Set env = shell.Environment("Process")

On Error Resume Next
env.Remove "PACKJEI_INDEX"
env.Remove "PACKJEI_OPEN"
env.Remove "PACKJEI_SCREENSHOT"
env.Remove "PACKJEI_QUERY"
env.Remove "PACKJEI_LOOKUP"
env.Remove "ELECTRON_RENDERER_URL"
On Error GoTo 0

shell.CurrentDirectory = "C:\Users\baile\Source\packjei"
shell.Run """C:\Users\baile\Source\packjei\node_modules\electron\dist\electron.exe"" .", 1, False
