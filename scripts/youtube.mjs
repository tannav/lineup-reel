#!/usr/bin/env node
// The day's Reel as a YouTube Short. Runs after daily.mjs has rendered and uploaded the video,
// so the MP4 is already served by the worker at /reel/<date>.mp4.
//
// YouTube locks every upload from an unaudited API project to Private, and a locked video can't
// be made public. Until our own project passes the audit, uploads go through a Make.com scenario
// that uses Make's own YouTube connection: a webhook receives {video_url, title, description}, an
// HTTP module fetches the file, and YouTube "Upload a Video" posts it Public. See the README.
//
//   node scripts/youtube.mjs          send today's Short (skips quietly without the webhook)
//   node scripts/youtube.mjs --print  print the title and description, send nothing
//
// The description ends with the day's design as a stable token ("design: B"), so Shorts can be
// grouped by design in YouTube Studio. The title never changes with the design: a different title
// would be a second difference between the designs, and the test couldn't tell them apart.
//
// Env: MAKE_YOUTUBE_WEBHOOK (secret; never printed), SLATE_CARD_URL (defaults to the worker),
// REEL_DESIGN (the design daily.mjs rendered; without it, the same rule picks it again).
import { pickDesign } from '../src/designs.js';

const BASE = (process.env.SLATE_CARD_URL || 'https://slate-card.thelineup-is.workers.dev').replace(/\/$/, '');
const SITE = 'https://www.thelineup.is';
const APP = 'https://apps.apple.com/us/app/the-lineup-is/id6760086098';
const print = process.argv.includes('--print');

export function shortDate(dateStr) {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[Number(dateStr.slice(4, 6)) - 1]} ${Number(dateStr.slice(6, 8))}`;
}

// The day's hashtags, from the worker's caption (its last line): the top game's two teams, then
// each league in the picks, five at most. YouTube links the first three above the title and
// ignores every hashtag on a video that has more than 15. A vertical video under three minutes is
// a Short on its own, so the description doesn't spend a tag on #Shorts.
export function captionHashtags(p) {
  const last = String(p.caption || '').trim().split('\n').pop().trim();
  if (!/^#\w+(\s+#\w+)*$/.test(last)) return [];
  return [...new Set(last.split(/\s+/))].filter((t) => t.toLowerCase() !== '#shorts').slice(0, 5);
}

// The title opens with the top game's own reason to watch (its "why", the same line the video
// shows), so each day's Short reads differently and starts with a hook, not a date. When the why
// names neither team, the matchup goes in front. Then the day's hashtags, as many as fit in
// YouTube's 100 characters. No why, or one too long: the matchup and "the game to watch today".
export const TITLE_MAX = 100;
export function shortTitle(p) {
  const top = (p.rows || [])[0] || {};
  const matchup = top.matchup || '';
  const why = String(top.why || '').trim().replace(/[.\s]+$/, '');
  const names = matchup.split(/\s+(?:at|vs\.?|v)\s+/i).flatMap((side) => side.split(/\s+/)).filter((w) => w.length >= 4);
  const namesATeam = names.some((w) => why.toLowerCase().includes(w.toLowerCase()));
  // A why that names only players ("Edwards and Jokic ...") still beats the fallback when the
  // matchup won't fit in front of it; the hashtags name the teams.
  const hooks = why ? (namesATeam || !matchup ? [why] : [`${matchup}: ${why}`, why]) : [];
  const fallback = matchup ? `${matchup}: the game to watch today` : `Best games to watch today, ${shortDate(p.dateStr)}`;
  const base = hooks.find((h) => h.length <= TITLE_MAX) || fallback;
  let title = base;
  for (const tag of captionHashtags(p)) {
    if (`${title} ${tag}`.length > TITLE_MAX) break;
    title = `${title} ${tag}`;
  }
  return title;
}

export function shortMeta(p, design = pickDesign(p)) {
  const rows = (p.rows || []).slice(0, 5);
  const top = rows[0]?.matchup || '';
  const title = shortTitle(p);
  const when = (r) => (r.capsule?.text ? ` · ${r.capsule.text}` : '');
  // The description says what the video says: design B is the one game, so its description
  // leads with that game and lists the next two as "also tonight", never "the best five".
  const body = design === 'B'
    ? [
        rows.length === 1 ? p.headline?.plain || '' : `${p.total ? `${p.total} games today. ` : ''}Here's the one to watch.`,
        `${top}${when(rows[0] || {})}${rows[0]?.why ? `\n${rows[0].why}` : ''}`,
        rows.length > 1 ? `Also tonight:\n${rows.slice(1, 3).map((r) => `${r.matchup}${when(r)}`).join('\n')}` : '',
      ]
    : [
        p.headline?.plain || '',
        rows.map((r) => `${r.rank}. ${r.matchup}${when(r)}${r.why ? `\n${r.why}` : ''}`).join('\n\n'),
      ];
  const description = [
    ...body,
    `Every game tonight, ranked: ${SITE}/tonight`,
    `The Lineup Is ranks every game by whether it's worth watching and tells you why. Free on iPhone and iPad: ${APP}`,
    captionHashtags(p).join(' '),
  ].filter(Boolean).join('\n\n');
  return { title, description: `${description.slice(0, 4880)}\n\ndesign: ${design}` };
}

async function main() {
  const res = await fetch(`${BASE}/reel/props.json`);
  if (!res.ok) throw new Error(`props: HTTP ${res.status}`);
  const p = await res.json();
  if (p.state === 'empty' || !p.rows?.length) { console.log(`${p.dateStr}: a quiet day, no Short.`); return; }
  const design = process.env.REEL_DESIGN || pickDesign(p);
  const meta = shortMeta(p, design);
  if (print) { console.log(`${meta.title}\n\n${meta.description}`); return; }
  const hook = process.env.MAKE_YOUTUBE_WEBHOOK;
  if (!hook) { console.log('MAKE_YOUTUBE_WEBHOOK is not set; skipping the Short.'); return; }
  const video_url = `${BASE}/reel/${p.dateStr}.mp4`;
  const head = await fetch(video_url, { method: 'HEAD' });
  if (!head.ok) throw new Error(`the Reel isn't served yet: HTTP ${head.status}`);
  const r = await fetch(hook, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ date: p.dateStr, video_url, design, ...meta }),
    signal: AbortSignal.timeout(60e3),
  });
  // Only the status: the response and the URL could identify the scenario.
  console.log(`${p.dateStr}: Short sent to the uploader, HTTP ${r.status}`);
  if (!r.ok) process.exit(1);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
