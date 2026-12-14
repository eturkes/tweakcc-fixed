import { describe, expect, it, vi } from 'vitest';

import { writeCompactNamesLoadedTools } from './compactNamesLoadedTools';

// Trimmed from CC 2.1.336: the producer of the "loaded earlier" notice after
// a compaction, with the feature-flag reader S, which answers its default
// here as it does with feature flags off.
const EXCERPT =
  'function mpo(e,o){try{return e.map((s)=>{if(s.type!=="deferred_tools_delta"||s.toolSearchAbsent===!0)return s;let g=new Set([...s.loadedNames??[],...s.surfacedNames??[],...s.replacedNames??[]]),h=s.addedNames.filter((y)=>o.has(y)&&!g.has(y));if(h.length===0)return s;if(!S("tengu_radiant_lemur",!1))return a("compact_names_loaded_tools","flag_off",{count:h.length}),s;return c("compact_names_loaded_tools",{count:h.length}),{...s,loadedBeforeSummaryNames:h}})}catch(s){return e}}';

type Delta = {
  type: string;
  addedNames: string[];
  loadedNames?: string[];
  loadedBeforeSummaryNames?: string[];
};
const producer = (src: string) =>
  new Function('S', 'a', 'c', `${src};return mpo;`)(
    (_name: string, fallback: boolean) => fallback,
    () => {},
    () => {}
  ) as (deltas: Delta[], available: Set<string>) => Delta[];

describe('writeCompactNamesLoadedTools', () => {
  const patched = writeCompactNamesLoadedTools(EXCERPT)!;
  const deltas: Delta[] = [
    {
      type: 'deferred_tools_delta',
      addedNames: ['mcp__neo__tabs', 'mcp__neo__gone'],
    },
  ];
  const available = new Set(['mcp__neo__tabs']);

  it('names the tools loaded before the summary with feature flags off', () => {
    expect(
      producer(EXCERPT)(deltas, available)[0].loadedBeforeSummaryNames
    ).toBeUndefined();
    expect(
      producer(patched)(deltas, available)[0].loadedBeforeSummaryNames
    ).toEqual(['mcp__neo__tabs']);
  });

  it('still names none when no loaded tool is left to name', () => {
    const none = producer(patched)(
      [{ ...deltas[0], loadedNames: ['mcp__neo__tabs'] }],
      available
    );
    expect(none[0].loadedBeforeSummaryNames).toBeUndefined();
  });

  it('returns null when the site is absent or the code is already patched', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(writeCompactNamesLoadedTools('function mpo(){}')).toBeNull();
    expect(writeCompactNamesLoadedTools(patched)).toBeNull();
    spy.mockRestore();
  });
});
