# Acquire — agent instructions

## Repository and live status

- This is **Acquire**, in `boardgamers/mergers-game`; the BGS game id is `acquire`, version **1**.
- **The BGS game is public**, verified 29 October 2026. Bot seats are enabled (`meta.bots`, set by the
  installer because the engine exports `moveAI`) since engine 0.0.12 on 21 November 2026. Preserve the live visibility and
  unrelated metadata on updates. Fetch fresh metadata before publishing; this file is not a
  substitute for checking the live configuration.
- Multiplayer handoff undo is enabled (`meta.multiplayerUndo`, installer-probed from
  `canUndoMove` plus replay), verified on all serving game-server pods on 14 December 2026.
- `docs/admin/gameinfo.json` is a bootstrap template. Its `public: false` and blank artifact
  URLs are intentional for initial registration. Never PUT that whole file over the live game.
- `packages/engine/` contains deterministic rules and the BGS adapter (`wrapper.ts`).
  `packages/viewer/` contains the Svelte UI, local harness, translations and tutorials.
- `rules.md` is the engine rules reference. `docs/admin/rules.md` is the reader-facing CMS copy.
  [docs/registering.md](docs/registering.md) is the detailed publishing procedure;
  [docs/admin/release-check.md](docs/admin/release-check.md) records validation and remaining gaps.

## Development and checks

Use Node 24 and pnpm 11. Inspect the working tree before editing and preserve unrelated work.

- `pnpm install` installs dependencies when needed.
- `pnpm check` checks formatting, lint, TypeScript/Svelte, tests, and builds both packages.
  It does **not** fix formatting; use `pnpm fmt` or format only the edited files first.
- For UI or interaction changes, also run `pnpm test:browser`. It builds and exercises the
  shipped IIFE/CSS, including mobile, both themes, translations and tutorials. Inspect the
  relevant screenshots in ignored `release/qa/` rather than relying only on assertions.
- Do not rebuild or pack while browser checks are running: engine rebuilds can trigger Vite
  reloads during the checks. Pack the engine afterward.
- Documentation-only changes need formatting, link/command checks and `git diff --check`;
  they do not require a game rebuild, package-version bump or BGS artifact deployment.
- Local play: `pnpm build && pnpm dev`. Use `?bundle=1` to inspect the built viewer.
  Useful parameters include `players=4`, `publicHoldings=1`, `stockSwap=3`, `locale=fr`,
  `theme=dark`, `tutorial=founding|mergers|scoring`, and `bots=others` (or `bots=1,2`) for bot
  seats; `bot=simple` swaps the search bot for the faster heuristic.

## Behavior to preserve

- Saved games and replay logs must remain compatible. New options default to existing
  behavior; changes to normalized init options can break exact historical replay comparisons.
- Keep opponents' private cash, shares, hands and future draws out of public views, scores
  and inferred UI behavior. Public net worth is an estimate; two-player bank bonuses are
  unknown until payout and are excluded from forecasts.
- Undo uses private turn drafts: `type: "turn"`, `from`, `moves`. Reversible previews return
  `toSave: undefined`; only the acting player receives the stripped preview. Revisions must
  not append saved history or award time. Commit boundaries include another player's
  decision, hidden information being revealed, draws and game end. Keep atomic moves working
  for older viewers, tutorials and analysis. The viewer predicts each boundary by running the
  engine's `draftCanContinue` on a throwaway copy of the player's own view (`moveOutcome`), so
  the turn-ending step shows a turn summary first and merger decisions warn when undo stops.
- Saved-history host undo is separate from private drafts. `canUndoMove` allows only seeded,
  exactly replayable, non-drawing handoffs with no dropped seats, other-player/automatic moves,
  bonus or bank-tile reveals, or game end. Four-hands uses BGS player ownership. The host button
  uses `ctx.undo()`, never a turn move; keep its pending lock across deadline refreshes and
  same-length/longer-log updates. Only an actual rollback, host revocation, error or timeout
  releases the lock.
- Preserve two-player bank mode, four hands, team play and dropped-player behavior when changing rules.
- BGS bot seats use the wrapper's `moveAI`, which plays one turn with the Monte Carlo search bot
  (`src/mcts.ts`, a fixed sample count so moves repeat) over the heuristic in `src/bot.ts`. Both
  decide only from their own player's view; `bot.spec.ts` and `mcts.spec.ts` check this by
  disguising hidden information. With `limitedLog`, `botView` (`src/memory.ts`) puts back the
  older public holdings events each bot still remembers, with recall varying by bot name.
  BGS stops an engine call after 10 s and flags calls over 2 s, and every engine call waits
  behind bot turns in one queue on the server. Time `moveAI` at six players on the large board
  with five shares a turn and unlimited swaps, the slowest setup.
  Measure heuristic changes with `node dist-test/src/bot.bench.js <games> random|simple|bot`.
- Rule editions (`edition`: Lloyd's, 2016, 1962) and board sizes (`boardSize`) live in
  `src/rules.ts`, `src/prices.ts` and `src/tiles.ts` (rules.md §17). Board geometry comes from the
  board's length (`gridOf`), and prices, bonuses and share totals take the game's options; never
  reintroduce fixed 12×9 or 25-share constants. Classic games must keep their normalized options.
- Stock sale is an optional house rule (`stockSale`, default off): sell shares back at current
  prices before buying (rules.md §9.2).
- Put new UI/log/tutorial text in all 17 catalogs under `packages/viewer/src/lib/locales/`.
  Keep chain names and tile coordinates unchanged. CMS text and setup labels have separate
  translations; do not claim they are translated merely because viewer catalogs are complete.
- Honor BGS theme, sound, chat, replay and supporter player colors. Chain letters already
  identify chains independently of color. Ongoing hidden-information analysis is not enabled.
- Stock swaps are an optional house rule: Off / 3 / 5 / 7 / Unlimited. The per-turn limit is
  shared across exchanges, separate from the purchase allowance (3 by default; `sharesPerTurn`
  may raise it to 4 or 5); prices apply
  after all merger resolution. Keep the default Off.
- Two tiles per turn and limited game log are optional, default Off. Two-tile turns retain
  private undo and one turn increment. Limited logs must filter both entries and BGS summaries;
  every viewer sees the same window (current turn plus the previous round, one turn per seat).
  Replay unlocks at game end.

## Setup options and player preferences

For a new setup option, update `docs/admin/gameinfo.json`, the engine's `GameOptions` and
`normalizeOptions` in `packages/engine/src/options.ts`, the affected rules/UI, and the local
URL parser in `packages/viewer/src/dev.ts`. Test missing/default/invalid values and replay
compatibility. A metadata declaration only adds a control; the engine must implement its effect.
UI-only preferences use the viewer's `onPreferences`; in-game automation needs engine-backed
player settings. Follow [the configuration checklist](docs/registering.md#adding-a-setup-option)
for examples, translations, tests and publishing the declaration after its implementation.

## Publishing

A Git push does not publish to BGS. Follow the user's delivery scope, including any request
for local review before publication. For an authorized release:

1. Bump the package version for each changed artifact, update the release notes, and run the
   applicable checks above. Commit/push the intended changes. No npm registry publication is needed.
2. Read and save the current `GET https://admin.boardgamers.space/api/admin/gameinfo/acquire/1`.
   Authenticate with an **admin token issued by BGS**, granted access to Acquire. The local
   token file is normally `~/.bgs`; never print, commit or embed the token in docs.
   Keep deployment records and tarballs in an ignored directory such as `release/publish/`.
3. For an engine change, run `pnpm --filter acquire-engine pack --pack-destination <release-dir>`.
   POST the raw tarball to `/api/admin/gameinfo/acquire/1/engine` with bearer authentication
   and `Content-Type: application/octet-stream`. Keep `engine.entryPoint` as `dist/wrapper.js`.
   Upload the engine before the viewer when they change together. Upload new achievement
   icons before the engine whose manifest names them (see docs/registering.md).
4. For a viewer change, use `scripts/publish-viewer.mjs` from a current checkout of the platform
   repository, <https://git.coyo.dev/boardgamers/boardgamers> (the old GitHub `boardgamers-mono`
   mirror is frozen without it), with `--game acquire --version 1`, the
   built viewer directory, entry `acquire-viewer.iife.js`, style `acquire-viewer.css`, token
   file and a fresh record file. `--apply --activate` uploads and activates. It verifies hosted
   bytes, checks for concurrent viewer changes, and preserves other viewer settings. Exact
   commands are in [docs/registering.md](docs/registering.md).
5. Update options, preferences, tutorials or CMS content only when the change requires it.
   Merge targeted changes into freshly fetched values; preserve other fields. The rules page
   is `/api/admin/page/acquire:rules/en`. Sound and stock-swap declarations already exist.
6. Verify hosted artifacts and the final metadata. Engine installation is asynchronous,
   normally around a minute; a successful upload alone does not prove server activation.
   For achievement releases, verify the active installer artifact and manifest, then the
   public album; see the activation procedure in `docs/registering.md`. Check live behavior
   when practical without making moves in someone else's ongoing game.
   Keep BGS version integer **1** for compatible updates so ongoing games receive fixes.
   Treat changing that integer as a deliberate migration, not a routine package-version bump.

Report the commit, checks and actual deployment result accurately. Keep `AGENTS.md`, the
publishing guide and relevant admin docs updated when the workflow or live status changes;
avoid copying version numbers and option lists into multiple instructions.
