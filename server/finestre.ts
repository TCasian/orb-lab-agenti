import { execFile } from 'child_process';

/**
 * Le app dei ponti devono restare accese, ma non per forza in vista: qui si tolgono dallo schermo e dalla barra.
 * Si toccano solo le finestre di Claude che hanno "ponte" nel titolo, e non ci si scrive mai dentro: restano com'erano, solo invisibili.
 */
const PS = String.raw`$Fai=$env:ORB_FAI
[Console]::OutputEncoding=[Text.Encoding]::UTF8
Add-Type -TypeDefinition @"
using System;using System.Text;using System.Collections.Generic;using System.Runtime.InteropServices;
public static class Fin{delegate bool P(IntPtr h,IntPtr l);
[DllImport("user32.dll")]static extern bool EnumWindows(P p,IntPtr l);[DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern int GetWindowText(IntPtr h,StringBuilder s,int n);
[DllImport("user32.dll")]static extern uint GetWindowThreadProcessId(IntPtr h,out uint p);[DllImport("user32.dll")]public static extern bool IsWindowVisible(IntPtr h);[DllImport("user32.dll")]public static extern bool ShowWindow(IntPtr h,int n);
public static List<string[]> Tutte(){var l=new List<string[]>();EnumWindows((h,x)=>{var s=new StringBuilder(300);GetWindowText(h,s,300);if(s.Length>0){uint p;GetWindowThreadProcessId(h,out p);l.Add(new[]{h.ToInt64().ToString(),p.ToString(),s.ToString(),IsWindowVisible(h)?"1":"0"});}return true;},IntPtr.Zero);return l;}}
"@
$pid_claude=@(Get-Process claude -ErrorAction SilentlyContinue | ForEach-Object { "$($_.Id)" })
foreach($w in [Fin]::Tutte()){ if($pid_claude -notcontains $w[1] -or $w[2] -notmatch '^Claude\b.*\bponte\b'){continue}
  $h=[IntPtr][long]$w[0]; if($Fai -eq 'nascondi'){[void][Fin]::ShowWindow($h,0)} elseif($Fai -eq 'mostra'){[void][Fin]::ShowWindow($h,4)}
  "$([int][Fin]::IsWindowVisible($h))|$($w[1])|$($w[2])" }`;
export type Finestra = { titolo: string; vista: boolean };
export const daRighe = (t: string): Finestra[] => t.split(/\r?\n/).map((r) => /^([01])\|\d+\|(.+)$/.exec(r.trim())).filter((m) => m !== null).map((m) => ({ titolo: m[2], vista: m[1] === '1' }));
export function finestrePonti(fai: 'elenco' | 'nascondi' | 'mostra' = 'elenco'): Promise<Finestra[]> {
  if (process.platform !== 'win32') return Promise.resolve([]);
  return new Promise((r) => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', PS], { env: { ...process.env, ORB_FAI: fai }, timeout: 20_000, windowsHide: true, encoding: 'utf8' }, (e, su) => r(e ? [] : daRighe(su))));
}
