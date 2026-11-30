import { describe, expect, it, vi } from 'vitest';

import { writeCodeModeViaGateway } from './codeModeViaGateway';

// Trimmed from CC 2.1.332 (Code Mode opt-in checks).
const EXCERPT =
  'function re(e){let n=d(e,"ANTHROPIC_BASE_URL");return Boolean(n)&&!Hd(n??"")}' +
  'function O(){let e=be();if(s.ANTHROPIC_UNIX_SOCKET!==void 0||Rp().some((n)=>re(n.env)))return!0;return e==="firstParty"?!gP():[e,Ale()??e].some((n)=>V(n))}' +
  'function F(){let e=(n)=>typeof n==="string"&&n!==""&&!Hd(n);return be()!=="firstParty"||e(s.ANTHROPIC_BASE_URL)}';

type World = {
  provider?: string;
  env?: Record<string, string>;
  managed?: { env?: Record<string, string> }[];
};

// Runs the gateway check for a session whose requests leave api.anthropic.com
// (gP() = false) unless the provider is third-party, which V() refuses here.
const refused = (src: string, w: World = {}): boolean =>
  new Function(
    'be',
    's',
    'Rp',
    'gP',
    'Ale',
    'V',
    'd',
    'Hd',
    `${src};return O();`
  )(
    () => w.provider ?? 'firstParty',
    w.env ?? {},
    () => w.managed ?? [],
    () => false,
    () => undefined,
    () => true,
    (e: Record<string, string> | undefined, k: string) => e?.[k],
    (u: string) => u === 'https://api.anthropic.com'
  );

describe('writeCodeModeViaGateway', () => {
  const patched = writeCodeModeViaGateway(EXCERPT)!;

  it('stops the first-party gateway refusal and nothing else', () => {
    expect(patched).toBe(
      EXCERPT.replace('"firstParty"?!gP():', '"firstParty"?!1:')
    );
    expect(refused(EXCERPT)).toBe(true);
    expect(refused(patched)).toBe(false);
  });

  it('keeps the other refusals', () => {
    expect(refused(patched, { env: { ANTHROPIC_UNIX_SOCKET: '/s' } })).toBe(
      true
    );
    expect(
      refused(patched, {
        managed: [{ env: { ANTHROPIC_BASE_URL: 'http://gateway' } }],
      })
    ).toBe(true);
    expect(refused(patched, { provider: 'bedrock' })).toBe(true);
  });

  it('returns null when the check is absent or already patched', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(writeCodeModeViaGateway('function O(){return!gP()}')).toBeNull();
    expect(writeCodeModeViaGateway(patched)).toBeNull();
    spy.mockRestore();
  });
});
