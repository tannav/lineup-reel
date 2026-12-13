// Design B, "the one game": the day's top game at full size, cut to the same soundtrack and the
// same five bars as DailyCard (A). Bar 1 builds the headline; on bar 2 the two logo discs land on
// the chime, then the matchup and its time, then the read; bars 3 and 4 hold it, and the next best
// games are named under it; bar 5 is the same App Store card. Everything is A's own pieces (fonts,
// mesh, smoked-glass pane, discs, capsule, end card), and everything sits between SAFE_TOP and
// SAFE_BOTTOM, the band every Shorts and Reels view leaves clear.
import React from 'react';
import { AbsoluteFill, Audio, Easing, Img, interpolate, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { CREAM, PAD_X, SAFE_BOTTOM, SAFE_TOP, SANS, WHITE, Capsule, Disc, EndCard, Headline, hold, timeline, useArrive } from './DailyCard.jsx';
import { oneGameHeadline } from './designs.js';

const PANE_X = 48;
const PANE_Y = 52;
const INNER = 1080 - 2 * PAD_X - 2 * PANE_X;
// The pane starts under the headline (two lines: 58 px Inter at 1.22, the 74 px serif accent at
// 1.2), the date line (30 px, 10 above) and a 28 px gap, and runs to SAFE_BOTTOM.
const PANE_TOP = SAFE_TOP + Math.ceil(58 * 1.22 + 74 * 1.2) + 10 + 36 + 28;
const BUDGET = 1920 - SAFE_BOTTOM - PANE_TOP - 2 * PANE_Y - 16; // 16: margin for the estimate
const NEXT = { size: 30, lead: 1.3, gap: 34 };

// Sizes, largest first. The layout takes the largest that fits the game's text: the read is
// always shown in full, so a long read means smaller type, not a cut.
const TIERS = [
  { disc: 220, matchup: 76, capsule: 32, why: 44 },
  { disc: 196, matchup: 68, capsule: 30, why: 40 },
  { disc: 172, matchup: 60, capsule: 28, why: 37 },
  { disc: 150, matchup: 54, capsule: 27, why: 34 },
];

// Inter's average advance per character class, in ems; good to a few percent on real text, and
// padded below. It only picks a size: the text still wraps in the browser.
function textWidth(t, size, bold) {
  let em = 0;
  for (const c of t) {
    if (c === ' ') em += 0.26;
    else if (/[.,;:'’!|]/.test(c)) em += 0.27;
    else if (/[0-9]/.test(c)) em += 0.6;
    else if (/[A-Z]/.test(c)) em += 0.68;
    else if (/[a-z]/.test(c)) em += 0.53;
    else em += 0.58;
  }
  return em * size * (bold ? 1.06 : 1) * 1.05;
}

function lineCount(text, size, bold, width = INNER) {
  const words = (text || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return 0;
  const space = textWidth(' ', size, bold);
  let lines = 1;
  let x = 0;
  for (const w of words) {
    const ww = textWidth(w, size, bold);
    if (x && x + space + ww > width) { lines += 1; x = ww; } else x += (x ? space : 0) + ww;
  }
  return lines;
}

export const nextBestText = (rows) => rows.slice(1, 3).map((r) => r.matchup);

function heroHeight(row, t) {
  return t.disc + 36
    + lineCount(row.matchup, t.matchup, true) * t.matchup * 1.15 + 22
    + t.capsule * 1.2 + 16 + 30
    + (row.why ? lineCount(row.why, t.why, false) * t.why * 1.32 : 0);
}

const nextHeight = (names) => NEXT.gap + 2 + 26 + lineCount(`Next best: ${names.join(' and ')}.`, NEXT.size, false) * NEXT.size * NEXT.lead;

// The largest size whose hero and "next best" line fit; with no size that fits both, the line
// goes and the hero takes the room. Exported for the studio and for checking a day by hand.
export function layoutFor(rows) {
  const top = rows[0];
  const names = nextBestText(rows);
  if (names.length) {
    const extra = nextHeight(names);
    const t = TIERS.slice(0, 3).find((x) => heroHeight(top, x) + extra <= BUDGET);
    if (t) return { t, next: names };
  }
  const t = TIERS.find((x) => heroHeight(top, x) <= BUDGET) || TIERS[TIERS.length - 1];
  return { t, next: [] };
}

// The pair as in DailyCard, at full size, read left to right like the matchup: the away disc
// lands on the chime, then the home disc comes in from the right to its overlap, an expo-out move.
const HeroPair = ({ row, size, at }) => {
  const frame = useCurrentFrame();
  const p = useArrive(at);
  const meet = interpolate(frame, [at + 5, at + 35], [0, 1], { ...hold, easing: Easing.out(Easing.exp) });
  const lift = (q) => ({ opacity: q, transform: `translateY(${(1 - q) * 44}px) scale(${0.92 + 0.08 * q})`, transformOrigin: '50% 50%' });
  if (row.isEvent || !row.awayMonogram) {
    return <div style={{ alignSelf: 'flex-start', ...lift(p) }}><Disc src={row.homeLogo || row.awayLogo} mono={row.homeMonogram || row.awayMonogram} size={size} /></div>;
  }
  return (
    <div style={{ display: 'flex' }}>
      <div style={lift(p)}><Disc src={row.awayLogo} mono={row.awayMonogram} size={size} /></div>
      <div style={{ marginLeft: -Math.round(size * 0.28), opacity: Math.min(1, meet * 2.5), transform: `translateX(${(1 - meet) * size * 0.6}px)` }}>
        <Disc src={row.homeLogo} mono={row.homeMonogram} size={size} />
      </div>
    </div>
  );
};

const Hero = ({ row, t, next, tl }) => {
  const frame = useCurrentFrame();
  const at = (beats) => Math.round(beats * tl.beat);
  const title = useArrive(at(5));
  const read = useArrive(at(6), { damping: 22 });
  const more = interpolate(frame, [at(10), at(10) + 12], [0, 1], hold);
  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      <HeroPair row={row} size={t.disc} at={at(4)} />
      <div style={{ marginTop: 36, display: 'flex', flexDirection: 'column', gap: 22, opacity: title, transform: `translateY(${(1 - title) * 40}px)` }}>
        <div style={{ fontFamily: SANS, fontWeight: 600, fontSize: t.matchup, lineHeight: 1.15, letterSpacing: -0.6, color: WHITE, textWrap: 'balance' }}>{row.matchup}</div>
        <Capsule capsule={row.capsule} size={t.capsule} beat={tl.beat} />
      </div>
      {row.why ? <div style={{ marginTop: 30, fontFamily: SANS, fontSize: t.why, lineHeight: 1.32, color: 'rgba(255,255,255,.88)', textWrap: 'pretty', opacity: read, transform: `translateY(${(1 - read) * 24}px)` }}>{row.why}</div> : null}
      {next.length ? (
        <div style={{ marginTop: NEXT.gap, paddingTop: 26, borderTop: '2px solid rgba(255,255,255,.18)', fontFamily: SANS, fontWeight: 500, fontSize: NEXT.size, lineHeight: NEXT.lead, color: 'rgba(255,255,255,.72)', opacity: more, transform: `translateY(${(1 - more) * 16}px)` }}>
          <span style={{ color: CREAM }}>Next best: </span>
          {next.map((m, i) => (
            <React.Fragment key={m}>
              {i ? ' and ' : ''}<span style={{ color: WHITE, fontWeight: 600 }}>{m}</span>
            </React.Fragment>
          ))}.
        </div>
      ) : null}
    </div>
  );
};

const Card = (props) => {
  const frame = useCurrentFrame();
  const { tl } = props;
  const rows = (props.rows || []).slice(0, 5);
  const { t, next } = layoutFor(rows);
  const date = interpolate(frame, [tl.date, tl.date + 10], [0, 1], hold);
  const pane = useArrive(tl.pane, { damping: 22 });
  const away = interpolate(frame, [tl.end - 2, tl.end + 10], [0, 1], hold);
  return (
    <AbsoluteFill style={{ padding: `${SAFE_TOP}px ${PAD_X}px ${SAFE_BOTTOM}px`, display: 'flex', flexDirection: 'column', filter: away ? `blur(${away * 16}px)` : undefined, opacity: 1 - 0.35 * away }}>
      <Headline headline={oneGameHeadline(props)} total={props.total} tl={tl} />
      <div style={{ fontFamily: SANS, fontWeight: 500, fontSize: 30, color: 'rgba(255,255,255,.86)', marginTop: 10, opacity: date }}>{props.dateLine}</div>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', marginTop: 28, padding: `${PANE_Y}px ${PANE_X}px`, borderRadius: 60, background: 'linear-gradient(180deg, rgba(28,18,12,.62), rgba(28,18,12,.40))', border: '2px solid rgba(255,255,255,.16)', boxShadow: '0 27px 55px rgba(0,0,0,.14)', opacity: pane, transform: `translateY(${(1 - pane) * 40}px) scale(${0.975 + 0.025 * pane})` }}>
        {rows[0] ? <Hero row={rows[0]} t={t} next={next} tl={tl} /> : null}
      </div>
    </AbsoluteFill>
  );
};

export const OneGame = (props) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const tl = timeline(props.weekday);
  const push = interpolate(frame, [0, durationInFrames], [1, 1.07]);
  return (
    <AbsoluteFill style={{ background: '#2C2825' }}>
      {props.mesh ? <Img src={props.mesh} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', transform: `scale(${push})` }} /> : null}
      <Card {...props} tl={tl} />
      <EndCard tl={tl} />
      {props.track ? <Audio src={staticFile(props.track)} /> : null}
    </AbsoluteFill>
  );
};
