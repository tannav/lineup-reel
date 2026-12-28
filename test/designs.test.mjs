import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DESIGNS, EPOCH, ROTATION, daysSinceEpoch, oneGameHeadline, pickDesign } from '../src/designs.js';
import { shortMeta } from '../scripts/youtube.mjs';

const rows = (n) => Array.from({ length: n }, (_, i) => ({ rank: i + 1, matchup: `Away ${i + 1} at Home ${i + 1}`, capsule: { text: '7:00 PM ET · TNT' }, why: 'A reason.' }));
const day = (dateStr, n) => ({ dateStr, rows: rows(n), headline: { plain: 'x' } });

test('no games: no video', () => {
  assert.equal(pickDesign(day('20261213', 0)), null);
  assert.equal(pickDesign({ dateStr: '20261213' }), null);
  assert.equal(pickDesign(), null);
});

test('one or two games: always B, whatever the date', () => {
  for (let d = 1; d <= 28; d++) {
    const dateStr = `202612${String(d).padStart(2, '0')}`;
    assert.equal(pickDesign(day(dateStr, 1)), 'B');
    assert.equal(pickDesign(day(dateStr, 2)), 'B');
  }
});

test('three or more games: A on the epoch, then alternating by day', () => {
  assert.equal(pickDesign(day(EPOCH, 3)), 'A');
  assert.equal(pickDesign(day('20261202', 3)), 'B');
  assert.equal(pickDesign(day('20261203', 5)), 'A');
  assert.equal(pickDesign(day('20261213', 5)), 'A');
  assert.equal(pickDesign(day('20261214', 4)), 'B');
});

test('the row count above two does not change the pick', () => {
  for (const n of [3, 4, 5, 8]) assert.equal(pickDesign(day('20261214', n)), 'B');
});

test('the rotation runs across month, year and DST boundaries, and before the epoch', () => {
  assert.equal(daysSinceEpoch('20261231') - daysSinceEpoch('20261230'), 1);
  assert.equal(daysSinceEpoch('20270101') - daysSinceEpoch('20261231'), 1);
  assert.equal(daysSinceEpoch('20270315') - daysSinceEpoch('20270314'), 1); // US DST starts 3-14
  assert.equal(daysSinceEpoch('20271107') - daysSinceEpoch('20271106'), 1); // and ends 11-07
  assert.equal(pickDesign(day('20261130', 3)), 'B');
  assert.equal(pickDesign(day('20261129', 3)), 'A');
  let prev = pickDesign(day('20261225', 3));
  for (let d = 26; d <= 31; d++) {
    const cur = pickDesign(day(`202612${d}`, 3));
    assert.notEqual(cur, prev);
    prev = cur;
  }
});

test('each design lands on every weekday', () => {
  const seen = { A: new Set(), B: new Set() };
  for (let i = 0; i < 14; i++) {
    const d = new Date(Date.UTC(2026, 11, 1 + i));
    const dateStr = d.toISOString().slice(0, 10).replace(/-/g, '');
    seen[pickDesign(day(dateStr, 5))].add(d.getUTCDay());
  }
  assert.equal(seen.A.size, 7);
  assert.equal(seen.B.size, 7);
});

test('every design in the rotation can be rendered', () => {
  for (const id of ROTATION) assert.ok(DESIGNS[id]?.composition, id);
  assert.equal(DESIGNS.B.chimes(2), 1);
  assert.equal(DESIGNS.A.chimes(7), 5);
});

test('a bad date is an error, not a silent pick', () => {
  assert.throws(() => pickDesign(day('2026-12-13', 3)));
});

test('B headline keeps the count and never says five', () => {
  const lineup = { state: 'lineup', headline: { lead: '182 games today. Here are the best ', accent: 'five', trail: '.' } };
  assert.deepEqual(oneGameHeadline(lineup), { lead: '182 games today. Here’s the ', accent: 'one', trail: ' to watch.' });
  const one = { state: 'one', headline: { lead: '9 games today. Only ', accent: 'one', trail: ' is worth watching.' } };
  assert.equal(oneGameHeadline(one), one.headline);
  const finals = { state: 'finals', headline: { lead: '40 games today. The best ', accent: 'three', trail: ', final.' } };
  assert.deepEqual(oneGameHeadline(finals), { lead: '40 games today. The best ', accent: 'one', trail: ', final.' });
});

test('the Short ends with the design token, and the title is the same for every design', () => {
  const p = day('20261213', 5);
  const a = shortMeta(p, 'A');
  const b = shortMeta(p, 'B');
  assert.equal(a.title, b.title);
  assert.match(a.description, /\n\ndesign: A$/);
  assert.match(b.description, /\n\ndesign: B$/);
  // The descriptions differ on purpose: each says what its own video shows (V, 12-13).
  assert.match(shortMeta(p).description, /design: A$/); // the rule, when no design is passed
});

test('a long description still ends with the token', () => {
  const p = day('20261213', 5);
  p.rows.forEach((r) => { r.why = 'w'.repeat(2000); });
  const { description } = shortMeta(p, 'B');
  assert.ok(description.length <= 4900);
  assert.match(description, /design: B$/);
});

// 12-13 (V): a B day's description says what the video says — the one game, then "also tonight".
test('design B description leads with the one game and never says "best five"', () => {
  const p = { dateStr: '20261213', total: 182, headline: { plain: '182 games today. Here are the best five.' },
    rows: [1, 2, 3, 4, 5].map((n) => ({ rank: n, matchup: `Game ${n}`, capsule: { text: `${n}:00 PM ET` }, why: `why ${n}` })) };
  const b = shortMeta(p, 'B').description;
  assert.match(b, /^182 games today\. Here's the one to watch\.\n\nGame 1 · 1:00 PM ET\nwhy 1\n\nAlso tonight:\nGame 2 · 2:00 PM ET\nGame 3 · 3:00 PM ET/);
  assert.doesNotMatch(b, /best five|Game 4/);
  assert.match(b, /\ndesign: B$/);
  assert.match(shortMeta(p, 'A').description, /^182 games today\. Here are the best five\.\n\n1\. Game 1/);
  assert.equal(shortMeta(p, 'A').title, shortMeta(p, 'B').title);
});

// 12-18 (V): the day's hashtags (teams, then leagues) end the description instead of #Shorts.
test('the description carries the day\'s hashtags, five at most, before the design token', async () => {
  const { captionHashtags } = await import('../scripts/youtube.mjs');
  const p = { dateStr: '20261218', total: 120, headline: { plain: '120 games today.' },
    caption: 'Tonight\n\n#Indiana #BYU #CollegeFootball #MLS #SerieA',
    rows: [{ rank: 1, matchup: 'Indiana at BYU', capsule: { text: '8:00 PM ET' }, why: 'w' }] };
  assert.deepEqual(captionHashtags(p), ['#Indiana', '#BYU', '#CollegeFootball', '#MLS', '#SerieA']);
  assert.match(shortMeta(p, 'A').description, /\n\n#Indiana #BYU #CollegeFootball #MLS #SerieA\n\ndesign: A$/);
  assert.equal(captionHashtags({ caption: 'No tags here' }).length, 0);
  assert.deepEqual(captionHashtags({ caption: 'x\n#A1 #B2 #C3 #D4 #E5 #F6 #A1' }), ['#A1', '#B2', '#C3', '#D4', '#E5']);
});

// 12-26 (V): the title opens with the top game's why (the hook), then as many tags as fit in 100.
test('the title is the hook, then hashtags that fit', async () => {
  const { shortTitle, TITLE_MAX } = await import('../scripts/youtube.mjs');
  const caption = 'x\n\n#ManCity #Newcastle #PremierLeague #NHL #WhatToWatch';
  const game = (matchup, why) => ({ dateStr: '20261226', caption, rows: [{ rank: 1, matchup, why }] });
  // The why names a team: it stands alone, and tags fill the rest.
  assert.equal(shortTitle(game('Man City at Newcastle', 'Haaland has four goals in three games as Manchester City visit Newcastle United')),
    'Haaland has four goals in three games as Manchester City visit Newcastle United #ManCity #Newcastle');
  // The why names neither team: the matchup goes in front.
  assert.equal(shortTitle(game('Lightning at Panthers', 'Kucherov has 26 assists in his last 20.')),
    'Lightning at Panthers: Kucherov has 26 assists in his last 20 #ManCity #Newcastle #PremierLeague');
  // The matchup doesn't fit in front of a players-only why (12-28): the why alone.
  assert.match(shortTitle(game('Timberwolves at Nuggets', 'Edwards and Jokic headline a West matchup after splitting their April meetings')),
    /^Edwards and Jokic headline a West matchup after splitting their April meetings #ManCity/);
  // No why, or one too long for the title: the matchup and "the game to watch today".
  assert.match(shortTitle(game('Man City at Newcastle', '')), /^Man City at Newcastle: the game to watch today #ManCity/);
  assert.match(shortTitle(game('Man City at Newcastle', 'w'.repeat(120))), /^Man City at Newcastle: the game to watch today/);
  for (const why of ['', 'short', 'w'.repeat(99), 'w'.repeat(300)]) assert.ok(shortTitle(game('A at B', why)).length <= TITLE_MAX);
  // No tags in the caption: the title is just the hook.
  assert.equal(shortTitle({ dateStr: '20261226', rows: [{ matchup: 'Indiana at BYU', why: 'Indiana are unbeaten' }] }), 'Indiana are unbeaten');
});
