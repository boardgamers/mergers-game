# Acquire — 26 December 2026

BGS registration: `acquire`, version `1`. Release artifacts: engine `0.0.19`, viewer `0.0.28`.

## Early-drop cancellation (26 December 2026)

- Engine `0.0.19` cancels immediately when any player drops during setup or round 1, using the existing `round(data) = ceil(turn / seats)` definition. Cancelled states are ended with no current player, final scoring, forfeit ranking or dropped-seat auto-play. Later drops retain auto-play and forfeit settlement. Cancellation is idempotent and survives serialization and exact replay.
- Replay accepts legacy unmarked drops, the intermediate top-level-only cancellation format, and new per-entry cancellation markers, including mixed histories and four-hands drop groups. Drops of tentative previews are rejected so uncommitted moves cannot leak. Achievements return empty and analysis creation rejects cancelled games.
- Viewer `0.0.28` distinguishes cancellation from a settled finish throughout visibility, Lloyd's purchase/bank masking, limited logs and net-worth projections. It shows a localized Game cancelled status in all 17 catalogs, without rankings, winner, forecast, game summary or scored replay. Desktop and mobile captures were inspected.
- `pnpm check` passed: 365 engine tests, 93 viewer tests, formatting, lint (two existing viewer warnings), TypeScript/Svelte and both builds. `pnpm test:browser` passed 68 locale/viewport combinations and 25 integration scenarios, including private holdings, Lloyd's bank caps and proof that cancelled games never enter replay. `git diff --check` passed.
- Known separate limitations: BGS's generic analysis availability/UI needs a cancelled-source guard because finished games bypass `canLaunchAnalysisMode`; the engine rejects creation defensively. Pre-existing public-log `positionAt` reconstruction issues for masked 1962 opening holdings and Lloyd's purchases remain outside this cancellation change; cancelled games do not enter that projector.
- Published source `98ce6d1` non-force to GitHub `origin` and Coyo `coyogit`, both `main`; both remote refs were fetched back and match the delivered commit. Uploaded engine `0.0.19`, then activated viewer `0.0.28` as bundle `split-29355e2bc93b75de5f1d`. Hosted engine, JS and CSS bytes match the local artifacts. Engine SHA-256: `b90d017ca3021d23cd686634bbd926ffadd88a32bcfca59630081ca442fbf060`; viewer JS SHA-256: `f5683d33a6c9ffdd845dd710001f2b68a2c08241edec2f468c0b36e387e9b767`; CSS SHA-256: `1efdb34eee582042860022ae2704d990881301eb86fc0266caa7db8a2bac1d4b`.
- Read-only Kubernetes inspection confirmed both serving game-server pods activated the exact uploaded engine URL and key `acquire_1_acquire-engine_0.0.19_1965cab899495b6c`, with `achievementsProbed: true` and the revision-3, 26-definition manifest. The public catalog advertises engine `0.0.19` and the activated viewer; the public Acquire page and 26-entry achievement album load. Public visibility, BGS version `1`, `meta.bots`, `meta.replay`, `meta.multiplayerUndo`, options, tutorials and unrelated viewer settings are preserved. The English CMS rules were updated from `docs/admin/rules.md` and verified byte-for-byte with title, visibility and other fields preserved. No production games were created or played. Receipts stay ignored under `release/publish/20261226-181712-98ce6d1/`.

## Previous release — 14 December 2026

BGS registration: `acquire`, version `1`. Release artifacts: engine `0.0.18`, viewer `0.0.27`.
Source: <https://github.com/boardgamers/mergers-game>. The live game is public; preserve its current visibility when updating.

## Multiplayer async handoff undo (14 December 2026)

- Engine `0.0.18` adds `canUndoMove` for safe, exactly replayable handoffs between BGS
  players (including four-hands ownership). It rejects stripped or ended states, dropped
  seats, opponent/automatic actions and any tile draws, bank tiles or bonus reveals across
  the entire transition. Private drafts, saved-state formats and rules remain unchanged.
- Viewer `0.0.27` keeps host undo separate from private draft undo: parent-only
  `undo:available` / `undo:state`, localized countdown and expiry, untimed solo support,
  and a pending lock released only by actual rollback, host revocation, dispatch failure or
  timeout. Same-length and longer-log updates do not acknowledge an undo. Replay, analysis,
  spectators, ended games and unsaved drafts hide the control. All 17 catalogs include the
  host action. The browser test also caught and fixed the player-table actor lookup during
  merger-disposal replay, which omits merger decision state.
- Integrated `origin/main` at `a4bbc39` before release validation. `pnpm check` passed:
  354 engine tests, 91 viewer tests, formatting, types, builds and lint (three existing
  warnings). `pnpm test:browser` passed 68 locale/viewport combinations and 24 integration
  scenarios, including an unrelated opponent update while host undo is pending. Desktop
  and mobile captures in both themes were inspected. `git diff --check` passed.
- Published source `fc926aa` non-force to GitHub `origin` and Coyo `coyogit`, both `main`
  and `moon/multiplayer-undo`. Uploaded engine `0.0.18`, then activated viewer `0.0.27`
  as bundle `split-b1be56b7666bc50c9eaa`. Hosted tarball, JS and CSS bytes match the checked
  local artifacts; the extracted engine passed safe-handoff replay and blocked-draw checks.
- Read-only Kubernetes inspection confirmed both serving game-server pods (nodes `coyo`
  and `bgs-par2-c`) activated the exact uploaded engine URL, key
  `acquire_1_acquire-engine_0.0.18_26be139ec0ecf690`, by 04:29:23 UTC. The installer changed
  `meta.multiplayerUndo` from false to true; fresh admin and public game info agree, with
  `meta.bots: true`, `meta.replay: true`, public visibility and BGS version `1` preserved.
  The packed revision-3 achievement manifest matches the live manifest. No production
  games were created or played. Apart from engine package, viewer artifact fields,
  `meta.multiplayerUndo` and `updatedAt`, all metadata matches the pre-upload snapshot;
  options, CMS, achievements and unrelated viewer settings were not changed.
- Engine SHA-256: `20332d32232f9d6164754bb49bf918c602efbf52ed1f7dca3aca73eae78865a8`.
  Deployment and verification receipts stay ignored under
  `release/publish/20261214-multiplayer-undo/`.

## Two-tile dead tiles at the end of the turn (13 December 2026)

- Engine `0.0.17` only. New two-tile games replace dead tiles only at the end of the turn,
  with the draw, like one-tile games: a tile dead when the turn starts stays in hand, unplayable
  (rules.md §4.1). This also fixes the 1962 edition with two tiles, which discarded dead tiles at
  the start of each turn although 1962 keeps them in hand (§17.3). New two-tile games record
  `twoTilesEndDraw`; two-tile games logged before also replace dead tiles at the start of the
  turn, and replay exactly. The English CMS rules no longer mention a start-of-turn swap.
- `pnpm check` passed (343 engine and 78 viewer tests). Published source commit `6175314`:
  engine `0.0.17` (hosted archive matches the local tarball; public, BGS version `1`; viewer
  stays `0.0.26`; setup options unchanged), then the English CMS rules, after checking the live
  page matched the previous release. Host activation was not checked. Snapshots are ignored
  under `release/publish/20261213-070843-6175314/`.

## Shorter endings on the large board (9 December 2026)

- Engine `0.0.16` only. The large board ends at 51 by default and may now end at 41 or 31,
  through new `endSize` items `large41` and `large31` (rules.md §15). Separate item names
  keep the form switching to 51 when the large board is chosen, and leave plain `41` and
  `31`, which large-board games created with engine `0.0.15` ignored, replaying unchanged.
  Large-board games from before the 51+ bracket ignore the new items.
- `pnpm check` passed (340 engine and 78 viewer tests). Published source commit `dc81bb5`:
  engine `0.0.16` (hosted archive matches the local tarball; viewer stays `0.0.26`), then,
  about 90 seconds later, the new `endSize` items merged into the live options (no other field
  changed; public, BGS version `1`) and the English CMS rules updated. The live form offers 41
  and 31 on classic and small boards and switches to 51, with 41 and 31 as alternatives, on the
  large board. Host activation was not checked. Snapshots are ignored under
  `release/publish/20261209-205719-dc81bb5/`.

## Third bonus, large-board 51+ bracket and setup fixes (9 December 2026)

- Engine `0.0.15` and viewer `0.0.26`. New house rule `tertiaryBonus` (default off, ignored in
  the 2016 edition): the third-largest holder gets 2.5× the share price rounded to the nearest
  $100; a sole holder still takes only the first and second bonuses; ties share the places they
  occupy (rules.md §10.1). Two-player bank mode includes the bank.
- New large-board games get the 51+ price bracket ($100 above 41–50) and end at 51 (`bracket51`,
  rules.md §8). Large-board games logged before keep 41+ as the top bracket and end at 50, and
  replay exactly.
- The post-game summary counts third bonuses and third places (also correcting 2016 games), and
  works out tie losses from each place's amount.
- Setup metadata: the third-bonus checkbox is hidden for the 2016 edition; team play shows only for
  four players; the large board offers only the 51-tile end;
  labels use a typographic apostrophe, since BGS showed `Lloyd&#39;s`. BGS hides unavailable
  controls; it cannot grey them out. Bot valuations include third bonuses, but bot strategy is
  not tuned for them.
- `pnpm check` passed (339 engine and 78 viewer tests); browser checks passed (68
  locale/viewport combinations, 23 scenarios), run against the dev server with `ACQUIRE_TEST_URL`
  because `scripts/check-browser.mjs` cannot spawn `pnpm` on Windows. Published source commit
  `28cecf2`: engine `0.0.15` (hosted archive matches the local tarball) and viewer `0.0.26`
  (bundle `split-9234db59aa3154e9cfca`, verified and activated by the platform publisher). Merged
  into the live options: `tertiaryBonus`, the `endSize` items, `requiredPlayers` on team play and
  two-player mode, and the apostrophe labels; no other metadata field changed, and the game stays
  public with BGS version `1` and `meta.bots: true`. The English CMS rules page was updated
  (title and visibility preserved). The live new-game form shows team play only for 4 players,
  two-player mode only for 2, only the 51 end on the large board and no third-bonus checkbox
  under the 2016 edition. Host activation of the engine was not checked. Snapshots are ignored
  under `release/publish/20261209-204135-28cecf2/`.
- Hotfix the same day: with two-player mode limited to 2 players, the live form showed the
  selects below it under the wrong labels once more than 2 players were chosen. The
  `requiredPlayers` condition was removed from the live two-player mode declaration (and from
  `gameinfo.json`); the engine still ignores the mode outside 2 players. Team play keeps its
  4-player condition.

## Faster bots with memory (2 December 2026)

- Engine `0.0.14` only. A slow bot turn delayed the next engine call in game
  Open-acquire-7978787b (a SlowEngineCall of 5.8 s, the only engine incident): BGS queues every
  engine call behind bot turns. Legal moves are now built valid instead of rejecting candidates
  one by one, and the bot caches chain valuations and standings. Bot moves are unchanged: 5,161
  heuristic and 1,301 search decisions match the previous engine, and legal moves match in
  11,814 states. The slowest turn found at six players on the large board with five shares a
  turn and unlimited swaps fell from 6.7 s to 0.84 s (median 0.24 s) on the development PC.
- With a limited log, bots remember older public trades the way a player might
  (`src/memory.ts`): each bot's recall depends on its name, memories fade by round, and big
  trades stick longer. Bots without memory forgot unlimited swaps once they scrolled out of the
  log. Bots also value a share lead more when it is safe. Search-bot A/B over 420 games each:
  memory won 288 to 132 in limited-log games; the new valuation won 235 to 187 in mixed setups.
  Strength against human players is unmeasured. Rules, options and saved games are unchanged.
- The English rules page notes bot memory.
- `pnpm check` passed (333 engine and 76 viewer tests) and the achievement art test verified all
  26 assets; the packed engine's `dist` matches the build, which played a six-bot limited-log
  game on the large board to the end (slowest turn 465 ms). Published source commit `736022c`:
  uploaded engine `0.0.14` only (viewer stays `0.0.25`, options unchanged) and updated the
  English CMS rules (title and visibility preserved). The hosted archive matches the local
  tarball; apart from `engine.package`, the live metadata matches the pre-release snapshot and
  stays public with BGS version `1` and `meta.bots: true`. The public game info lists engine
  `0.0.14`; the achievement manifest is unchanged, so it gives no installer evidence, and host
  activation was not checked. Snapshots are ignored under
  `release/publish/20261202-210418-736022c/`.

## Editions, board sizes, stock sale and achievements (2 December 2026)

- Engine `0.0.13` and viewer `0.0.25`. New setup options, all defaulting to the existing game:
  **Rules** (`edition`: 1976 default, Lloyd's, 2016, 1962; rules.md §17), **Board size**
  (`boardSize`: classic, small 10×8, large 14×10) and **Stock sale** (`stockSale`, off; §9.2).
  Classic games keep their normalized options, log and exact replay.
- Bot seats now use the Monte Carlo search bot over an improved heuristic (standings-first
  buying, a share cap at a guaranteed majority, merger avoidance, stock sales and Lloyd's
  holding estimates). Both decide from their own player's view only.
- Achievement revision 3 adds nine definitions and icons (edition and large-board wins,
  refounding, four-chain merger, 13-share final sale, $70k and $100k); the 17 existing
  definitions and icons are unchanged.
- `logSlice` now masks entries as a spectator sees them, so BGS's log data no longer carries
  Lloyd's purchases or the 1962 deal.
- The English rules page is reorganised and covers the editions, board sizes and stock sale.
  Setup labels for the new options are English only.
- `pnpm check` passed (327 engine and 76 viewer tests); browser checks passed 68 locale/viewport
  combinations and 23 integration scenarios; the achievement art test verified all 26 assets.
  The built engine played bot turns under every edition and the large board with stock sale.
  Published source commit `a726a38`: uploaded the nine new achievement icons (the 17 existing
  assets unchanged), engine `0.0.13`, activated viewer `0.0.25` (bundle
  `split-742331b53eb48b38a0a2`), inserted the `edition`, `boardSize` and `stockSale`
  declarations into the live options in local order, and updated the English CMS rules. The
  public game info lists engine `0.0.13` with the 26-definition revision-3 manifest, which the
  installer publishes only after loading the engine. Hosted engine, JS and CSS bytes match the
  local artifacts. Apart from engine, viewer, options, achievement manifest and the nine new
  assets, the final metadata matches the pre-release snapshot; it stays public with BGS
  version `1` and `meta.bots: true`. Snapshots are ignored under
  `release/publish/20261202-081934-a726a38/`.

## Bot seats (21 November 2026)

- Engine only. The wrapper exports `moveAI`, so the BGS installer enables bot seats for Acquire. A bot plays one turn per call, choosing each decision from its own player's view only (`viewFor`): opponents' hands, the draw order and private holdings are never used, and private holdings are estimated from the public log or, with a limited log, from the bank's public counts. Rules, options and saved games are unchanged; human moves and replays behave as before. `bot.spec.ts` checks legal play to the end under every option family, exact replay, and that disguising hidden information leaves every decision unchanged. Benchmark (`bot.bench.js`, 2–6 players across option sets): first or tied first in 46 of 48 games against random players and 90 of 96 against casual-style players; no rejected decisions; about 1.5 ms per decision. Strength against experienced human players is unmeasured.
- `pnpm check` passed (298 engine and 76 viewer tests); the packed engine played a four-bot game to the end and replayed exactly. The benchmark is excluded from the package. Published source commit `480ad63`: uploaded engine `0.0.12` only (viewer stays `0.0.24`, options and CMS unchanged). The hosted archive matches the local tarball; apart from `engine.package`, the live metadata matches the pre-release snapshot and stays public with BGS version `1`. The installer then set `meta.bots: true`, which it does only after loading an engine that exports `moveAI`, and the public game info lists engine `0.0.12` with an unchanged achievement manifest. Deployment snapshots are ignored under `release/publish/20261121-015515-480ad63/`.

## Endgame summary (21 November 2026)

- Viewer only. Once a game has ended, a Game summary button under the final results opens a tabbed summary (overview, timeline, mergers, chains, stock) built from the game log. It is hidden during replay and never shown before the end, when holdings may be private or the log limited. Its strings are in all 17 catalogs. The summary was run on all 23 finished Acquire games on BGS: every player's money breakdown equals final cash and every stock flow matches final holdings, across limited logs, four hands, stock swaps, two-tile turns and 3–6 players.
- `pnpm check` passed (295 engine and 76 viewer tests); browser checks passed 68 locale/viewport combinations and 23 integration scenarios; the built bundle was checked by hand on desktop and phone widths, including replay hiding the button. Published source commit `2e29fa3`: activated viewer `0.0.24` only (engine stays `0.0.11`, options and CMS unchanged). The final metadata remains public with BGS version `1`; apart from the viewer, every field matches the pre-release snapshot. Hosted JS and CSS bytes match local artifacts, and the public game info lists the new viewer. Deployment snapshots are ignored under `release/publish/20261121-013327-2e29fa3/`.

## Merger tile confirmation (21 November 2026)

- Viewer only. When undo is on and a tile placement would end it, because the tile merges chains and bonuses are paid, the viewer asks for confirmation first. This applies even when the placement is the turn's first move. It reuses the existing final-step warning text, and quiet placements are unchanged. The endgame summary added in the same source is only reachable from the local dev harness, not the shipped viewer. Its `summary.*` strings are in all 17 catalogs.
- `pnpm check` passed (295 engine and 76 viewer tests); browser checks passed 68 locale/viewport combinations and 23 integration scenarios. Published source commit `e4aa122`: activated viewer `0.0.23` only (engine stays `0.0.11`, options and CMS unchanged). The final metadata remains public with BGS version `1`; apart from the viewer, every field matches the pre-release snapshot. Hosted JS and CSS bytes match local artifacts, and the public game info lists the new viewer. Deployment snapshots are ignored under `release/publish/20261121-012254-e4aa122/`.

## Merger order house rules (19 November 2026)

- Two optional setup rules, both off by default and omitted from normalized options when off, so existing games and replays are unchanged: `freeMergerOrder` lets the merging player choose the order of all defunct chains whenever there are two or more, regardless of size; `disposalOrder: shares` has merger stock decisions go largest holding first, ties clockwise from the merging player. The order prompt names the house rule in all 17 catalogs.
- `pnpm check` passed (295 engine and 74 viewer tests); browser checks passed 68 locale/viewport combinations and 23 integration scenarios. Both rules were also played through in the dev harness, with the standard order checked unchanged. Published source commit `9fc7569`: uploaded engine `0.0.11`, activated viewer `0.0.22`, appended the `freeMergerOrder` and `disposalOrder` declarations to the live options and updated the English CMS rules. The final metadata remains public with BGS version `1`; apart from engine, viewer and options, every field matches the pre-release snapshot, including the 17-definition achievement manifest. Hosted engine, JS and CSS bytes match local artifacts, and the public game info lists the new engine, viewer and options. Deployment snapshots are ignored under `release/publish/20261119-125658-108114b/`. Game-server activation of the engine cannot be established without server logs.

## Achievement artwork activation (14 November 2026)

- Approved source: `aaba0c771e680f4e9ca2e3f5a9f76ad5eb916c6f`; independent reviewer
  `sub-1794659183275-7e43d81e`. Engine `0.0.10`, revision 2, all 17 asset-backed definitions
  are live. [Sanitized combined asset and activation receipt](achievement-activation-0.0.10.json)
  records source, asset, package and first-upload adoption evidence (private local paths omitted).
- Exact original and publicly hosted tarball SHA-256:
  `83d4da12cc5e842d73fbc944e91575c89a6909b7d40bc812d3e2860af98e51ba`.
  No rebuild or repack. Public GET `/api/boardgame/acquire/info/latest` matched the package,
  complete manifest and asset references. All 17 achievement images and seven preserved
  pictogram/screenshots passed public-byte hash, size and full WebP decode checks.
- `scripts/test-achievement-art.mjs` passed against the extracted packed wrapper with a
  Pillow-enabled Python: official manifest schema, full PNG/contact-sheet decode, source
  hashes, exact asset references and unchanged evaluator. All receipt source PNG hashes matched.
- The existing `achievement-fifty-thousand` first upload was adopted unchanged, not uploaded
  twice. Viewer `0.0.21`, settings, options and public visibility remain untouched; the
  coordinator's receipt records unchanged metadata. This source-delivery pass made only
  public GET requests, no production writes, games or previews.
- Source delivery targets canonical `https://github.com/boardgamers/mergers-game` main
  non-force; `MikeIsom/mergers-game` is not a required release mirror.

## Achievements release (14 November 2026)

- Engine `0.0.9` adds the official protocol `0.11.0` optional achievement hooks with
  revision 1 and 17 definitions. See [the manifest, evidence and release prerequisites](achievements.md).
- `pnpm check` passed: formatting, lint (two existing warnings), TypeScript/Svelte,
  288 engine tests, 74 viewer tests, and both production builds. `git diff --check` passed.
  No UI change: browser screenshots were not required or run. A read-only independent
  review found no blocking issue; original-seat and settlement-guard tests were expanded
  following its feedback. A fresh independent review approved `190e59ff`; the user
  authorized canonical delivery and BGS publication.
- Fresh preflight found live engine `0.0.8` from the dead-tile release. Integrated its
  source/version records from `upstream/release-dead-tile` (`30c7223`) and advanced this
  engine to `0.0.9`; achievement source remains exactly as approved. Viewer `0.0.21`
  is retained, not republished.

- Published source `ccd6c0c134930bccb0a776889ddae1c07d9e8a00` non-force to canonical
  `boardgamers/mergers-game` main. The optional upstream copy to `MikeIsom/mergers-game`
  was denied by GitHub permissions; canonical delivery succeeded.
- Re-ran `pnpm check` after integrating the prior release: 288 engine and 74 viewer tests,
  type checks and both builds passed. Extracted engine `0.0.9` from its packed archive;
  official schemas, all 17 revision-1 definitions, a complete legal game fixture, pure
  extraction and replay equivalence passed against that packed code.
- Uploaded engine only. Hosted archive SHA-256:
  `3be2b8244065599632d266efead4cac57441a803ead3ee5b1f9ca9761ad5f6e1`.
  Read-only production inspection on `coyotech-base` confirmed initialized installer state,
  `active.acquire_1.engine` exactly matching the uploaded `0.0.9` artifact,
  `achievementsProbed: true`, and the exact 17-definition revision-1 manifest.
- Public `/api/boardgame/acquire/info/1` exposes the exact packed manifest.
  [Acquire's album](https://boardgamers.space/badges/games/acquire) was inspected in-browser:
  all 17 entries and their text icons render. The platform currently wraps the four-letter
  `SWAP` mark inside its small badge circle; this is cosmetic, not an asset or schema failure.
  No production games were created or played and no awards were fabricated.
- Final metadata differs only in `engine.package`, installer-published `achievementManifest`
  and `updatedAt`. Public visibility, viewer `0.0.21`, options, preferences, tutorials,
  CMS references and all other metadata remain unchanged. Ignored snapshots, packed
  archive and verification receipts: `release/publish/acquire-achievements-190e59f/`.

## Dead-tile replacement (6 November 2026)

- A drawn tile that would merge two safe chains is discarded and replaced at once, repeating until the hand holds no dead tile or the pool is empty. New games record `deadDrawsReplaced`; older games and replays keep the previous behavior. With two tiles per turn, a tile made dead during the turn is replaced with the end-of-turn draw. The hand hint and English rules match.
- `pnpm check` passed (278 engine and 74 viewer tests); browser checks passed 68 locale/viewport combinations and 23 integration scenarios. Published source commit `a592198`: uploaded engine `0.0.8`, activated viewer `0.0.21` and updated the English CMS rules. The final metadata remains public with BGS version `1`, and every other field matches the pre-release snapshot. Hosted engine, JS and CSS bytes match local artifacts. Deployment snapshots are ignored under `release/publish/20261106-112714-a592198/`. Game-server activation of the engine cannot be established without server logs.

## November update (4 November 2026)

- Replace the public-holdings setup checkbox with a four-level holdings-visibility selector (private, cash, cash and total share count, or public), while retaining compatibility with old games.
- Offer independent hand sizes of 6, 8, 10 or 12 tiles; relax founding/merger restrictions for new two-tile games without changing old replays. Show every viewer the same limited-log window (current turn plus the previous round).
- Streamline merger confirmation, stock trades, turn summaries and undo warnings; tighten the desktop layout and phone placement controls. Fix the stock-swap panel when its default chain is off the board.
- `pnpm check` passed; `pnpm test:browser` passed 68 locale/viewport combinations and 23 integration scenarios. The compact merger gallery capture is 927 pixels tall (within its revised 940-pixel budget); desktop/phone screenshots were inspected in `release/qa/`.
- Published source commit `9e9120c` to `origin/main`; uploaded engine `0.0.7`, activated viewer `0.0.20`, replaced the legacy public-holdings checkbox with the holdings-visibility selector, added hand-size choices, refreshed the two-tile label and updated the English CMS rules. The final metadata remains public with BGS version `1`; hosted engine, JS and CSS bytes match local artifacts. Deployment snapshots are ignored under `release/publish/latest-20261104-180152/`. Engine upload and hosted bytes are verified, but game-server activation cannot be established without server manifest or installation logs.

## Previous public-release checks (29 October 2026)

## Validation

- **Shares per turn** offers 3 (standard), 4 or 5 total purchases across all chains.
  Existing games and tutorial lessons retain 3. The allowance is separate from stock swaps,
  founding gifts and merger exchanges, and applies once to a two-tile turn or four-hands seat.
  Checks cover default/invalid setup values, legal moves and direct validation, bank/cash
  limits, private drafts with one clock increment, and replay in bank/team/four-hands modes.
  Purchase and swap prompts show the configured limit in all 17 viewer locales; browser
  checks cover each limit, mixed-chain purchases, disabled excess purchases and phone layouts.
  The BGS setup declaration uses English source labels; platform label translations are separate.

- [MikeIsom's PR #1](https://github.com/boardgamers/mergers-game/pull/1) adds two optional
  setup checkboxes, both default Off: two tiles per turn (hands of 8) and limited game log.
  The shortened labels requested in review are included. Two-tile rules cover founding/merger
  restrictions, bank tiles, dead-tile replacement, skipped placements, dropped players and replay.
  Follow-up fixes prevent BGS turn summaries from exposing hidden history, give four-hands
  spectators the active player's log window, and lock replay throughout limited-log play.
  Regression tests cover those privacy boundaries plus repeated two-tile revisions without
  growing saved history or awarding duplicate time. Browser checks exercise both variants,
  mobile layouts, all 17 locales, light/dark themes and replay after the full log is revealed.

- Optional stock swaps default to Off, with 3/5/7/Unlimited shares per turn shared across exchanges.
  Only active chains may swap 1:1 at current prices after all mergers, respecting bank stock,
  holdings and cash. Normal purchases (3 by default, optionally 4 or 5) remain separate. Engine checks cover allowance
  resets, refunds, equal prices, bank/cash limits, malformed moves, merger timing, old replays,
  public replay reconstruction, four hands, private undo and one clock increment per turn.
  The compact pre-buy controls and public swap log are translated into all 17 languages.

- Public-holdings games show projected net worth and an expandable cash/share/bonus breakdown.
  BGS scores use the same valuation, combining teammates or taking the richest four-hands seat.
  Future bank-mode bonuses are excluded. Checks cover ties/rounding, inactive shares, partial
  mergers without duplicate bonuses, final settlement, privacy and independence from hidden draws.
  Partial replay entries omit the forecast. All 17 languages are checked on desktop and phones.

- Safe chains have a contrasting double perimeter, with interior tile seams left unchanged.
  The chain table's safe label uses the same double border. Checks cover the 11-tile threshold,
  irregular shapes and holes, board edges, placement/undo, both themes and narrow screens.

- Merger disposal has sell-all and maximum-trade shortcuts alongside the quantity controls.
  Sale totals use the absorbed chain's price; trade gains/losses compare the shares surrendered
  with the survivor shares received at the post-merger price. Shortcuts wait for Confirm,
  respect bank stock and keep unpaired leftovers. Checks cover positive/zero/negative value
  changes, limited/empty stock, actual engine outcomes, 17 languages and narrow screens.

- Dead hand tiles use hatching and a prohibition symbol with a readable coordinate. A compact
  note explains replacement at turn end; temporary blocks use a separate pause symbol and reason.
  Dead board markers use the same hatching. Browser checks cover equal tile heights, both themes,
  all 17 languages and desktop/390/320-pixel widths.

- Merger disposal shows the surviving chain's price after this merger before players sell or trade.
  Verified the reported Festival (3) / Imperial (3) case: Imperial grows from $500 to $800 at
  7 tiles, while Festival sales remain $400 each. Preview checks include connected loose tiles,
  unchanged price bands, multi-chain mergers, bank mode and four-hands games. Browser checks cover
  the price preview in all 17 languages at 1280, 390 and 320 pixels.

- Undo keeps unfinished choices in a private server-validated draft. Repeated placement/founding
  revisions never persist undo entries or award time. One increment is earned per completed turn;
  other players' merger disposal decisions each earn their own increment. Drawing tiles, revealing
  merger bonuses, ending the game or handing off a decision commits the draft. Checks cover stale
  requests, hidden-information masking, replay, bank mode, four-hands, teams and dropped players.
  Desktop/phone checks exercise repeated undo, saved-state refreshes, final history and clock totals.

- `pnpm check`: formatting, lint, TypeScript/Svelte checks, 248 engine tests,
  67 viewer/tutorial tests, and the production build. Two pre-existing lint warnings
  remain (an unused test import and Svelte's `bind:this` assignment).
- Protocol diagnostics: all eight required engine methods; full core/chat/replay
  viewer coverage, preferences, avatars and theme handlers. Protocol `0.10.0` is the
  latest published npm version checked for this release.
- `pnpm test:browser` loads the compiled IIFE and CSS. It covers 68 combinations
  of locale and viewport (1280, 844, 390 and 320 pixels), Persian RTL, chain letters,
  chat permissions/sending, analysis chat suppression, every six-player
  and four-hands seat plus spectators, replay/live navigation and real tile moves.
- Tutorials now have 5 founding, 7 merger and 3 scoring steps. They run through normal controls on desktop and phone. Checks
  cover saved progress, reload, step retry, rejected unrelated actions, French and
  Persian resume, the final $15,800 scoring example, reference controls after
  completion, and returning to an earlier step. The price and bonus explanations
  have 68 additional locale/viewport checks, including the expanded price table
  at 320 pixels. Unit tests complete and restore every chapter in all 17 locales
  using the real engine.
- Screenshots and a machine-readable report are generated in `release/qa/`.
  The gallery uses three distinct views, each with light and dark variants. Height
  checks prevent oversized captures; desktop panels and the full-log toggle are checked.
- Wide-screen checks cover the full-window background, outer margins, board sizing,
  permanently visible chat, player colors, and preservation of chat drafts when appearance changes.
- Log names use the same player colors as the table and chat. Chain names use their chain colors;
  cash retains its currency symbol with emphasized, tabular digits. Checks cover both themes,
  contrast, translated word order and player names that match chain names.
- Hand markers remain visible between turns, but only legal moves are clickable. Browser checks
  cover immediate placement from a single board click on desktop and phone, spectator privacy,
  and hiding markers in replay. Selecting from the hand still offers a placement preview.

## Fixes made for beta

- Snapshot Svelte move data before handing it to the host. Nested share selections
  and merger-order arrays must be structured-cloneable for iframe messaging and
  tutorial persistence.
- Contain wide player/chain tables on narrow screens, without widening the page.
- Keep both stock-purchase buttons visible on narrow phones, including languages
  with longer table headings.
- Remove the redundant color-blind toggle and player symbols. Names and chain letters identify
  everything without relying on color; BGS supporter colors remain supported.
- Translate shared chat permissions, unread counts and dates in all 17 locales.
- Add three interactive tutorials: founding, mergers and scoring. Lesson text and
  controls are translated in all 17 locales; progress is stored locally.
- Add a built-bundle development mode and repeatable browser checks.
- Spread players, recent history and chat across the desktop below the play area;
  show eight recent log entries with the full history available on demand. Gallery
  captures frame the game instead of including an entire scrolling phone page.
- Split the game description into two paragraphs.
- Remove outer iframe margins and paint the full document with the game theme. Let the board
  fill its desktop column, keep chat open, and use consistent player colors in the table and chat.
- Keep chain letters visible for everyone in both themes.
- Explain tile adjacency, chain price tiers (no special abilities), price bands,
  majority/minority bonuses and ties, safe chains, and final payouts alongside
  the tutorial actions in all 17 languages. Explicitly distinguish absorbed-chain merger bonuses
  from final bonuses for every active chain, including safe chains and the 41+ price bands.
  Include an expandable price table
  within the buying lesson. Keep references usable after chapter completion;
  only game moves are disabled.

- Add audible tile, founding, merger, share transaction and endgame cues, with layered
  Web Audio tones. Honor BGS’s global sound preference, and stay silent during initial
  load, replay, analysis, duplicate state updates and multi-move catch-up.
- Expand founding with a second turn showing Tower’s price rise from $200 to $300.
  Add a second merger with an equal-size choice and a sole shareholder’s $4,500 payout.
  Both expanded chapters use tutorial version 2; scoring retains version 1.
- Finished-game analysis uses BGS’s default replay/move/view adapters. A local audit
  checked 12 historical move boundaries across 2/4/6 players and four hands, playing
  up to 20 hypothetical moves at each without changing the source.

## Remaining work after public release

- Translate the English CMS rules, description, credits and BGS setup/preference
  labels, including the tutorial launcher cards. The in-game UI, journal and
  tutorial content are translated; the engine's plain `simple` last-move summaries
  used by the BGS game list remain English. Do not use automated translation APIs.
- Test finished-game analysis end to end on BGS, including non-move log positions
  (the current replay rejects those) and dropped-player automation. Historical
  analysis at valid move boundaries works through BGS’s default adapters without
  custom `createAnalysis` / `analysisMove` hooks.
- Implement hidden-information scenarios before enabling ongoing-game analysis.
  Opponent hands and future draws must be simulated, never copied from the live game.
- Continued human playtesting, including two-player bank mode, four
  hands, team play, long games and translation quality. Automated coverage is not
  a claim of a complete human rules review.

## Metadata

- Base title: Acquire; 2–6 players; publication year 1964.
- Credits name Sid Sackson, 3M, current publisher Renegade Game Studios and the
  digital implementation's author. Publisher/purchase:
  <https://renegadegamestudios.com/acquire/>; BGG:
  <https://boardgamegeek.com/boardgame/5/acquire>.
- Upload the original transparent `pictogram.svg`, English rules as the CMS page
  `acquire:rules`, and `gameinfo.json` for the initial version/configuration.
- Tags: `economic`, `tile-placement` and `stock-holding`.
- Initial beta accounts: not2cool, Spock and AlphaZero. GitHub collaborator:
  MikeIsom, write permission (requires accepting GitHub's invitation).
