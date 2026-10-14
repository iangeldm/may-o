import { describe, expect, it } from "vitest"
import { type CommandRisk, classifyCommand } from "./command-policy"
import { encodedPayloads, splitCommand } from "./command-split"
import { hardlineReason } from "./hardline"

/*
 * Los atajos que encontró la auditoría (y sus primos): comandos que borran o
 * ejecutan algo escondido en bloques, métodos, base64 u otra consola.
 */

const ps = (command: string) => classifyCommand(command, "powershell")
const sh = (command: string) => classifyCommand(command, "posix")

function expectAll(
  classify: (command: string) => CommandRisk,
  risk: CommandRisk,
  commands: string[]
) {
  for (const command of commands) expect(classify(command), command).toBe(risk)
}

/** Base64 en UTF-16LE, como lo pide `-EncodedCommand`. */
const encode = (text: string) => Buffer.from(text, "utf16le").toString("base64")

describe("PowerShell: lo que se escondía como «solo lectura»", () => {
  it("bloques de script, agrupaciones y métodos que borran", () => {
    expectAll(ps, "dangerous", [
      "Get-ChildItem *.log | ForEach-Object { Remove-Item $_ }",
      "gci | % { $_.Delete() }",
      "gci | % Delete",
      "Get-ChildItem | ForEach-Object -MemberName Delete",
      "Select-Object -InputObject (Remove-Item x)",
      "(Get-Item x).Delete()",
      "[System.IO.File]::Delete('x')",
      "[IO.Directory]::Delete('x', $true)",
      "Get-Process | % { $_.Kill() }",
      "$items.ForEach('Delete')",
      "$x = Remove-Item y",
      "$x=Remove-Item y",
      "Measure-Command { rm x }",
      "if ($true) { Remove-Item x }",
      'Write-Output "$(Remove-Item x)"'
    ])
  })

  it("lo que esconde qué corre", () => {
    expectAll(ps, "dangerous", [
      `powershell -EncodedCommand ${encode("Remove-Item x")}`,
      `pwsh -enc ${encode("Get-Date")}`,
      `powershell.exe -e ${encode("x")}`,
      "& $cmd x",
      "& (Get-Command rm) x",
      "[ScriptBlock]::Create('rm x').Invoke()",
      "Set-Alias x Remove-Item; x archivo",
      "Start-Process powershell -ArgumentList '-c rm x'",
      "cmd /c del x",
      'pwsh -c "Remove-Item x"',
      "Invoke-Command -ScriptBlock { del x }"
    ])
  })

  it("la barra invertida no escapa la comilla (PowerShell)", () => {
    expect(
      splitCommand('Get-ChildItem "C:\\temp\\"; Remove-Item x', "powershell")
    ).toEqual(['Get-ChildItem "C:\\temp\\"', "Remove-Item x"])
    expect(ps('Get-ChildItem "C:\\temp\\"; Remove-Item x')).toBe("dangerous")
  })

  it("escribir o abrir el paginador con git ya no es solo mirar", () => {
    expectAll(ps, "normal", [
      "git diff --output=C:/Users/x/.bashrc",
      "git log --output x",
      "git diff --ext-diff",
      "git grep -O x",
      "git branch nueva",
      "git remote add evil https://x",
      "git tag v1",
      "git -c core.pager=calc log"
    ])
  })

  it("métodos desconocidos y estáticos que escriben son normales", () => {
    expectAll(ps, "normal", [
      "[IO.File]::WriteAllText('x', 'y')",
      "[Environment]::SetEnvironmentVariable('A', 'b', 'User')",
      "(New-Object -ComObject WScript.Shell).Run('calc')",
      "ping example.com",
      "nslookup example.com",
      "& 'C:\\Program Files\\nodejs\\node.exe' app.js"
    ])
  })

  it("lo que de verdad solo mira sigue sin preguntar", () => {
    expectAll(ps, "readOnly", [
      "Get-ChildItem | Where-Object { $_.Length -gt 1kb } | Select-Object Name",
      "Get-Content a.txt | ForEach-Object { $_.Trim() }",
      "Get-ChildItem | Sort-Object { $_.Name.ToLower() }",
      "(Get-Date).AddDays(-1).ToString('yyyy-MM-dd')",
      "[math]::Round(3.14159, 2)",
      "$PSVersionTable",
      "git status --short",
      "git log --oneline -5",
      "git branch -a",
      "git remote -v",
      "git diff --stat HEAD~1",
      'find /i "todo" notas.txt',
      "Get-ChildItem -Recurse | Measure-Object -Property Length -Sum",
      "Get-Process | ConvertTo-Json -Depth 2",
      'Write-Host "hola {mundo}"',
      "echo '$(Remove-Item x)'"
    ])
  })
})

describe("bash: los mismos atajos", () => {
  it("find -exec / -delete, xargs, env y compañía", () => {
    expectAll(sh, "dangerous", [
      "find . -exec rm {} \\;",
      "find . -name '*.log' -delete",
      "find . -type f | xargs rm",
      "ls | xargs -I {} rm {}",
      "env FOO=1 rm -rf build",
      "FOO=1 rm x",
      "nohup rm -rf x &",
      "timeout 10 rm x",
      "echo `rm x`",
      "cat $(rm x)",
      "for f in *.txt; do rm $f; done",
      "if true; then rm x; fi",
      "sudo ls",
      "chmod 777 x",
      "'rm' -rf x",
      "/bin/rm x",
      "$CMD x",
      'eval "rm x"',
      "bash -c 'rm -rf x'",
      'sh -c "killall node"',
      "mkfs.ext4 /dev/sda1"
    ])
  })

  it("lo que solo mira", () => {
    expectAll(sh, "readOnly", [
      "ls -la",
      "cat package.json | jq .name",
      "grep -rn TODO src | head -20",
      "find . -name '*.ts' | wc -l",
      "git status",
      "uname -a",
      'echo "rm x"',
      "rg foo src"
    ])
  })

  it("lo normal", () => {
    expectAll(sh, "normal", [
      "npm test",
      "rg --pre ./x foo",
      "find . -fprint out.txt",
      "sort -o out.txt in.txt",
      "ls > lista.txt",
      "bash script.sh"
    ])
  })
})

describe("hardline", () => {
  it("lee lo que va en base64", () => {
    const hidden = `powershell -EncodedCommand ${encode("Format-Volume -DriveLetter D")}`
    expect(encodedPayloads(hidden)).toEqual(["Format-Volume -DriveLetter D"])
    expect(hardlineReason(hidden)).toBeTruthy()
  })

  it("protege los datos de May-O (instalado y en desarrollo)", () => {
    for (const command of [
      "Set-Content $env:APPDATA\\May-O\\desktop.json '{}'",
      "Get-Content $env:APPDATA\\May-O\\Cookies",
      "type %APPDATA%\\May-O\\desktop.json",
      "Copy-Item C:\\Users\\ana\\AppData\\Roaming\\may-o-desktop\\work\\u1\\mayo.db x",
      "cat ~/Library/Application\\ Support/May-O/Cookies",
      "cp ~/.config/May-O/desktop.json /tmp/x"
    ]) {
      expect(hardlineReason(command), command).toBeTruthy()
    }
    expect(hardlineReason("Get-Content .\\may-o-notes.md")).toBeNull()
  })
})
