import { describe, expect, it, vi } from 'vitest';

import { writeCodeModeQuestionClock } from './codeModeQuestionClock';

// Trimmed from CC 2.1.336 (Code Mode's REPL runner): the dialog-hold lane
// check, the wall clock and the timer for work a returned script left running.
const LANE =
  'let Le=Math.min(ie??Br,yis),Q=new h3(e.abortController),ve,Se=new AbortController,ue=new Map,Me=()=>(ve?.left()??1/0)-gWa,Ne=e.requestDialog,et=ki()&&m==="classic"&&Ne!==void 0,pe=!et,tt=(g)=>{let{mode:h}=X(e);if(ve===void 0||(h==="bypassPermissions"||to(h))&&!g)return pe=!0,()=>{};return ve.hold()},ot={...e,...et&&{requestDialog:mo(Ne,tt)}};';
const WALL =
  'let I=h?.spentMs??0;_e.start(I),no.turnStarted();let Y=Nho(m==="async");ve=fo(Ii,()=>{let le=Co(V,ke,qe,Date.now(),Vn);Ae("wall_clock_limit",le)},I>str?Math.max(0,Y-I):Y);';
const LATE =
  'if(te.pendingCalls>0){let g=()=>{},h=new Promise((I)=>{g=I,te.onIdle=I}),N=Ot(Ii,()=>{an=!0,Et?.()},Pwe),W=h.then(()=>(Mt(),N()))}';
const EXCERPT = LANE + WALL + LATE;

// CC 2.1.336's timers, verbatim: Ot() = a deadline, fo() = one with hold().
const CC_TIMERS =
  'var str=1000,NUn=5000;function Ot(o,e,r){let s=o.now()+r,a=o.setTimeout(()=>{if(o.now()-s<=str){e();return}a=o.setTimeout(e,NUn,{unref:!0})},r,{unref:!0});return()=>a()}function fo(o,e,r){let s=r,a=0,m=!1,c=!1,E=o.monotonicNow(),y=Ot(o,e,s);return{hold:()=>{if(c)return()=>{};if(a++,a===1){if(y(),s-=o.monotonicNow()-E,s<NUn&&!m)m=!0,s=NUn;s=Math.max(0,s)}let S=!1;return()=>{if(S)return;if(S=!0,a--,a===0&&!c)E=o.monotonicNow(),y=Ot(o,e,s)}},left:()=>c?1/0:a>0?s:s-(o.monotonicNow()-E),clear:()=>{c=!0,y()}}}';

const fakeClock = () => {
  let t = 0;
  let id = 0;
  let timers: { at: number; fn: () => void; id: number }[] = [];
  return {
    now: () => t,
    monotonicNow: () => t,
    setTimeout(fn: () => void, ms: number) {
      const mine = id++;
      timers.push({ at: t + ms, fn, id: mine });
      return () => {
        timers = timers.filter(x => x.id !== mine);
      };
    },
    advance(ms: number) {
      const end = t + ms;
      for (;;) {
        timers.sort((a, b) => a.at - b.at);
        const next = timers[0];
        if (!next || next.at > end) break;
        timers.shift();
        t = next.at;
        next.fn();
      }
      t = end;
    },
  };
};

type Late = {
  stopped: () => boolean;
  hold: () => () => void;
  cancel: () => void;
};

const LIMIT = 7_200_000;

// Runs the left-running timer statement of src the way the runner does:
// tt() holds ve when ve is set, else holds nothing.
const runLate = (src: string, clock: ReturnType<typeof fakeClock>): Late => {
  const start = src.indexOf('te.onIdle=I}),') + 'te.onIdle=I}),'.length;
  const statement = src.slice(start, src.indexOf(',W=h.then', start));
  return new Function(
    'Ii',
    'Pwe',
    `${CC_TIMERS};let ve,an=!1,Et=()=>{},N;${statement};return{stopped:()=>an,hold:()=>ve===void 0?()=>{}:ve.hold(),cancel:()=>N()};`
  )(clock, LIMIT);
};

describe('writeCodeModeQuestionClock', () => {
  const patched = writeCodeModeQuestionClock(EXCERPT)!;

  it('wraps dialogs in the async lane and makes the left-running timer holdable', () => {
    expect(patched).toBe(
      EXCERPT.replace('&&m==="classic"', '')
        .replace('(h==="bypassPermissions"||to(h))&&!g', '!1')
        .replace(
          'N=Ot(Ii,()=>{an=!0,Et?.()},Pwe)',
          'N=(ve=fo(Ii,()=>{an=!0,Et?.()},Pwe)).clear'
        )
    );
  });

  it('holds the clock for a permission prompt in bypass mode too', () => {
    // tt(leftToPerson) as the runner defines it, with the clock set.
    const holdOf = (src: string) => {
      const start = src.indexOf('tt=(g)=>');
      const body = src.slice(start, src.indexOf(',ot=', start));
      return new Function(
        'X',
        'to',
        'e',
        `let pe=!1,ve={hold:()=>'held'};const ${body};return tt;`
      )(
        () => ({ mode: 'bypassPermissions' }),
        () => false,
        {}
      ) as (g: boolean) => unknown;
    };
    expect(holdOf(EXCERPT)(true)).toBe('held');
    expect(holdOf(EXCERPT)(false)).not.toBe('held');
    expect(holdOf(patched)(true)).toBe('held');
    expect(holdOf(patched)(false)).toBe('held');
  });

  it('lets an open question hold the left-running timer', () => {
    const before = fakeClock();
    const old = runLate(EXCERPT, before);
    old.hold();
    before.advance(LIMIT);
    expect(old.stopped()).toBe(true);

    const clock = fakeClock();
    const late = runLate(patched, clock);
    clock.advance(1_000_000);
    const release = late.hold();
    clock.advance(3 * LIMIT);
    expect(late.stopped()).toBe(false);
    release();
    clock.advance(LIMIT - 1_000_000 - 1);
    expect(late.stopped()).toBe(false);
    clock.advance(1);
    expect(late.stopped()).toBe(true);
  });

  it('keeps the limit for work with no question open, and its cancel', () => {
    const clock = fakeClock();
    const late = runLate(patched, clock);
    clock.advance(LIMIT);
    expect(late.stopped()).toBe(true);

    const other = fakeClock();
    const cancelled = runLate(patched, other);
    cancelled.cancel();
    other.advance(2 * LIMIT);
    expect(cancelled.stopped()).toBe(false);
  });

  it('returns null when a site is absent or the code is already patched', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(writeCodeModeQuestionClock(WALL + LATE)).toBeNull();
    expect(writeCodeModeQuestionClock(LANE + LATE)).toBeNull();
    expect(writeCodeModeQuestionClock(LANE + WALL)).toBeNull();
    expect(writeCodeModeQuestionClock(patched)).toBeNull();
    spy.mockRestore();
  });
});
