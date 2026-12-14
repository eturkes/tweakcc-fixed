// Please see the note about writing patches in ./index

import { showDiff } from './index';

// When the shell of a Bash call is killed by a signal (systemd-oomd, the OOM
// killer, kill -9), Node gives no exit code, and CC records code 1 (144 for
// SIGTERM) with noExitStatus. Its exit-code reading still applies the
// per-command meaning of that code: grep, rg, egrep, fgrep, git grep -> "No
// matches found", diff, git diff -> "Files differ", find, test, [ -> their
// exit-1 meanings, all as no error. So a killed search read as a clean "no
// match" (in Code Mode: exit 1, note 'No matches found', no throw).
// CC 2.1.336:
//   function xmn(e,o,s,g,h=!1){let E=((h?void 0:oCr(e,o))??dat(e))(o,s,g);
//   return{isError:E.isError,message:E.message}}
// called by the Bash tool as
//   $e=xmn(o.command,Ze.code,Ze.stdout||"","",Ze.preSpawnError!==void 0||Ze.noExitStatus===!0)
// and an error's notes for the model are the stderr list of its ShellError:
//   pr=new oC({stdout:"",stderr:[Ws,sg,...].reduce(...),code:Ze.code,...})
// CC 2.1.340 fixed this ("a grep or diff that was killed being reported as
// 'No matches found' or 'Files differ'"). Patched: a call without an exit
// status (killed, or never spawned) is an error, and a killed shell's error
// carries a note that a signal ended it.
export const writeKilledCommandIsError = (oldFile: string): string | null => {
  const pattern =
    /(function ([$\w]+)\(([$\w]+),([$\w]+),([$\w]+),([$\w]+),([$\w]+)=!1\)\{let [$\w]+=)(\(\(\7\?void 0:[$\w]+\(\3,\4\)\)\?\?[$\w]+\(\3\)\))(\(\4,\5,\6\);return\{isError:)/g;
  const matches = [...oldFile.matchAll(pattern)];
  if (matches.length !== 1 || matches[0].index === undefined) {
    console.error(
      `patch: killedCommandIsError: expected 1 shell exit-code reading, found ${matches.length}`
    );
    return null;
  }
  const m = matches[0];
  const [, head, readerName, , , , , noStatus, reader] = m;

  // The Bash tool's call of the reading: its result and the shell result.
  const esc = (s: string) => s.replace(/[$]/g, '\\$');
  const call = new RegExp(
    `([$\\w]+)=${esc(readerName)}\\([$\\w.]+,([$\\w]+)\\.code,\\2\\.stdout\\|\\|"","",\\2\\.preSpawnError!==void 0\\|\\|\\2\\.noExitStatus===!0\\)`,
    'g'
  );
  const calls = [...oldFile.matchAll(call)];
  if (calls.length !== 1 || calls[0].index === undefined) {
    console.error(
      `patch: killedCommandIsError: expected 1 Bash call of the reading, found ${calls.length}`
    );
    return null;
  }
  const [, reading, result] = calls[0];
  const listHead = '{stdout:"",stderr:[';
  const listAt = oldFile.indexOf(listHead);
  if (
    listAt < 0 ||
    oldFile.indexOf(listHead, listAt + 1) >= 0 ||
    listAt < calls[0].index! ||
    listAt - calls[0].index! > 20000
  ) {
    console.error(
      'patch: killedCommandIsError: expected 1 ShellError note list after the reading'
    );
    return null;
  }

  // 1. No exit status -> an error, whatever the command.
  const killed =
    '(__tweakccCode)=>({isError:!0,message:"No exit status: the shell was killed by a signal before it exited, so exit code "+__tweakccCode+" is not the command\'s own result"})';
  const replacement = `(${noStatus}?${killed}:${reader.slice(1, -1)})`;
  const start = m.index! + head.length;
  const end = start + reader.length;

  // 2. The killed shell's note, first in the error's note list.
  const note = `${result}.noExitStatus===!0?${reading}?.message:void 0,`;
  const noteAt = listAt + listHead.length;

  // The note list comes after the reading, so edit it first.
  const withNote = oldFile.slice(0, noteAt) + note + oldFile.slice(noteAt);
  const newFile = withNote.slice(0, start) + replacement + withNote.slice(end);
  showDiff(oldFile, withNote, note, noteAt, noteAt);
  showDiff(withNote, newFile, replacement, start, end);
  return newFile;
};
