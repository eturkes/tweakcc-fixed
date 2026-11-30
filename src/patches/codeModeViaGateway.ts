// Please see the note about writing patches in ./index

import { showDiff } from './index';

// Code Mode (experimental; env CLAUDE_CODE_EXPERIMENTAL_CODE_MODE) refuses a
// session whose requests leave through a gateway or proxy: "it isn't offered
// yet through a gateway or proxy". One function answers that for the start-up
// check, the check after the sign-in data loads and the in-session watcher:
//   function O(){let e=be();if(s.ANTHROPIC_UNIX_SOCKET!==void 0||
//   Rp().some((n)=>re(n.env)))return!0;
//   return e==="firstParty"?!gP():[e,Ale()??e].some((n)=>V(n))}
// For the first-party provider, !gP() is true when ANTHROPIC_BASE_URL names a
// host other than api.anthropic.com. `!1` in its place lets an interactive
// session behind a gateway start Code Mode. Unchanged: a unix-socket
// transport, a gateway that managed settings name, the third-party providers'
// own rules, and headless (-p) sessions, which a second function refuses.
export const writeCodeModeViaGateway = (oldFile: string): string | null => {
  const pattern =
    /function [$\w]+\(\)\{let ([$\w]+)=[$\w]+\(\);if\([$\w]+\.ANTHROPIC_UNIX_SOCKET!==void 0\|\|[$\w]+\(\)\.some\(\(([$\w]+)\)=>[$\w]+\(\2\.env\)\)\)return!0;return \1==="firstParty"\?(![$\w]+\(\))(?=:)/g;
  const matches = [...oldFile.matchAll(pattern)];
  if (matches.length !== 1 || matches[0].index === undefined) {
    console.error(
      `patch: codeModeViaGateway: expected 1 Code Mode gateway check, found ${matches.length}`
    );
    return null;
  }

  const endIndex = matches[0].index + matches[0][0].length;
  const startIndex = endIndex - matches[0][3].length;
  const newCode = '!1';
  const newFile =
    oldFile.slice(0, startIndex) + newCode + oldFile.slice(endIndex);

  showDiff(oldFile, newFile, newCode, startIndex, endIndex);
  return newFile;
};
