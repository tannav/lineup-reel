# lineup-reel

Renders the daily Instagram Reel for [The Lineup Is](https://www.thelineup.is): the day's card building itself to a soundtrack generated from scratch. It lives in a public repository because public repositories get free GitHub Actions minutes. Nothing secret is in it.

**How a day goes.** At 8 AM Eastern the slate-card worker makes the day's card, keeps the games on it and starts the workflow here (a GitHub cron at 8:05 and every 15 minutes after is the backup). The workflow fetches those games from the worker, makes the day's soundtrack, renders a 9:16 video with [Remotion](https://www.remotion.dev) and uploads it. The worker posts it to the Reels tab.

## The pieces

- `src/DailyCard.jsx`: the video, in five bars:
  - Bar 1: the game count runs up.
  - Bar 2: the games land on its beats, a chime each.
  - Bars 3 and 4: the card holds.
  - Bar 5: the App Store card.

  Everything stays in the band every view of a Reel leaves clear: under the Reels tab's header and above its caption and buttons, and inside the feed's 4:5 crop (below its name and audio line) and the profile grid's 3:4 crop.
- `src/OneGame.jsx`: design B, "the one game". The day's top game at full size: both logo discs, the matchup, its time and channel, and the whole read. The next best games are named under it near the end. It uses DailyCard's pieces, track and length, and the same App Store card.
- `src/designs.js`: which design a day gets. One or two games: B. Three or more: the designs take turns, one step a day from a fixed date (`ROTATION`, `EPOCH`), so each one gets big days and small days. Adding a design is one entry in `ROTATION` and one in `DESIGNS`. The upload carries the design (`design=` on `POST /reel`). The Short's description ends with a `design: B` line, so YouTube Studio can tell the designs apart. The title is the same for every design.
- `scripts/music.py`: the soundtrack, one piece per weekday. It uses the standard library only, so there's nothing to license. Tempo, key and chords come from `src/tracks.json`, which the video reads too, so the cuts land on the music.
- `scripts/daily.mjs`: fetch, render, upload. `--check` says whether a run is due without installing anything.

## Run it

```
npm ci
npm run studio                    # preview with sample data
node scripts/daily.mjs --local    # render today's Reel to out/<date>.mp4
node scripts/daily.mjs --local --design=B              # force a design, to out/<date>-B.mp4
node scripts/daily.mjs --local --props=saved.json      # render saved props instead of today's
npm test                          # the design rule and the Short's metadata
python3 scripts/music.py          # all seven soundtracks, to public/music/
```

The workflow needs one secret, `SLATE_CARD_REEL_SECRET`, which the worker checks on upload. You can run it by hand from the Actions tab: `dry` renders and stores without posting, and `force` posts now. To stop the Reels, disable the workflow here or set `INSTAGRAM_REELS = "false"` on the worker. If GitHub ever pauses the schedule for inactivity, re-enable it from the Actions tab.

## YouTube Shorts

After the Reel is up, `scripts/youtube.mjs` sends the same video to YouTube as a Short, titled with the question people search ("Best games to watch tonight, Oct 12: Dodgers at Brewers"). The description lists the day's games and links the ranked slate. `node scripts/youtube.mjs --print` shows today's title and description without sending anything.

YouTube locks every upload from an unaudited API project to Private, and a locked video can't be made public. Until our own Google Cloud project passes YouTube's API audit, the upload goes through a [Make.com](https://www.make.com) scenario that uses Make's own YouTube connection. To set it up (free plan, about 60 operations a month):

1. Create a scenario. First module: **Webhooks → Custom webhook**. Copy its URL.
2. Second module: **HTTP → Get a file**, URL = `video_url` from the webhook.
3. Third module: **YouTube → Upload a Video**. Connect the @TheLineupIs channel with Make's default connection, not a custom OAuth client. Title = `title`, Description = `description`, file = the HTTP module's data, Privacy = Public, Made for kids = No, Category = Sports.
4. Turn the scenario on, and save the webhook URL here as the repository secret `MAKE_YOUTUBE_WEBHOOK`.
5. Test once: run the workflow with `force`, and check that the Short shows **Public** in YouTube Studio, not "Private (locked)". If it's locked, the connection isn't Make's own; reconnect it.

Without the secret, the step logs that it skipped and the Reel is unaffected. Once the audit passes, this step can call the YouTube Data API directly instead.

The serif is The Lineup Is's own typeface. It is loaded from the website at render time and is not part of this repository. Inter comes from Google Fonts.

Remotion is used under its free license, which covers companies of up to three people.

© 2026 The Lineup Is LLC. All rights reserved.
