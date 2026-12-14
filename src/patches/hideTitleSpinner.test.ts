import { describe, it, expect, vi } from 'vitest';
import { writeHideTitleSpinner } from './hideTitleSpinner';

// Terminal-title component, verbatim from CC 2.1.282 (minified names kept).
const FIXTURE =
  'var y5=["\\u25D0","\\u25D1"],S5="\\u2733",ZJe=960;function b5(h){let Le=w(1),{titles:M,isAnimating:E,noPrefix:V}=h,ee=xe(M,b7t),Se=xe(M,k7t),ve=El(),Ce=kCt()!==null&&x("tengu_static_title_under_mux",!0),[Pe,Me]=g(0),je;if(Le[0]===b)je=()=>Me(v7t),Le[0]=je;else je=Le[0];Bs(je,Se||V||Ce||!E||!ve?null:ZJe);let $e=E&&!Ce?y5[Pe]??S5:S5;return Bce(Se?null:V?ee:`${$e} ${ee}`),null}' +
  // Status call site, from CC 2.1.296, reduced to the title's busy flag.
  'function Ive(po,yo,En,Jn){let $o=po==="idle"&&yo?"shell":po,fn,On;const tr=po==="busy",Bn=En||Jn;return tr}';

// Ive → the isAnimating value the title component receives.
const titleBusy = (src: string, status: string, shell: boolean): boolean =>
  new Function(`${src};return Ive;`)()(status, shell, false, false);

interface State {
  busy: boolean;
  disabled?: boolean;
  noPrefix?: boolean;
  mux?: boolean;
  frame?: number;
}

// Renders b5 once with stubbed hooks → the string handed to useTerminalTitle.
const render = (src: string, s: State): string | null => {
  let title: string | null = null;
  const sentinel = {};
  const b5 = new Function(
    'w,b,xe,b7t,k7t,El,kCt,x,g,v7t,Bs,Bce',
    `${src};return b5;`
  )(
    () => [sentinel],
    sentinel,
    (m: object, f: (m: object) => unknown) => f(m),
    (m: { terminalTitle: string }) => m.terminalTitle,
    (m: { disabled: boolean }) => m.disabled,
    () => true,
    () => (s.mux ? 'tmux' : null),
    () => true,
    () => [s.frame ?? 0, () => {}],
    (n: number) => n + 1,
    () => {},
    (t: string | null) => (title = t)
  );
  b5({
    titles: { terminalTitle: 'agents', disabled: !!s.disabled },
    isAnimating: s.busy,
    noPrefix: !!s.noPrefix,
  });
  return title;
};

describe('writeHideTitleSpinner', () => {
  const patched = writeHideTitleSpinner(FIXTURE)!;

  it('busy → bare title where stock shows a spinner frame', () => {
    expect(render(FIXTURE, { busy: true })).toBe('◐ agents');
    expect(render(FIXTURE, { busy: true, frame: 1 })).toBe('◑ agents');
    expect(render(patched, { busy: true })).toBe('agents');
    expect(render(patched, { busy: true, frame: 1 })).toBe('agents');
    expect(render(patched, { busy: true, mux: true })).toBe('agents');
  });

  it('idle/waiting, noPrefix + disabled match stock', () => {
    const same: State[] = [
      { busy: false },
      { busy: false, mux: true },
      { busy: true, noPrefix: true },
      { busy: false, noPrefix: true },
      { busy: true, disabled: true },
      { busy: false, disabled: true },
    ];
    for (const s of same) expect(render(patched, s)).toBe(render(FIXTURE, s));
    expect(render(patched, { busy: false })).toBe('✳ agents');
    expect(render(patched, { busy: true, disabled: true })).toBeNull();
  });

  it('busy flag also holds for an idle turn with a background shell', () => {
    expect(titleBusy(FIXTURE, 'idle', true)).toBe(false);
    expect(titleBusy(patched, 'idle', true)).toBe(true);
    expect(titleBusy(patched, 'busy', false)).toBe(true);
    expect(titleBusy(patched, 'idle', false)).toBe(false);
    expect(titleBusy(patched, 'waiting', true)).toBe(false);
  });

  it('returns null (logging) when the title statement is absent', () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(writeHideTitleSpinner('x=1;function y(){}')).toBeNull();
    expect(writeHideTitleSpinner(patched)).toBeNull();
    expect(
      writeHideTitleSpinner(FIXTURE.replace('"shell"', '"sh"'))
    ).toBeNull();
    errSpy.mockRestore();
  });
});

// Terminal-title component, verbatim from CC 2.1.328: the busy flag has its own
// variable and an ASCII pair serves a host that takes no glyphs.
const FIXTURE_328 =
  'var jre=["\\u25D0","\\u25D1"],qre="\\u2733",JDt=">",ZDt="*",tOt=960;function $re(h){let ut=k(1),{titles:A,isAnimating:N,noPrefix:H}=h,z=Le(A,G4o),oe=Le(A,Q4o),Ne=fp(),Ue=fZ()!==null,Ye=rO()!==null,[et,lt]=y(0),ft;if(ut[0]===R)ft=()=>lt(z4o),ut[0]=ft;else ft=ut[0];Tl(ft,oe||H||Ue||Ye||!N||!Ne?null:tOt);let Et=N&&!Ue,_t=Ye?Et?JDt:ZDt:Et?jre[et]??qre:qre;return wvt(oe?null:H?z:`${_t} ${z}`),null}' +
  'function Ive(po,yo,En,Jn){let $o=po==="idle"&&yo?"shell":po,fn,On;const tr=po==="busy",Bn=En||Jn;return tr}';

// Renders $re once with stubbed hooks → the string handed to useTerminalTitle.
const render328 = (src: string, s: State & { ascii?: boolean }) => {
  let title: string | null = null;
  const sentinel = {};
  const $re = new Function(
    'k,R,Le,G4o,Q4o,fp,fZ,rO,y,z4o,Tl,wvt',
    `${src};return $re;`
  )(
    () => [sentinel],
    sentinel,
    (m: object, f: (m: object) => unknown) => f(m),
    (m: { terminalTitle: string }) => m.terminalTitle,
    (m: { disabled: boolean }) => m.disabled,
    () => true,
    () => (s.mux ? 'tmux' : null),
    () => (s.ascii ? 'host' : null),
    () => [s.frame ?? 0, () => {}],
    (n: number) => n + 1,
    () => {},
    (t: string | null) => (title = t)
  );
  $re({
    titles: { terminalTitle: 'agents', disabled: !!s.disabled },
    isAnimating: s.busy,
    noPrefix: !!s.noPrefix,
  });
  return title;
};

describe('writeHideTitleSpinner on the CC 2.1.328 title', () => {
  const patched = writeHideTitleSpinner(FIXTURE_328)!;

  it('busy → bare title where stock shows a frame or ">"', () => {
    expect(render328(FIXTURE_328, { busy: true, frame: 1 })).toBe('◑ agents');
    expect(render328(FIXTURE_328, { busy: true, ascii: true })).toBe(
      '> agents'
    );
    for (const s of [{}, { frame: 1 }, { mux: true }, { ascii: true }])
      expect(render328(patched, { busy: true, ...s })).toBe('agents');
  });

  it('at rest, noPrefix + disabled match stock', () => {
    const same: (State & { ascii?: boolean })[] = [
      { busy: false },
      { busy: false, mux: true },
      { busy: false, ascii: true },
      { busy: true, noPrefix: true },
      { busy: true, disabled: true },
    ];
    for (const s of same)
      expect(render328(patched, s)).toBe(render328(FIXTURE_328, s));
    expect(render328(patched, { busy: false })).toBe('✳ agents');
    expect(render328(patched, { busy: false, ascii: true })).toBe('* agents');
  });

  it('carries the background-shell busy flag + refuses a second pass', () => {
    expect(titleBusy(patched, 'idle', true)).toBe(true);
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(writeHideTitleSpinner(patched)).toBeNull();
    errSpy.mockRestore();
  });
});

// CC 2.1.336, verbatim: the title mark = a built-in plugin's ui.title answer,
// + the session view's call site, reduced to the status it hands the title.
const FIXTURE_336 =
  'var c=["\\u25D0","\\u25D1"],x=["\\u2733"],k=[">"],I=["*"];function m(t){if(t.showsStatus)return{text:t.text};let n=t.status==="busy"&&!t.isMultiplexed,o=t.isAsciiOnly?k:c,i=t.isAsciiOnly?I:x;return{text:t.text,marks:n?o:i}}' +
  'function rle(Co,gn,Wn,Qr,de){let qt=[],Cn=Co==="idle"&&gn?"shell":Co,rn;let bs;if(qt[40]!==Wn||qt[41]!==Co||qt[42]!==Qr||qt[43]!==de)bs=e(Qae,{titles:de,status:Co,showsStatus:Qr,isAskedForProgress:Wn}),qt[40]=Wn,qt[41]=Co,qt[42]=Qr,qt[43]=de,qt[44]=bs;else bs=qt[44];return bs}';

interface Asked {
  status: string;
  ascii?: boolean;
  mux?: boolean;
  showsStatus?: boolean;
}

// The plugin's answer, rendered as the title component does: first mark +
// space + text, no mark → the text alone.
const render336 = (src: string, a: Asked): string => {
  const m = new Function(`${src};return m;`)();
  const answer = m({
    text: 'agents',
    status: a.status,
    showsStatus: !!a.showsStatus,
    isAsciiOnly: !!a.ascii,
    isMultiplexed: !!a.mux,
  }) as { text: string; marks?: string[] };
  const mark = answer.marks?.[0];
  return mark === undefined ? answer.text : `${mark} ${answer.text}`;
};

// The status the session view hands the title component.
const titleStatus = (src: string, status: string, shell: boolean): string =>
  new Function('e,Qae', `${src};return rle;`)(
    (_c: unknown, p: { status: string }) => p.status,
    {}
  )(status, shell, 0, 0, 0);

describe('writeHideTitleSpinner on the CC 2.1.336 title-mark plugin', () => {
  const patched = writeHideTitleSpinner(FIXTURE_336)!;

  it('busy or a background shell → bare title where stock shows a mark', () => {
    expect(render336(FIXTURE_336, { status: 'busy' })).toBe('◐ agents');
    expect(render336(FIXTURE_336, { status: 'busy', ascii: true })).toBe(
      '> agents'
    );
    for (const a of [{}, { ascii: true }, { mux: true }])
      expect(render336(patched, { status: 'busy', ...a })).toBe('agents');
    expect(render336(patched, { status: 'shell' })).toBe('agents');
  });

  it('at rest + showsStatus match stock', () => {
    const same: Asked[] = [
      { status: 'idle' },
      { status: 'waiting' },
      { status: 'idle', ascii: true },
      { status: 'busy', mux: true },
      { status: 'busy', showsStatus: true },
    ];
    for (const a of same.slice(0, 3))
      expect(render336(patched, a)).toBe(render336(FIXTURE_336, a));
    expect(render336(patched, { status: 'idle' })).toBe('✳ agents');
    expect(render336(patched, { status: 'idle', ascii: true })).toBe(
      '* agents'
    );
    expect(render336(FIXTURE_336, same[3])).toBe('✳ agents');
    expect(render336(patched, same[4])).toBe('agents');
  });

  it('hands the title the shell-aware status + refuses a second pass', () => {
    expect(titleStatus(FIXTURE_336, 'idle', true)).toBe('idle');
    expect(titleStatus(patched, 'idle', true)).toBe('shell');
    expect(titleStatus(patched, 'busy', false)).toBe('busy');
    expect(titleStatus(patched, 'idle', false)).toBe('idle');
    expect(titleStatus(patched, 'waiting', true)).toBe('waiting');
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(writeHideTitleSpinner(patched)).toBeNull();
    expect(
      writeHideTitleSpinner(FIXTURE_336.replace('"shell"', '"sh"'))
    ).toBeNull();
    errSpy.mockRestore();
  });
});
