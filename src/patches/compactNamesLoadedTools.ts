// Please see the note about writing patches in ./index

import { showDiff } from './index';

// After a compaction the schemas of the deferred tools that the model had
// loaded with ToolSearch (MCP tools above all) are gone, while the model
// still remembers using them. CC has a notice for this ("The following tools
// were loaded earlier in this conversation, but their schemas are no longer
// in your context ... use ToolSearch with select:<name> ..."), but its only
// producer is behind a feature flag that defaults to off, and the flag value
// cached on this machine is off too. So with feature flags off (a gateway,
// CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC) the notice never appears.
// CC 2.1.336:
//   h=s.addedNames.filter(...);if(h.length===0)return s;
//   if(!S("tengu_radiant_lemur",!1))return a("compact_names_loaded_tools","flag_off",{count:h.length}),s;
//   return c("compact_names_loaded_tools",{count:h.length}),{...s,loadedBeforeSummaryNames:h}
// CC 2.1.337: "Improved MCP tool calls after compaction on third-party
// providers or with telemetry or feature flags turned off: Claude now knows
// which tools it had loaded and can load them again". Patched: the flag check
// is removed, so the notice names those tools after every compaction.
export const writeCompactNamesLoadedTools = (
  oldFile: string
): string | null => {
  const pattern =
    /if\(![$\w]+\("tengu_radiant_lemur",!1\)\)return [$\w]+\("compact_names_loaded_tools","flag_off",\{count:[$\w]+\.length\}\),[$\w]+;/g;
  const matches = [...oldFile.matchAll(pattern)];
  if (matches.length !== 1 || matches[0].index === undefined) {
    console.error(
      `patch: compactNamesLoadedTools: expected 1 loaded-tools notice flag check, found ${matches.length}`
    );
    return null;
  }
  const start = matches[0].index!;
  const end = start + matches[0][0].length;
  const newFile = oldFile.slice(0, start) + oldFile.slice(end);
  showDiff(oldFile, newFile, '', start, end);
  return newFile;
};
