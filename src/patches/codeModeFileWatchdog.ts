// Please see the note about writing patches in ./index

import { showDiff } from './index';

// Code Mode arms a watchdog on each tool call a script makes:
// ceil(native timeout x 1.5) + 5 s (+ 30 s for a shell), and a call past it
// stops the whole script. Its quick tools (Read, Write, Edit, Glob, Grep,
// NotebookEdit, TodoWrite, Task*) get a native timeout of 10 s, so a Read or
// an Edit that takes over 20 s (a slow or network disk, a pipe, a slow hook)
// ends the script: "REPL inner tool call Read exceeded 20000ms watchdog".
// CC 2.1.336:
//   function co(e,n,o){if(e.name===Ee||e.name===bt)return ...;
//   if(ki()&&(e.name===So||e.name===Jo))return;if(ta.has(e.name))return 1e4;return}
//   var Es=5000,Ss=1.5,Rs=30000;function ks(o,e=Ii){...
//   let c=Math.ceil(a.nativeTimeoutMs*Ss)+Es+(Cd.includes(a.toolName)?Rs:0);
// CC 2.1.340 waits up to 5 minutes. Patched: the quick tools' native timeout
// is set so that their watchdog comes to 5 minutes (196667 ms -> 300001 ms).
const TARGET_MS = 300000;

export const writeCodeModeFileWatchdog = (oldFile: string): string | null => {
  const quick =
    /if\([$\w]+\(\)&&\(([$\w]+)\.name===[$\w]+\|\|\1\.name===[$\w]+\)\)return;if\([$\w]+\.has\(\1\.name\)\)return (1e4);return\}/g;
  const quickMatches = [...oldFile.matchAll(quick)];
  if (quickMatches.length !== 1 || quickMatches[0].index === undefined) {
    console.error(
      `patch: codeModeFileWatchdog: expected 1 Code Mode quick-tool timeout, found ${quickMatches.length}`
    );
    return null;
  }

  // The watchdog formula, and its two constants.
  const formula =
    /Math\.ceil\([$\w]+\.nativeTimeoutMs\*([$\w]+)\)\+([$\w]+)\+\(/g;
  const formulaMatches = [...oldFile.matchAll(formula)];
  if (formulaMatches.length !== 1) {
    console.error(
      `patch: codeModeFileWatchdog: expected 1 Code Mode watchdog formula, found ${formulaMatches.length}`
    );
    return null;
  }
  const [, multVar, baseVar] = formulaMatches[0];
  // Declared just ahead of the watchdog: var Es=5000,Ss=1.5,Rs=30000;
  const before = oldFile.slice(
    Math.max(0, formulaMatches[0].index! - 2000),
    formulaMatches[0].index!
  );
  const constant = (name: string): number | null => {
    const found = [
      ...before.matchAll(
        new RegExp(`[,\\s]${name.replace(/[$]/g, '\\$')}=([\\d.]+)[,;]`, 'g')
      ),
    ];
    return found.length > 0 ? Number(found[found.length - 1][1]) : null;
  };
  const mult = constant(multVar);
  const base = constant(baseVar);
  if (mult === null || base === null || !(mult > 0) || base >= TARGET_MS) {
    console.error(
      'patch: codeModeFileWatchdog: could not read the watchdog constants'
    );
    return null;
  }
  const native = Math.ceil((TARGET_MS - base) / mult);

  const match = quickMatches[0];
  const start = match.index! + match[0].lastIndexOf(match[2]);
  const end = start + match[2].length;
  const newFile = oldFile.slice(0, start) + String(native) + oldFile.slice(end);
  showDiff(oldFile, newFile, String(native), start, end);
  return newFile;
};
