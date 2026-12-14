import { describe, expect, it, vi } from 'vitest';

import { writeTeammateTaskNoticeWake } from './teammateTaskNoticeWake';

// Trimmed from CC 2.1.336 (module of the in-process teammate runner): the
// idle wait and its caller, wrapped so a test can run them with stubs.
const EXCERPT =
  '/*@@TWEAKCC_MODULE:1:/$bunfs/root/chunk-runner.js@@*/\n' +
  'import{t}from"/$bunfs/root/chunk-log.js";' +
  'async function ot(n,e,r,M,u,N,T,F,d,q=!1,D){t(`[inProcessRunner] ${n.agentName} starting poll loop (abort=${e.signal.aborted})`);let W=Date.now(),k=!1,v=0;while(!e.signal.aborted){if(v>0)await G(Ee);v++;let S=M(),O=S.tasks[r];if(O&&O.type==="in_process_teammate"&&O.pendingUserMessages[0]!==void 0){let g=O.pendingUserMessages[0];return{type:"new_message",message:g.text,from:"user"}}let f=q;if(T){if(YW()){if(!f&&Date.now()-W>=jMn)return t(`[inProcessRunner] ${n.agentName} idle timeout after ${jMn}ms (poll #${v})`),{type:"idle_timeout"}}continue}t(`[inProcessRunner] ${n.agentName} poll #${v}: checking mailbox`);try{let g=await Ce(n,r,u,D,d);if(g)return g}catch(g){t(`[inProcessRunner] ${n.agentName} poll error: ${g}`)}let o=await Fe(N,n.agentName,F,D);if(o)return{type:"new_message",message:o,from:"task-list"};if(YW()){if(!f&&Date.now()-W>=jMn)return t(`[inProcessRunner] ${n.agentName} idle timeout after ${jMn}ms (poll #${v})`),{type:"idle_timeout"}}}return{type:"aborted"}}' +
  'async function at(e,q,r,d,o,v,Q,I,de){let Xe=await ot(e,q,r,d.getAppState,o,e.parentSessionId,v,Q,I,de,d.storageV5);return Xe}';

type Command = { agentId: string; mode: string; value: string };
type Wake = { type: string; message?: string; from?: string };

const run = async (
  src: string,
  queued: Command[],
  mailbox?: Wake,
  standalone = false
) => {
  const queue = {
    items: [...queued],
    peek(pred: (c: Command) => boolean) {
      return this.items.find(pred);
    },
    consume(taken: Command[]) {
      this.items = this.items.filter(c => !taken.includes(c));
    },
    isMidTurnFoldSuspended: () => false,
  };
  const code = src.slice(src.indexOf('async function ot('));
  const at = new Function(
    't',
    'G',
    'Ee',
    'YW',
    'jMn',
    'Ce',
    'Fe',
    `${code};return at;`
  )(
    () => {},
    async () => {},
    0,
    () => true,
    0,
    async () => mailbox,
    async () => undefined
  ) as (...a: unknown[]) => Promise<Wake>;
  const identity = {
    agentName: 'mon-test',
    agentId: 'mon-test@team',
    resumableAgentId: 'amon-test-1',
    parentSessionId: 's',
  };
  const context = {
    getAppState: () => ({
      tasks: {
        t1: {
          type: 'in_process_teammate',
          status: 'running',
          pendingUserMessages: [],
        },
      },
    }),
    storageV5: {},
    messageQueue: queue,
  };
  const wake = await at(
    identity,
    new AbortController(),
    't1',
    context,
    {},
    standalone,
    undefined,
    {},
    false
  );
  return { wake, left: queue.items };
};

const notice: Command = {
  agentId: 'amon-test-1',
  mode: 'task-notification',
  value:
    '<task-notification><status>completed</status><event>MONITOR_WAKE</event></task-notification>',
};

describe('writeTeammateTaskNoticeWake', () => {
  const patched = writeTeammateTaskNoticeWake(EXCERPT)!;

  it('wakes an idle teammate with the task notification queued for it', async () => {
    const before = await run(EXCERPT, [notice]);
    expect(before.wake.type).toBe('idle_timeout');
    expect(before.left).toEqual([notice]);

    const after = await run(patched, [notice]);
    expect(after.wake.type).toBe('new_message');
    expect(after.wake.from).toBe('user');
    expect(after.wake.message).toMatch(
      /^\[SYSTEM NOTIFICATION - NOT USER INPUT\]\n/
    );
    expect(after.wake.message).toContain('MONITOR_WAKE');
    expect(after.left).toEqual([]);

    const standalone = await run(patched, [notice], undefined, true);
    expect(standalone.wake.type).toBe('new_message');
  });

  it("keeps the mailbox first and leaves other agents' notices queued", async () => {
    const mail = { type: 'new_message', message: 'hi', from: 'team-lead' };
    const first = await run(patched, [notice], mail);
    expect(first.wake).toEqual(mail);
    expect(first.left).toEqual([notice]);

    const other = { ...notice, agentId: 'aother-2' };
    const none = await run(patched, [other]);
    expect(none.wake.type).toBe('idle_timeout');
    expect(none.left).toEqual([other]);
  });

  it('returns null when the site is absent or the code is already patched', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(writeTeammateTaskNoticeWake('async function ot(){}')).toBeNull();
    expect(writeTeammateTaskNoticeWake(patched)).toBeNull();
    spy.mockRestore();
  });
});
