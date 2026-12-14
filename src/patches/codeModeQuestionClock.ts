// Please see the note about writing patches in ./index

import { showDiff } from './index';

// Code Mode stops a script dispatched in the background (the "async" lane,
// every script in bypass or auto mode) 2 hours after it starts, and a second
// 2-hour timer stops the work a returned script left running, an unawaited
// tools.AskUserQuestion(...) included. Only the classic lane holds its clock
// while a dialog waits for the person, and in bypass or auto mode only for a
// dialog left to the person (a question), not a permission prompt
// (CC 2.1.336):
//   et=ki()&&m==="classic"&&Ne!==void 0,pe=!et,tt=(g)=>{let{mode:h}=X(e);
//   if(ve===void 0||(h==="bypassPermissions"||to(h))&&!g)return pe=!0,()=>{};
//   return ve.hold()},ot={...e,...,...et&&{requestDialog:mo(Ne,tt),...}}
// mo() calls tt(leftToPerson) around each dialog: a question (a tool that
// requires the person) holds the clock in any mode, a permission prompt only
// where the mode asks. The wall clock: ve=fo(Ii,()=>{...},Y), fo() = a timer
// with hold(). The left-running timer cannot be held:
//   h=new Promise((I)=>{g=I,te.onIdle=I}),N=Ot(Ii,()=>{an=!0,Et?.()},Pwe)
// So a question still open at 2 hours closes, and Claude reads "The user
// doesn't want to proceed with this tool use". Patched: the async lane wraps
// its dialogs too, and the left-running timer becomes a holdable fo() timer
// stored in the wall-clock variable (cleared by then), so an open question
// holds whichever clock is running, and every dialog holds it in every mode:
// a permission prompt in bypass or auto mode waits for the person too, as in
// CC 2.1.340.
const WINDOW = 60000;

const esc = (s: string): string => s.replace(/[$]/g, '\\$');

export const writeCodeModeQuestionClock = (oldFile: string): string | null => {
  const lane =
    /([$\w]+)=[$\w]+\(\)(&&([$\w]+)==="classic")&&[$\w]+!==void 0,[$\w]+=!\1,[$\w]+=\(([$\w]+)\)=>\{let\{mode:([$\w]+)\}=[$\w]+\([$\w]+\);if\(([$\w]+)===void 0\|\|(\(\5==="bypassPermissions"\|\|[$\w]+\(\5\)\)&&!\4)\)return /g;
  const laneMatches = [...oldFile.matchAll(lane)];
  if (laneMatches.length !== 1 || laneMatches[0].index === undefined) {
    console.error(
      `patch: codeModeQuestionClock: expected 1 Code Mode dialog-hold lane check, found ${laneMatches.length}`
    );
    return null;
  }
  const laneMatch = laneMatches[0];
  const laneIndex = laneMatch.index!;
  const clockVar = laneMatch[6];
  const region = oldFile.slice(laneIndex, laneIndex + WINDOW);

  // The wall clock, set once the script starts: ve=fo(Ii,()=>{let ...
  const wall = new RegExp(
    `[;,]${esc(clockVar)}=([$\\w]+)\\(([$\\w]+),\\(\\)=>\\{let `,
    'g'
  );
  const wallMatches = [...region.matchAll(wall)];
  if (wallMatches.length !== 1) {
    console.error(
      `patch: codeModeQuestionClock: expected 1 Code Mode wall clock, found ${wallMatches.length}`
    );
    return null;
  }
  const [, holdable, clock] = wallMatches[0];

  // The left-running timer of a returned script.
  const late = new RegExp(
    `\\.onIdle=[$\\w]+\\}\\),([$\\w]+)=[$\\w]+\\(${esc(clock)},(\\(\\)=>\\{[$\\w]+=!0,[$\\w]+\\?\\.\\(\\)\\}),([$\\w]+)\\)`,
    'g'
  );
  const lateMatches = [...region.matchAll(late)];
  if (lateMatches.length !== 1 || lateMatches[0].index === undefined) {
    console.error(
      `patch: codeModeQuestionClock: expected 1 Code Mode left-running timer, found ${lateMatches.length}`
    );
    return null;
  }
  const lateMatch = lateMatches[0];
  const [lateText, cancelVar, onLimit, limit] = lateMatch;
  const assignText = lateText.slice(lateText.indexOf('}),') + 3);
  const lateStart =
    laneIndex + lateMatch.index! + lateText.length - assignText.length;
  const lateEnd = lateStart + assignText.length;
  const lateCode = `${cancelVar}=(${clockVar}=${holdable}(${clock},${onLimit},${limit})).clear`;

  // Edit the later site first so the lane offsets stay valid.
  const afterLate =
    oldFile.slice(0, lateStart) + lateCode + oldFile.slice(lateEnd);
  showDiff(oldFile, afterLate, lateCode, lateStart, lateEnd);

  // Every dialog holds the clock, in every mode.
  const exemptStart = laneIndex + laneMatch[0].lastIndexOf(laneMatch[7]);
  const exemptEnd = exemptStart + laneMatch[7].length;
  const afterExempt =
    afterLate.slice(0, exemptStart) + '!1' + afterLate.slice(exemptEnd);
  showDiff(afterLate, afterExempt, '!1', exemptStart, exemptEnd);

  const laneStart = laneIndex + laneMatch[0].indexOf(laneMatch[2]);
  const laneEnd = laneStart + laneMatch[2].length;
  const newFile = afterExempt.slice(0, laneStart) + afterExempt.slice(laneEnd);
  showDiff(afterExempt, newFile, '', laneStart, laneEnd);
  return newFile;
};
