// Staff decision engine (2026-10-18, roadmap step 21 / Patrick's priority 3). The model rates the 10 points of the
// application (✅ / ⚠️ / ❌, each citing their answer); THIS file turns those marks into the confidence and the verdict,
// so a 58% can never come out as a 1-week trial again.
//   confidence = the 10 marks (✅ 1, ⚠️ 0.5, ❌ 0) as a percentage, minus 5 points per unanswered question —
//                a HEURISTIC from the rated evidence, labelled as such (no outcome history to calibrate it yet).
//   verdict    = Patrick's table (below). A hard rule failing (under 2 h a day, harsh bans, agreement refused) is always
//                "Not accepted", whatever the score; "accepted directly" needs all 10 ✅, never just a high number.

export interface StaffScore {
  score: number;
  good: number;
  warn: number;
  bad: number;
  rated: number;
}

const POINT_RE = /^\s*(?:\d{1,2}[.)]\s*)?(✅|⚠️|⚠|❌)\s*[^\n:]{2,60}:/gmu;

export function scoreReview(review: string, unanswered = 0): StaffScore {
  let good = 0, warn = 0, bad = 0;
  for (const m of review.matchAll(POINT_RE)) {
    if (m[1] === '✅') good++;
    else if (m[1] === '❌') bad++;
    else warn++;
  }
  const rated = good + warn + bad;
  const raw = rated ? ((good + warn * 0.5) / Math.max(rated, 10)) * 100 : 0;
  const score = Math.max(0, Math.min(100, Math.round(raw - unanswered * 5)));
  return { score, good, warn, bad, rated };
}

// Patrick's policy (2026-10-18). 70-80% follows "the same as below 60%" as he wrote it — asked to confirm.
export function staffVerdict(s: StaffScore, forced: string | null): string {
  if (forced) return forced;
  const { score, bad, good } = s;
  if (score < 50) return '❌ Not accepted';
  if (score < 60) return bad > 0 ? '❌ Not accepted' : '🟡 Accepted as a TRIAL for 3-4 weeks';
  if (score < 70) return '🟡 Accepted as a TRIAL for 2-3 weeks';
  if (score < 80) return '🟡 Accepted as a TRIAL for 3-4 weeks';
  if (score < 90) return '🟡 Accepted as a TRIAL for 1-2 weeks';
  if (score < 100 || good < 10) return '🟡 Accepted as a TRIAL for 5 days';
  return '✅ Accepted directly as staff';
}

/** Rewrites the review's CONFIDENCE and VERDICT lines from the marks. Untouched if it isn't a rated review. */
export function applyStaffPolicy(review: string, opts: { unanswered?: number; forced?: string | null } = {}): { review: string; score: StaffScore | null; verdict: string | null } {
  const s = scoreReview(review, opts.unanswered || 0);
  if (s.rated < 6) return { review, score: null, verdict: null };
  const verdict = staffVerdict(s, opts.forced || null);
  const confLine = `CONFIDENCE SCORE: ${s.score}% (heuristic from the 10 points: ${s.good} ✅, ${s.warn} ⚠️, ${s.bad} ❌${opts.unanswered ? `, ${opts.unanswered} unanswered` : ''})`;
  let out = /^.*CONFIDENCE SCORE.*$/im.test(review) ? review.replace(/^.*CONFIDENCE SCORE.*$/im, confLine) : `${review}\n${confLine}`;
  out = /^.*\bVERDICT\b.*$/im.test(out) ? out.replace(/^.*\bVERDICT\b.*$/im, `VERDICT: ${verdict}`) : out.replace(confLine, `${confLine}\nVERDICT: ${verdict}`);
  return { review: out, score: s, verdict };
}
