# Double Rummy: hand-off for the finishing session

Written 8 December 2026, end of the first build session. Repo: https://github.com/Nonnorounet/Double-Rummy

## What it is

A digital version of the family's Double Rummy (the game Scoreticker keeps score for). It runs as:

- a web page on GitHub Pages: `https://nonnorounet.github.io/Double-Rummy/` (online play works here)
- an Android APK, built by GitHub Actions like Scoreticker (`latest` release, `DoubleRummy.apk`)
- a trial artifact on claude.ai: https://claude.ai/artifact/RJqgKNcgqCqFntdKEM8Px5 (play on one device only: the artifact viewer blocks WebRTC, so online play cannot work there)

Style: /mono-ui for the table and UI (silver-grey / near-black, square boxes, hard shadows, #8f1707 / #a34134 for "now"), cards in colour drawn in the /roguelite-characters watercolour plate style. EN/FR toggle, everything translated (the user chose that). Follows system light/dark.

## Rules as agreed with the user (all built and tested in `engine.js`)

- 2 packs of 54 (108 cards, 4 jokers). 2 to 6 players. 7 rounds: run of 3, set of 3, run & set of 3, run of 4, set of 4, run & set of 4, all out.
- 10 cards each, dealt one at a time starting left of the dealer. The next card is turned over to start the discard pile; the player left of the dealer starts. Dealer moves clockwise each round.
- Turn: take the top discard or the unseen top of the pack, put down if you can, then discard one card.
- Run: same suit in sequence, Ace low or high, no wrap (K-A-2 not allowed). Set: same rank; duplicates from the two packs are allowed (7♥ 7♥ 7♠ is fine). Longer than the round's minimum is fine.
- First put-down must contain the round's requirement (extra groups allowed in the same put-down). Once down, a player may put down any runs/sets and add to anyone's put-downs.
- Joker replaces any card, max 1 per put-down, can never be added to cards already on the table. No joker swapping.
- Rounds 1–6: you go out by discarding your last card (so you must always keep one card to discard).
- Round 7: no put-downs during the round; you go out by laying all 11 cards (your 10 + the card you took) in one turn, no discard.
- Scoring left in hand: joker 15, ace 11, J/Q/K 10, others face value. Lowest total after 7 rounds wins.
- End of round: all cards go to the bottom of the pack, NO shuffle (one shuffle at game start only). If the pack runs out, the discard pile minus its top card is turned over unshuffled.

## Files

- `app/src/main/assets/` is the web game AND the APK's assets (the Pages workflow publishes this folder):
  - `engine.js`: pure rules engine + computer players (`DR.newGame`, `DR.act`, `DR.viewFor`, `DR.botStep`, `analyse`, `tryAdd`, `meets`, `candidates`, `partition`).
  - `art.js`: watercolour card faces as SVG blob URLs (`CardArt.face(r, s, animate)`, `CardArt.back()`); 4-colour suits (hearts red, diamonds orange-red, spades indigo, clubs dark green); court cards are faceless hooded figures; J/Q/K/A/joker have idle animations (breathing, halo glow, lantern flicker, joker mask sway).
  - `index.html`: the whole UI: home, setup, host lobby, join, table, Scoreticker panel, sheets, networking.
  - `table3d.js`: the 3D table (three.js). Square table for 2 to 4 players, pentagon for 5, hexagon for 6, one player per side, put-downs laid in each player's zone, pack and discard in the middle, opponents' hands as fans of backs. The view turns so your seat is nearest; drag to turn, pinch / wheel / + − to zoom, the house button resets. It only draws: `index.html` feeds it `DR.viewFor` views and uses `pick()` for taps and drops and `rectOf()` for the flying-card animations. "Put-downs" opens a sheet with a tab per player (also opened by tapping a name plate or someone's cards). Menu → "Table: 3D / flat" switches back to the old flat layout, which is also used if WebGL fails.
  - `three.min.js`: three.js r159 UMD build, bundled so the APK works offline.
  - `peerjs.min.js` (PeerJS 1.5.5, bundled), `fonts/` (Space Grotesk, JetBrains Mono woff2).
- Android: `app/` copied from Scoreticker, package `com.nonnorounet.doublerummy`, INTERNET permission added, own release keystore, kept out of the repo: the APK workflow reads it from the Actions secrets `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS` and `KEY_PASSWORD` (the keystore was in the first commit, so it is still in git history). Launcher icon (Dec 2026): the home-screen fan (K hearts, joker, A spades) rendered from art.js on the app red; foreground and monochrome layers are PNGs in `res/drawable-*dpi`, background is `res/drawable/ic_launcher_bg.xml`, PNG fallbacks in `res/mipmap-*dpi`, web favicon `assets/favicon.png` and `apple-touch-icon.png`.
- Workflows: `build.yml` (APK + `latest` release), `pages.yml` (GitHub Pages), `cleanup-artifacts.yml`.

## What works (tested in headless Chromium)

- Full 7-round games against computer players, played through the UI to the end, no errors, all 108 cards always accounted for (engine sim: 200 bot games, 0 rule errors).
- Hand held as a fan pinned to the bottom of the screen (just built at the end of the session, at the user's request):
  - tap a card to lift/select it; slide along the fan to run through cards (lift on hover, select on release);
  - pull cards up out of the fan and drop them: on the discard pile = discard; on a put-down = add; on the table = lay a group (before the first put-down, groups wait on the table in a dashed red outline and lay automatically once the round's requirement is met; round 7 waits for "Go out"); back into the fan = reorder;
  - drag the pack or discard card down into the fan to draw (tap still works);
  - cards arc into the fan when drawn and on the deal; fan re-spreads smoothly; buttons remain as backup (Sort, Group, Clear, main button).
- Opponents' chips show a mini fan of card backs. Cards fly between pack, discard, chips and table.
- Pass-and-play: with several people on one device, a "pass the device to X" sheet hides the hand between turns.
- Scoreticker panel (collapsible black bar at top): rounds × players, current round in red, dealer D badges, totals with the leader inverted; opens automatically at round end with the new row popping in. Round-end sheet shows everyone's leftover cards and points.
- Saves the game in localStorage ("Resume game" on the home screen). Menu: rules, card animation on/off, leave game.

## Online play: built, NOT yet tested for real

PeerJS (public 0.peerjs.com signalling, Google STUN + PeerJS TURN). The host's device runs the engine; guests send moves and receive a view with other hands hidden.
- Host: "Host an online game" → 5-letter room code (peer id `dblrummy-nnr-CODE`), Share link `…/Double-Rummy/?join=CODE`, guests appear in the seat list, host can add computer players and local people, then deals.
- Guest: "Join an online game" → name + code. Reconnects automatically; token in localStorage so a guest rejoins their seat ("Rejoin game CODE" on home).
- Host menu: "Computer plays for offline players".
- Host reload: resumes with the same code; guests reconnect.

## To do tomorrow

1. Check the Actions runs: APK build (Robolectric launch test + release) and Pages deploy. If Pages fails on `enablement`, switch Pages on in Settings → Pages → Source: GitHub Actions (the user can do this in one click).
2. Test online play for real: two devices (phone APK + browser on the Pages URL). Check WebRTC in the Android WebView (`file://` origin); if PeerJS can't connect there, load assets through `WebViewAssetLoader` (androidx.webkit) or point the APK at the Pages URL with offline fallback.
3. User trial feedback on the fan (it was built last thing; the user has not tried it yet). Republished to the trial artifact.
4. Done: launcher icon replaced (fanned cards on red).
5. Polish ideas: sound off by default; haptic tick on drop (APK); landscape/tablet layout (fan wider, table beside piles); keyboard reorder in the fan.
6. Known nit: computer players can occasionally take very long rounds in all-bot games (about 1 game in 100 in simulation); not an issue once a person is playing.

## How to test locally

- Engine: `node tests/sim.js app/src/main/assets/engine.js` (if the tests folder is added) or require `engine.js` in Node: it exports the same API.
- UI: open `app/src/main/assets/index.html` from disk in Chromium; Playwright scripts used this session drove a full game through `stageGroup(ids)`, `dropCards(ids, 'disc' | {g: id} | 'felt' | 'fan')` and real mouse drags.
