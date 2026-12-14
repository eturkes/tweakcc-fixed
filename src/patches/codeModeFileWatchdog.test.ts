import { describe, expect, it, vi } from 'vitest';

import { writeCodeModeFileWatchdog } from './codeModeFileWatchdog';

// Trimmed from CC 2.1.336 (Code Mode's REPL runner): the native timeout of a
// script's tool call, and the watchdog armed from it.
const NATIVE =
  'function co(e,n,o){if(e.name===Ee||e.name===bt)return o!==void 0?Math.min(ea(n,Npe()),o):Math.min(ea(n,a9()),Npe());if(ki()&&(e.name===So||e.name===Jo))return;if(ta.has(e.name))return 1e4;return}var Hu="tengu_sleepy_flute";';
const WATCHDOG =
  'var Es=5000,Ss=1.5,Rs=30000;function ks(o,e=Ii){let r=new Map,s=(a,m)=>{r.delete(a.toolUseId),o(a,m)};return{arm:(a)=>{let m=r.get(a.toolUseId);if(m!==void 0)m(),r.delete(a.toolUseId);if(a.nativeTimeoutMs===void 0)return;let c=Math.ceil(a.nativeTimeoutMs*Ss)+Es+(Cd.includes(a.toolName)?Rs:0);if(c>=yis)return;r.set(a.toolUseId,Ot(e,()=>s(a,c),c))}}}';
const EXCERPT = NATIVE + WATCHDOG;

// The watchdog a quick tool's call gets, from the native timeout in src.
const watchdogMs = (src: string): number => {
  const ta = new Set(['Read', 'Edit']);
  const co = new Function(
    'ta',
    'ki',
    'Ee',
    'bt',
    'So',
    'Jo',
    `${src.slice(0, src.indexOf('var Hu'))};return co;`
  )(ta, () => true, 'Bash', 'PowerShell', 'Glob', 'Grep') as (e: {
    name: string;
  }) => number | undefined;
  const native = co({ name: 'Read' });
  return Math.ceil(native! * 1.5) + 5000;
};

describe('writeCodeModeFileWatchdog', () => {
  const patched = writeCodeModeFileWatchdog(EXCERPT)!;

  it("raises the quick tools' native timeout", () => {
    expect(patched).toBe(
      EXCERPT.replace('return 1e4;return}', 'return 196667;return}')
    );
  });

  it('gives a Read or Edit a watchdog of 5 minutes instead of 20 seconds', () => {
    expect(watchdogMs(EXCERPT)).toBe(20000);
    expect(watchdogMs(patched)).toBeGreaterThanOrEqual(300000);
    expect(watchdogMs(patched)).toBeLessThan(301000);
  });

  it('returns null when a site is absent or the code is already patched', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(writeCodeModeFileWatchdog(NATIVE)).toBeNull();
    expect(writeCodeModeFileWatchdog(WATCHDOG)).toBeNull();
    expect(writeCodeModeFileWatchdog(patched)).toBeNull();
    spy.mockRestore();
  });
});
