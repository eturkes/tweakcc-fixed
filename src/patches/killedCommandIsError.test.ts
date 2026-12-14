import { describe, expect, it, vi } from 'vitest';

import { writeKilledCommandIsError } from './killedCommandIsError';

// Trimmed from CC 2.1.336: the Bash tool's exit-code reading, its call and
// the note list of the ShellError the model reads, wrapped in a function so
// a test can run them.
const READING =
  'var aat=(e,o,s)=>({isError:e!==0,message:e!==0?`Command failed with exit code ${e}`:void 0}),AB=(e)=>(o,s,g)=>({isError:o>=2,message:o===1?e:void 0}),eCr=new Map([["grep",AB("No matches found")],["diff",AB("Files differ")]]);function dat(e){let o=e.trim().split(" ",1)[0]||"";let s=eCr.get(o);return s!==void 0?s:aat}function oCr(e,o){return}function xmn(e,o,s,g,h=!1){let E=((h?void 0:oCr(e,o))??dat(e))(o,s,g);return{isError:E.isError,message:E.message}}';
const TOOL =
  'function bash(o,Ze){let $e,pr,vX="\\n",Ws,sg,ku=Ze.stdout||"";$e=xmn(o.command,Ze.code,Ze.stdout||"","",Ze.preSpawnError!==void 0||Ze.noExitStatus===!0);if($e.isError){pr={stdout:"",stderr:[Ws,sg].reduce((kl,Uu)=>Uu===void 0?kl:`${kl.trimEnd()}${vX}${vX}${Uu}`,ku),code:Ze.code};return{error:pr}}return{ok:$e}}';
const SRC = READING + TOOL;

type Run = (
  o: { command: string },
  r: { code: number; stdout?: string; noExitStatus?: boolean }
) => {
  error?: { stderr: string; code: number };
  ok?: { isError: boolean; message?: string };
};
const tool = (src: string) => new Function(`${src};return bash;`)() as Run;

describe('writeKilledCommandIsError', () => {
  const patched = writeKilledCommandIsError(SRC)!;
  const grep = { command: 'grep x f' };

  it('reads a killed grep as an error that says a signal ended it', () => {
    expect(tool(SRC)(grep, { code: 1, noExitStatus: true })).toEqual({
      ok: { isError: false, message: 'No matches found' },
    });
    const after = tool(patched)(grep, {
      code: 1,
      stdout: 'partial',
      noExitStatus: true,
    });
    expect(after.error?.code).toBe(1);
    expect(after.error?.stderr).toMatch(
      /^partial\n\nNo exit status: the shell was killed by a signal before it exited, so exit code 1 /
    );
    expect(
      tool(patched)({ command: 'diff a b' }, { code: 144, noExitStatus: true })
        .error
    ).toBeDefined();
    expect(
      tool(patched)({ command: 'echo hi' }, { code: 1, noExitStatus: true })
        .error?.stderr
    ).toMatch(/killed by a signal/);
  });

  it('keeps the reading of a command that exited by itself', () => {
    const run = tool(patched);
    expect(run(grep, { code: 1 })).toEqual({
      ok: { isError: false, message: 'No matches found' },
    });
    expect(run(grep, { code: 0 })).toEqual({
      ok: { isError: false, message: undefined },
    });
    expect(run(grep, { code: 2, stdout: 'x' }).error?.stderr).toBe('x');
    expect(run({ command: 'diff a b' }, { code: 1 }).ok?.message).toBe(
      'Files differ'
    );
    expect(run({ command: 'ls' }, { code: 1 }).error?.stderr).toBe('');
  });

  it('returns null when a site is absent or the code is already patched', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(writeKilledCommandIsError(READING)).toBeNull();
    expect(writeKilledCommandIsError(TOOL)).toBeNull();
    expect(writeKilledCommandIsError(patched)).toBeNull();
    spy.mockRestore();
  });
});
