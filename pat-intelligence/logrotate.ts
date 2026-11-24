/* Keeping the service log from growing forever (Félix plan, Phase 0: resources). run.sh appends the service's output to
   <PAT_HOME>/logs/pat-intelligence.log and keeps that file open, so it can't be renamed out from under it: when it passes
   5 MB, it's copied to .1 (older copies shift to .2 and .3; the oldest is dropped) and the live file is emptied in place.
   Appending continues at the new end. Checked once an hour by server.ts. */
import fs from 'node:fs';

export function rotateIfLarge(file: string, maxBytes = 5 * 1024 * 1024, keep = 3): boolean {
  let size = 0; try { size = fs.statSync(file).size; } catch { return false; }
  if (size <= maxBytes) return false;
  for (let i = keep - 1; i >= 1; i--) { try { fs.renameSync(file + '.' + i, file + '.' + (i + 1)); } catch { /* not there yet */ } }
  fs.copyFileSync(file, file + '.1');
  fs.truncateSync(file, 0);
  return true;
}
