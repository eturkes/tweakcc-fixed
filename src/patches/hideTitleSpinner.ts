// Please see the note about writing patches in ./index

import { showDiff } from './index';

// Terminal-title component, busy → spinner frame (◐/◑), else static ✳:
//   let $e=E&&!Ce?y5[Pe]??S5:S5;return Bce(Se?null:V?ee:`${$e} ${ee}`)
// Groups: 1 prefix, 2 busy, 3 static glyph, 4 setTitle, 5 disabled,
// 6 noPrefix, 7 title.
const TITLE_PATTERN =
  /let ([$\w]+)=([$\w]+)&&![$\w]+\?[$\w]+\[[$\w]+\]\?\?([$\w]+):\3;return ([$\w]+)\(([$\w]+)\?null:([$\w]+)\?([$\w]+):`\$\{\1\} \$\{\7\}`\)/;

// CC ≥ 2.1.328: the busy flag sits in its own variable, and a host that takes
// no glyphs gets an ASCII pair (">" busy, "*" at rest):
//   let Et=N&&!Ue,_t=Ye?Et?JDt:ZDt:Et?jre[et]??qre:qre;
//   return wvt(oe?null:H?z:`${_t} ${z}`)
// Groups: 1 busy outside a multiplexer, 2 busy, 3 prefix, 4 ASCII host,
// 5 ASCII rest glyph, 6 static glyph, 7 setTitle, 8 disabled, 9 noPrefix,
// 10 title.
const TITLE_PATTERN_ASCII =
  /let ([$\w]+)=([$\w]+)&&![$\w]+,([$\w]+)=([$\w]+)\?\1\?[$\w]+:([$\w]+):\1\?[$\w]+\[[$\w]+\]\?\?([$\w]+):\6;return ([$\w]+)\(([$\w]+)\?null:([$\w]+)\?([$\w]+):`\$\{\3\} \$\{\10\}`\)/;

// CC ≥ 2.1.336: the mark is a built-in plugin's answer to the ui.title hook;
// the title component renders `${mark} ${title}`, no mark → the bare title:
//   function m(t){if(t.showsStatus)return{text:t.text};
//   let n=t.status==="busy"&&!t.isMultiplexed,o=t.isAsciiOnly?k:c,
//   i=t.isAsciiOnly?I:x;return{text:t.text,marks:n?o:i}}
// Groups: 1 busy, 2 asked, 3 busy marks, 4 their expression, 5 rest marks,
// 6 their expression.
const MARK_PLUGIN_PATTERN =
  /let ([$\w]+)=([$\w]+)\.status==="busy"&&!\2\.isMultiplexed,([$\w]+)=(\2\.isAsciiOnly\?[$\w]+:[$\w]+),([$\w]+)=(\2\.isAsciiOnly\?[$\w]+:[$\w]+);return\{text:\2\.text,marks:\1\?\3:\5\}/;

// CC ≥ 2.1.336: the session view hands the title component its plain status;
// the background-shell status sits beside it in the same function:
//   if(qt[40]!==Wn||qt[41]!==Co||qt[42]!==Qr||qt[43]!==de)bs=e(Qae,{titles:de,
//   status:Co,showsStatus:Qr,isAskedForProgress:Wn}),qt[40]=Wn,qt[41]=Co,…
const TITLE_CALL_PATTERN = (status: string): RegExp =>
  new RegExp(
    `\\{titles:[$\\w]+,status:${status.replace(/\$/g, '\\$')},showsStatus:`,
    'g'
  );

// Session status: idle with a background shell still running → "shell":
//   let yo=V(Rbo),$o=po==="idle"&&yo?"shell":po
// Groups: 1 presence status, 2 base status.
const SHELL_STATUS_PATTERN =
  /([$\w]+)=([$\w]+)==="idle"&&[$\w]+\?"shell":\2[,;]/;

// The title's busy flag, fed to the component as isAnimating:
//   const tr=po==="busy",Bn=En||Jn
const TITLE_BUSY_PATTERN = (status: string): RegExp =>
  new RegExp(
    `const ([$\\w]+)=${status.replace(/\$/g, '\\$')}==="busy",(?=[$\\w]+=[$\\w]+\\|\\|[$\\w]+;)`
  );

/**
 * Busy → bare title; idle/waiting → `✳ title`. The spinner interval keeps
 * ticking, but useTerminalTitle writes only when the string changes.
 *
 * Busy also covers an ended turn with a background shell still running:
 * its completion re-invokes the session, so it is not yet at rest.
 */
export const writeHideTitleSpinner = (oldFile: string): string | null => {
  const found = findTitle(oldFile);
  if (!found) {
    if (MARK_PLUGIN_PATTERN.test(oldFile)) return writeTitleMarkPlugin(oldFile);
    console.error(
      'patch: hideTitleSpinner: failed to find terminal-title spinner'
    );
    return null;
  }

  const { index, length, prefix, rest, setTitle, disabled, noPrefix } = found;
  const { busy, title } = found;
  const newCode =
    `let ${prefix}=${rest};return ${setTitle}(${disabled}?null:` +
    `${noPrefix}||${busy}?${title}:` +
    '`${' +
    prefix +
    '} ${' +
    title +
    '}`)';
  const endIndex = index + length;
  const newFile = oldFile.slice(0, index) + newCode + oldFile.slice(endIndex);

  showDiff(oldFile, newFile, newCode, index, endIndex);
  return writeTitleBusyOnShell(newFile);
};

interface TitleSite {
  index: number;
  length: number;
  prefix: string;
  busy: string;
  /** Expression for the prefix of a session at rest. */
  rest: string;
  setTitle: string;
  disabled: string;
  noPrefix: string;
  title: string;
}

const findTitle = (file: string): TitleSite | null => {
  const ascii = file.match(TITLE_PATTERN_ASCII);
  if (ascii && ascii.index !== undefined) {
    const [whole, , busy, prefix, asciiHost, asciiRest, glyph] = ascii;
    const [, , , , , , , setTitle, disabled, noPrefix, title] = ascii;
    return {
      index: ascii.index,
      length: whole.length,
      prefix,
      busy,
      rest: `${asciiHost}?${asciiRest}:${glyph}`,
      setTitle,
      disabled,
      noPrefix,
      title,
    };
  }

  const match = file.match(TITLE_PATTERN);
  if (!match || match.index === undefined) return null;
  const [whole, prefix, busy, glyph, setTitle, disabled, noPrefix, title] =
    match;
  return {
    index: match.index,
    length: whole.length,
    prefix,
    busy,
    rest: glyph,
    setTitle,
    disabled,
    noPrefix,
    title,
  };
};

/**
 * CC ≥ 2.1.336: busy or a background shell → no mark (the bare title); at
 * rest → the plugin's rest mark (✳, or * on an ASCII host), multiplexer or not.
 */
const writeTitleMarkPlugin = (oldFile: string): string | null => {
  const match = oldFile.match(MARK_PLUGIN_PATTERN);
  if (!match || match.index === undefined) return null;
  const [whole, busy, asked, busyMarks, busyExpr, restMarks, restExpr] = match;
  const newCode =
    `let ${busy}=${asked}.status==="busy"||${asked}.status==="shell",` +
    `${busyMarks}=${busyExpr},${restMarks}=${restExpr};` +
    `return{text:${asked}.text,marks:${busy}?[]:${restMarks}}`;
  const endIndex = match.index + whole.length;
  const newFile =
    oldFile.slice(0, match.index) + newCode + oldFile.slice(endIndex);

  showDiff(oldFile, newFile, newCode, match.index, endIndex);
  return writeTitleStatusOnShell(newFile);
};

/** CC ≥ 2.1.336: the title component gets the shell-aware status. */
const writeTitleStatusOnShell = (oldFile: string): string | null => {
  const statusMatch = oldFile.match(SHELL_STATUS_PATTERN);
  if (!statusMatch) {
    console.error(
      'patch: hideTitleSpinner: failed to find background-shell status'
    );
    return null;
  }
  const [, shellStatus, status] = statusMatch;

  const calls = [...oldFile.matchAll(TITLE_CALL_PATTERN(status))];
  const at = calls.length === 1 ? calls[0].index : undefined;
  const start = at === undefined ? -1 : oldFile.lastIndexOf('if(', at);
  const end = at === undefined ? -1 : oldFile.indexOf(';else ', at);
  if (
    at === undefined ||
    start < 0 ||
    end < 0 ||
    at - start > 400 ||
    end - at > 400
  ) {
    console.error('patch: hideTitleSpinner: failed to find title status');
    return null;
  }

  const ref = new RegExp(
    `(!==|\\]=|status:)${status.replace(/\$/g, '\\$')}(?=[|),;])`,
    'g'
  );
  const statement = oldFile.slice(start, end);
  if (statement.match(ref)?.length !== 3) {
    console.error('patch: hideTitleSpinner: failed to find title status');
    return null;
  }
  const newCode = statement.replace(
    ref,
    (_whole: string, lead: string) => lead + shellStatus
  );
  const newFile = oldFile.slice(0, start) + newCode + oldFile.slice(end);

  showDiff(oldFile, newFile, newCode, start, end);
  return newFile;
};

const writeTitleBusyOnShell = (oldFile: string): string | null => {
  const statusMatch = oldFile.match(SHELL_STATUS_PATTERN);
  if (!statusMatch) {
    console.error(
      'patch: hideTitleSpinner: failed to find background-shell status'
    );
    return null;
  }
  const [, shellStatus, status] = statusMatch;

  const match = oldFile.match(TITLE_BUSY_PATTERN(status));
  if (!match || match.index === undefined) {
    console.error('patch: hideTitleSpinner: failed to find title busy flag');
    return null;
  }

  const [whole, flag] = match;
  const newCode = `const ${flag}=${status}==="busy"||${shellStatus}==="shell",`;
  const endIndex = match.index + whole.length;
  const newFile =
    oldFile.slice(0, match.index) + newCode + oldFile.slice(endIndex);

  showDiff(oldFile, newFile, newCode, match.index, endIndex);
  return newFile;
};
