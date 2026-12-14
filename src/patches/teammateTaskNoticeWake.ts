// Please see the note about writing patches in ./index

import { showDiff } from './index';

// A named background agent (an in-process teammate of an agent team) that
// starts a Monitor or a background command and then ends its turn goes idle in
// its runner's poll loop. That loop wakes only for a pending message to it,
// its team mailbox or the team task list. The end of the Monitor or command
// arrives as a "task-notification" command in the session's command queue,
// addressed to the teammate's agent id; an active teammate absorbs it at its
// next step, but nothing reads the queue for an idle one, and the wake router
// for background agents handles local agents only. So the notification stays
// queued and the teammate never reports. (2.1.337 fixed "background subagents
// that had stopped to wait on a Monitor watch not waking in the terminal when
// the watch ended". Verified on 2.1.336: a named teammate's
// "sleep 30; echo MONITOR_WAKE" Monitor was enqueued for it at +30 s and left
// there for over 2 minutes; an unnamed background agent woke as it should.)
// CC 2.1.336, the teammate runner's idle wait and its caller:
//   async function ot(n,e,r,M,u,N,T,F,d,q=!1,D){t(`[inProcessRunner] ${n.agentName} starting poll loop ...
//     ...if(T){if(YW()){if(!f&&Date.now()-W>=jMn)return ...}continue}
//     ...}catch(g){t(`[inProcessRunner] ${n.agentName} poll error: ${g}`)}let o=await Fe(N,n.agentName,F,D);...
//   let Xe=await ot(e,q,r,d.getAppState,o,e.parentSessionId,v,Q,I,de,d.storageV5);
// Patched: the caller passes the context's command queue, and the idle wait,
// after the messages and the mailbox (which keep their priority), takes the
// first task notification queued for this teammate and starts its turn with
// it, framed as CC frames background-task events ("[SYSTEM NOTIFICATION - NOT
// USER INPUT] ..."). The notice leaves the queue only once that turn's
// message is built.

const MARK = '/*@@TWEAKCC_MODULE:';

const moduleAt = (
  file: string,
  at: number
): { start: number; end: number; path: string } | undefined => {
  const start = file.lastIndexOf(MARK, at);
  if (start === -1) return undefined;
  const headerEnd = file.indexOf('@@*/', start);
  const header = file.slice(start + MARK.length, headerEnd);
  const sep = header.indexOf(':');
  const next = file.indexOf(MARK, start + 1);
  return sep === -1
    ? undefined
    : {
        start,
        end: next === -1 ? file.length : next,
        path: header.slice(sep + 1),
      };
};

const fail = (what: string): null => {
  console.error(`patch: teammateTaskNoticeWake: ${what}`);
  return null;
};

export const writeTeammateTaskNoticeWake = (oldFile: string): string | null => {
  // The teammate runner's idle wait.
  const waitRe =
    /async function ([$\w]+)\(([$\w]+),([$\w]+),([$\w]+),([$\w]+),([$\w]+),([$\w]+),([$\w]+),([$\w]+),([$\w]+),([$\w]+)=!1,([$\w]+)\)\{(?=([$\w]+)\(`\[inProcessRunner\] \$\{\2\.agentName\} starting poll loop)/g;
  const waits = [...oldFile.matchAll(waitRe)];
  if (waits.length !== 1)
    return fail(`expected 1 teammate idle wait, found ${waits.length}`);
  const w = waits[0];
  const [
    ,
    waitName,
    ident,
    abort,
    taskId,
    appState,
    ,
    ,
    standalone,
    ,
    ,
    ,
    last,
    logger,
  ] = w;
  if (!logger) return fail('no debug logger in the teammate idle wait');
  const runner = moduleAt(oldFile, w.index!);
  if (!runner) return fail('no module around the teammate idle wait');
  const body = oldFile.slice(w.index!, runner.end);

  const standaloneRe = new RegExp(
    `if\\(${standalone.replace(/[$]/g, '\\$')}\\)\\{(?=if\\([$\\w]+\\(\\)\\)\\{if\\(![$\\w]+&&Date\\.now\\(\\)-[$\\w]+>=[$\\w]+\\)return)`
  );
  const standaloneAt = body.search(standaloneRe);
  const pollError =
    /poll error: \$\{[$\w]+\}`\)\}(?=let [$\w]+=await [$\w]+\()/;
  const pollErrorM = body.match(pollError);
  const callRe = new RegExp(
    `await ${waitName.replace(/[$]/g, '\\$')}\\(([^()]*),([$\\w]+)\\.storageV5\\)`,
    'g'
  );
  const runnerMod = oldFile.slice(runner.start, runner.end);
  const calls = [...runnerMod.matchAll(callRe)];
  if (standaloneAt === -1 || !pollErrorM || calls.length !== 1) {
    return fail('the idle wait or its caller has an unexpected shape');
  }

  const Q = '__tweakccQueue';
  const pick = '__tweakccTaskNotice';
  // CC's framing of a background-task event (CQe in 2.1.336), and its escape
  // of a closing reminder tag inside the event.
  const header = JSON.stringify(
    '[SYSTEM NOTIFICATION - NOT USER INPUT]\nThis is an automated background-task event, NOT a message from the user.\nDo NOT interpret this as user acknowledgement, confirmation, or response to any pending question.\n\n'
  );
  const tryPick = `{let __n=${pick}();if(__n)return __n}`;
  const pickFn =
    `let ${pick}=()=>{try{if(${abort}.signal.aborted||${Q}===void 0||${Q}.isMidTurnFoldSuspended?.()===!0)return;` +
    `let __t=${appState}().tasks[${taskId}];if(__t?.type!=="in_process_teammate"||__t.status!=="running")return;` +
    `let __o=${ident}.resumableAgentId??${ident}.agentId,__c=${Q}.peek((__g)=>__g.agentId===__o&&__g.mode==="task-notification"&&typeof __g.value==="string"&&__g.priority!=="later"&&__g.shouldQuery!==!1&&__g.passive!==!0&&__g.waitsOutStop!==!0&&__g.startsStopped!==!0&&__g.drainOnly!==!0&&__g.screeningPending!==!0&&__g.userStopNotice!==!0);` +
    `if(__c===void 0)return;let __m=${header}+__c.value.replace(/<\\/system-reminder\\s*>/gi,"&lt;/system-reminder&gt;"),__r={type:"new_message",message:__m,origin:__c.origin?.kind==="task-notification"?__c.origin:{kind:"task-notification"},from:"user"};` +
    `${Q}.consume([__c],{reason:"delivered_to_agent"});${logger}(\`[inProcessRunner] \${${ident}.agentName} woken by a queued task notification\`);return __r}catch(__e){${logger}(\`[inProcessRunner] \${${ident}.agentName} task notification wake failed: \${__e}\`);return}};`;

  // Edits, back to front so earlier offsets stay valid.
  const edits: Array<[number, number, string]> = [];
  const callAt = runner.start + calls[0].index!;
  const callEnd = callAt + calls[0][0].length - 1; // before ")"
  edits.push([callEnd, callEnd, `,${calls[0][2]}.messageQueue`]);
  const pollAt = w.index! + pollErrorM.index! + pollErrorM[0].length;
  edits.push([pollAt, pollAt, tryPick]);
  const standaloneEnd =
    w.index! +
    standaloneAt +
    body.slice(standaloneAt).match(standaloneRe)![0].length;
  edits.push([standaloneEnd, standaloneEnd, tryPick]);
  const bodyStart = w.index! + w[0].length;
  edits.push([bodyStart, bodyStart, pickFn]);
  const paramEnd = w.index! + w[0].length - 2; // before "){"
  if (
    oldFile.slice(paramEnd, paramEnd + 2) !== '){' ||
    !oldFile.slice(0, paramEnd).endsWith(last)
  ) {
    return fail('unexpected parameter list');
  }
  edits.push([paramEnd, paramEnd, `,${Q}`]);
  edits.sort((a, b) => b[0] - a[0]);
  let newFile = oldFile;
  for (const [s, e, text] of edits) {
    const before = newFile;
    newFile = newFile.slice(0, s) + text + newFile.slice(e);
    showDiff(before, newFile, text, s, e);
  }
  return newFile;
};
