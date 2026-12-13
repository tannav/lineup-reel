// Which design the day's Short uses, and the few rules each design needs outside the video. Pure,
// with no imports, so scripts/daily.mjs can read it in --check before anything is installed and
// the tests can run it on their own.
//
//   A  the ranked list (DailyCard.jsx)
//   B  the one game (OneGame.jsx): the top game at full size, the next ones named at the end
//
// The point of having more than one is to learn which holds viewers, so the choice is a rule, not
// a taste call, and the upload and the YouTube description both record it.

export const DESIGNS = {
  // `chimes` is how many games land on the beat, which picks the day's track (music.py writes
  // one chime per game on bar 2). B lands one game, so it takes the one-chime track.
  A: { composition: 'DailyCard', chimes: (rows) => Math.min(rows, 5) },
  B: { composition: 'OneGame', chimes: () => 1 },
};

// Days with three or more games go round this list, one step a day from EPOCH. Two entries and a
// seven-day week share no factor, so each design lands on every weekday in turn (Sundays are big,
// Tuesdays small) instead of owning the same days forever. Adding a design is one entry here plus
// its line in DESIGNS.
export const ROTATION = ['A', 'B'];
export const EPOCH = '20261201';

const utcDay = (dateStr) => Date.UTC(Number(dateStr.slice(0, 4)), Number(dateStr.slice(4, 6)) - 1, Number(dateStr.slice(6, 8))) / 86400e3;

export function daysSinceEpoch(dateStr) {
  if (!/^\d{8}$/.test(dateStr || '')) throw new Error(`dateStr must be YYYYMMDD, got ${dateStr}`);
  return utcDay(dateStr) - utcDay(EPOCH);
}

// null: no video (a quiet day). One or two games: B, because a list of one or two is the one game
// with less room. Three or more: the rotation.
export function pickDesign({ dateStr, rows } = {}) {
  const n = rows?.length || 0;
  if (n === 0) return null;
  if (n <= 2) return 'B';
  const i = daysSinceEpoch(dateStr) % ROTATION.length;
  return ROTATION[(i + ROTATION.length) % ROTATION.length];
}

// B's headline, from the worker's: the same count sentence, then the one game. The worker's own
// one-game headline ("Only one is worth watching.") already says it, so it stays as it is.
export function oneGameHeadline({ state, headline }) {
  if (state === 'one') return headline;
  const lead = headline?.lead || '';
  const i = lead.indexOf('. ');
  const count = i > 0 ? `${lead.slice(0, i + 1)} ` : '';
  return state === 'finals'
    ? { lead: `${count}The best `, accent: 'one', trail: ', final.' }
    : { lead: `${count}Here’s the `, accent: 'one', trail: ' to watch.' };
}
