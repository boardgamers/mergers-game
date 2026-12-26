import assert from "node:assert/strict";
import { test } from "node:test";
import * as wrapper from "../wrapper.js";
import { legalMoves } from "./legal.js";
import { logWindowStart } from "./limited-log.js";
import { applyMove, dropPlayerSeats } from "./moves.js";
import { projectedNetWorth } from "./net-worth.js";
import { playerRankings, playerScores } from "./scoring.js";
import { simpleLineAt } from "./simple.js";
import { HIDDEN, visibilityNow } from "./view.js";
import { chainAt, checkInvariants, scenario, t } from "./test/helpers.js";
import type { GameState } from "./types.js";

function playTurn(state: GameState): void {
	const turn = state.turn;
	do {
		wrapper.move(
			state,
			legalMoves(state).find((move) => move.type !== "announce")!,
			wrapper.currentPlayer(state)!
		);
	} while (!state.ended && state.turn === turn);
}

function assertCancelled(state: GameState, before: GameState, player: number): void {
	assert.equal(wrapper.cancelled(state), true);
	assert.equal(wrapper.ended(state), true);
	assert.equal(state.cancelled, true);
	assert.equal(state.phase, "ended");
	assert.equal(wrapper.currentPlayer(state), undefined);
	assert.deepEqual(wrapper.scores(state), Array(state.players).fill(0), "no forfeit score");
	assert.deepEqual(wrapper.rankings(state), Array(state.players).fill(1), "no forfeit winner");
	assert.deepEqual(playerScores(state), wrapper.scores(state));
	assert.deepEqual(playerRankings(state), wrapper.rankings(state));
	assert.deepEqual(
		state.seats.map((seat) => seat.cash),
		before.seats.map((seat) => seat.cash)
	);
	assert.deepEqual(
		state.seats.map((seat) => seat.shares),
		before.seats.map((seat) => seat.shares)
	);
	assert.deepEqual(state.board, before.board);
	assert.equal(
		state.log.filter((entry) => entry.type === "move").length,
		before.log.filter((entry) => entry.type === "move").length
	);
	assert.equal(
		state.log.some((entry) => entry.type === "gameEnd" || entry.type === "result" || entry.type === "finalSale"),
		false
	);
	assert.deepEqual(
		state.log.slice(before.log.length),
		state.seatOwner.flatMap((owner, seat) => (owner === player ? [{ type: "dropped", seat, cancelled: true }] : []))
	);
	assert.deepEqual(wrapper.achievements(state), []);
	assert.equal(wrapper.canLaunchAnalysisMode(state), false);
	assert.throws(() => wrapper.createAnalysis(state, { to: state.log.length, sourceEnded: true }), /cancelled game/);
	checkInvariants(state);
}

test("wrapper: setup and every decision in round 1 cancel on any drop without scoring or auto-play", () => {
	for (let players = 2; players <= 6; players++) {
		for (const options of [{}, { twoPlayerMode: "fourHands" }, { twoTiles: true }, { publicHoldings: true }]) {
			if (players !== 2 && options.twoPlayerMode === "fourHands") {
				continue;
			}
			for (let completedTurns = 0; completedTurns < stateSeats(players, options); completedTurns++) {
				const state = wrapper.init(players, [], options, `early-${players}-${JSON.stringify(options)}`);
				for (let turn = 0; turn < completedTurns; turn++) {
					playTurn(state);
				}
				assert.equal(wrapper.round(state), 1);
				const before = structuredClone(state);
				const player = completedTurns % 2 === 0 ? wrapper.currentPlayer(state)! : (completedTurns + 1) % players;
				wrapper.dropPlayer(state, player);
				assertCancelled(state, before, player);
				const once = structuredClone(state);
				wrapper.dropPlayer(state, player);
				wrapper.dropPlayer(state, (player + 1) % players);
				assert.deepEqual(state, once, "repeated drops are idempotent after cancellation");
				assert.throws(() => wrapper.move(state, { type: "buy", shares: {} }, player), /game has ended|not your turn/);
				const replayed = wrapper.replay(structuredClone(state));
				assert.deepEqual(replayed, state, "full replay preserves cancellation");
				assert.equal(wrapper.cancelled(replayed), true);
				assert.deepEqual(wrapper.achievements(replayed), []);
				assert.deepEqual(wrapper.replay(state, { to: before.log.length }), before, "pre-drop replay stays live");
				assert.deepEqual(JSON.parse(JSON.stringify(state)), state, "cancellation survives BGS serialization");
			}
		}
	}
});

function stateSeats(players: number, options: Record<string, unknown>): number {
	return players === 2 && options.twoPlayerMode === "fourHands" ? 4 : players;
}

test("wrapper: cancellation during an unfinished merger abandons it without settlement", () => {
	const state = scenario({
		seats: 2,
		board: { ...chainAt("tower", ["1A", "2A", "3A"]), ...chainAt("luxor", ["5A", "6A"]) },
		hands: [["4A"], ["12I"]],
		shares: [{}, { luxor: 2 }],
		poolTop: ["9C"],
	});
	applyMove(state, { type: "place", tile: "4A" }, 0);
	assert.equal(state.phase, "dispose");
	assert.deepEqual(state.bankTiles, [t("9C")]);
	const before = structuredClone(state);
	wrapper.dropPlayer(state, 1);
	assertCancelled(state, before, 1);
	assert.equal(state.merger, null);
	assert.deepEqual(state.bankTiles, before.bankTiles, "cancellation does not remove public bank tiles");
	assert.deepEqual(state.removed, before.removed);
	assert.deepEqual(state.seats[1]!.shares, before.seats[1]!.shares, "no final stock sale");
});

test("wrapper: setup has no cancelled field until a drop, and round 2 drops keep existing behavior", () => {
	const fresh = wrapper.init(3, [], {}, "late-drop");
	assert.equal("cancelled" in fresh, false);
	assert.equal(wrapper.cancelled(fresh), false);
	assert.equal(wrapper.round(fresh), 1);
	for (let turn = 0; turn < 3; turn++) {
		playTurn(fresh);
	}
	assert.equal(wrapper.round(fresh), 2);
	wrapper.dropPlayer(fresh, 2);
	assert.equal(wrapper.cancelled(fresh), false);
	assert.equal(wrapper.ended(fresh), false, "two players remain");
	assert.equal(fresh.seats[2]!.dropped, true);
	assert.deepEqual(wrapper.replay(structuredClone(fresh)), fresh);
});

test("wrapper: a late drop leaving one player is still scored as a forfeit, not cancellation", () => {
	const state = wrapper.init(2, [], {}, "late-forfeit");
	for (let turn = 0; turn < 2; turn++) {
		playTurn(state);
	}
	assert.equal(wrapper.round(state), 2);
	wrapper.dropPlayer(state, 1);
	assert.equal(wrapper.cancelled(state), false);
	assert.equal(wrapper.ended(state), true);
	assert.deepEqual(
		state.log.filter((entry) => entry.type === "gameEnd"),
		[{ type: "gameEnd", reason: "dropped" }]
	);
	assert.equal(state.log.at(-1)?.type, "result");
	assert.deepEqual(wrapper.rankings(state), [1, 2]);
	assert.ok(wrapper.achievements(state).length > 0);
	assert.equal(wrapper.canLaunchAnalysisMode(state), true);
	assert.deepEqual(wrapper.replay(structuredClone(state)), state);
	assert.deepEqual(wrapper.createAnalysis(state, { to: state.log.length, sourceEnded: true }), state);
});

test("wrapper: mixed legacy auto-play and new cancellation replay per marked drop", () => {
	const state = wrapper.init(4, [], {}, "mixed-legacy-cancel");
	dropPlayerSeats(state, 3, false);
	const afterLegacyDrop = wrapper.logLength(state);
	assert.equal(state.ended, false);
	assert.ok(state.log.some((entry) => entry.type === "move" && entry.auto === true));
	playTurn(state);
	const beforeCancellation = wrapper.logLength(state);
	wrapper.dropPlayer(state, 2);
	assert.equal(wrapper.cancelled(state), true);
	assert.deepEqual(wrapper.replay(structuredClone(state)), state);
	assert.deepEqual(wrapper.replay(state, { to: afterLegacyDrop }).log, state.log.slice(0, afterLegacyDrop));
	const beforeDrop = wrapper.replay(state, { to: beforeCancellation });
	assert.equal(beforeDrop.ended, false);
	assert.equal(beforeDrop.cancelled, undefined);
	assert.equal(beforeDrop.seats[3]!.dropped, true);
	assert.equal(beforeDrop.seats[2]!.dropped, false);
	assert.deepEqual(beforeDrop.log, state.log.slice(0, beforeCancellation));
});

test("wrapper: previous unmarked cancellation saves replay only at their terminal drop group", () => {
	for (const options of [{}, { twoPlayerMode: "fourHands" }]) {
		const state = wrapper.init(2, [], options, `previous-cancel-${JSON.stringify(options)}`);
		dropPlayerSeats(state, 0, true, false);
		assert.equal(state.cancelled, true);
		assert.deepEqual(wrapper.replay(structuredClone(state)), state);
		const before = state.log.findIndex((entry) => entry.type === "dropped");
		const live = wrapper.replay(state, { to: before });
		assert.equal(live.ended, false);
		assert.equal(live.cancelled, undefined);
		assert.ok(live.seats.every((seat) => !seat.dropped));
		if (options.twoPlayerMode === "fourHands") {
			assert.throws(() => wrapper.replay(state, { to: before + 1 }), /not between two moves/);
		}
	}

	const mixed = wrapper.init(4, [], {}, "previous-mixed-cancel");
	dropPlayerSeats(mixed, 3, false);
	dropPlayerSeats(mixed, 2, true, false);
	assert.deepEqual(wrapper.replay(structuredClone(mixed)), mixed);
	const terminal = mixed.log.map((entry) => entry.type).lastIndexOf("dropped");
	const live = wrapper.replay(mixed, { to: terminal });
	assert.equal(live.ended, false);
	assert.equal(live.cancelled, undefined);
	assert.equal(live.seats[3]!.dropped, true);
	assert.equal(live.seats[2]!.dropped, false);
});

test("wrapper: historical round-1 drops without a cancellation marker replay with legacy behavior", () => {
	const state = wrapper.init(2, [], {}, "historical-early-drop");
	dropPlayerSeats(state, 1, false);
	assert.equal(wrapper.cancelled(state), false);
	assert.equal(state.ended, true);
	assert.equal(state.log.at(-1)?.type, "result");
	assert.deepEqual(wrapper.replay(structuredClone(state)), state);
});

test("wrapper: a tentative drop is rejected rather than persisting an unsaveable private preview", () => {
	const saved = scenario({ board: { "1A": "loose" }, hands: [["2A", "12I"], ["10G"], ["8E"]] });
	const preview = wrapper.move(
		saved,
		{
			type: "turn",
			from: saved.log.length,
			moves: [
				{ type: "place", tile: "2A" },
				{ type: "found", chain: "tower" },
			],
		},
		0
	);
	assert.ok(preview.tentative);
	const before = structuredClone(preview);
	assert.throws(() => wrapper.dropPlayer(preview, 2), /last saved state/);
	assert.deepEqual(preview, before);
	assert.equal(wrapper.toSave(preview), undefined);
	const cancelled = wrapper.dropPlayer(structuredClone(saved), 2);
	assert.equal(wrapper.cancelled(cancelled), true);
	assert.equal(cancelled.tentative, undefined);
	assert.equal(wrapper.toSave(cancelled), cancelled);
	assert.equal(
		cancelled.log.some((entry) => entry.type === "founded"),
		false,
		"no draft move leaks"
	);
});

test("wrapper: cancellation preserves every configured holdings visibility and projection", () => {
	for (const raw of [
		{},
		{ holdingsVisibility: "cash" },
		{ holdingsVisibility: "cashAndShareCount" },
		{ holdingsVisibility: "public" },
		{ publicHoldings: true },
	]) {
		const state = wrapper.init(3, [], raw, `cancel-visibility-${JSON.stringify(raw)}`);
		state.seats[1]!.cash = 4100;
		state.seats[1]!.shares.tower = 3;
		state.bank.tower -= 3;
		const before = wrapper.stripSecret(state, 0);
		wrapper.dropPlayer(state, 2);
		const spectator = wrapper.stripSecret(state, undefined);
		const opponent = wrapper.stripSecret(state, 0);
		for (const view of [spectator, opponent]) {
			assert.deepEqual(view.seats[1], before.seats[1], JSON.stringify(raw));
			assert.deepEqual(view.bank, before.bank, JSON.stringify(raw));
			assert.equal(view.seats[1]!.cash === HIDDEN, visibilityNow(state) === "private");
			assert.equal(view.seats[1]!.shares.tower === HIDDEN, visibilityNow(state) !== "public");
			assert.equal(projectedNetWorth(view), undefined, JSON.stringify(raw));
			assert.deepEqual(wrapper.scores(view), [0, 0, 0]);
		}
		assert.equal(
			spectator.seats[2]!.cash === HIDDEN,
			visibilityNow(state) === "private",
			"the dropped seat keeps the configured visibility"
		);
	}
});

test("wrapper: early cancellation preserves limited-log policy and Lloyd's secrets", () => {
	const limited = wrapper.init(4, [], { limitedLog: true }, "cancel-limited-window");
	const limitedWindow = logWindowStart(limited);
	wrapper.dropPlayer(limited, 3);
	assert.equal(logWindowStart(limited), limitedWindow);
	assert.equal(wrapper.cancelled(limited), true);
	assert.deepEqual(wrapper.stripSecret(limited, 0).log, limited.log);

	for (const limitedLog of [false, true]) {
		const state = scenario({
			board: chainAt("tower", ["1A", "2A"]),
			hands: [["3A"], ["12I"], ["11G"]],
			options: { edition: "lloyds", limitedLog },
		});
		applyMove(state, { type: "place", tile: "3A" }, 0);
		assert.equal(state.phase, "buy");
		applyMove(state, { type: "buy", shares: { tower: 1 } }, 0);
		assert.ok(state.log.some((entry) => entry.type === "bought" && entry.seat === 0));
		const before = wrapper.stripSecret(state, 0);
		const beforeSlice = wrapper.logSlice(state);
		const window = logWindowStart(state);
		wrapper.dropPlayer(state, 2);
		const view = wrapper.stripSecret(state, 0);
		assert.deepEqual(view.bank, before.bank);
		assert.ok(Object.values(view.bank).every((count) => count <= 3));
		assert.deepEqual(view.seats[1], before.seats[1]);
		assert.deepEqual(view.log.slice(0, before.log.length), before.log);
		assert.equal(logWindowStart(state), window);
		const slice = wrapper.logSlice(state);
		assert.deepEqual(
			slice.log.slice(0, beforeSlice.log.length).map(({ simple: _, ...entry }) => entry),
			beforeSlice.log.map(({ simple: _, ...entry }) => entry)
		);
		const bought = state.log.findIndex((entry) => entry.type === "bought");
		assert.match(simpleLineAt(state, bought), /bought stock/);
		assert.doesNotMatch(simpleLineAt(state, bought), /\$\d/);
		const own = view.log[bought]!;
		assert.ok(own.type === "bought" && own.hidden !== true, "players see their own purchase");
		const spectator = wrapper.stripSecret(state, undefined).log[bought]!;
		assert.ok(spectator.type === "bought" && spectator.hidden === true && spectator.cost === HIDDEN);
	}
});

test("wrapper: normal finished games retain replay-based analysis", () => {
	const state = wrapper.init(3, [], {}, "finished-analysis");
	for (let step = 0; !state.ended && step < 1000; step++) {
		wrapper.move(state, legalMoves(state)[0]!, wrapper.currentPlayer(state)!);
	}
	assert.equal(state.ended, true);
	assert.equal(wrapper.cancelled(state), false);
	assert.equal(wrapper.canLaunchAnalysisMode(state), true);
	assert.deepEqual(wrapper.replay(structuredClone(state)), state);
	assert.deepEqual(wrapper.createAnalysis(state, { to: state.log.length, sourceEnded: true }), state);
});
