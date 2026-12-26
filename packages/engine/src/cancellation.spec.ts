import assert from "node:assert/strict";
import { test } from "node:test";
import * as wrapper from "../wrapper.js";
import { legalMoves } from "./legal.js";
import { applyMove, dropPlayerSeats } from "./moves.js";
import { playerRankings, playerScores } from "./scoring.js";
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
		state.seatOwner.flatMap((owner, seat) => (owner === player ? [{ type: "dropped", seat }] : []))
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

test("wrapper: historical round-1 drops without a cancellation marker replay with legacy behavior", () => {
	const state = wrapper.init(2, [], {}, "historical-early-drop");
	dropPlayerSeats(state, 1, false);
	assert.equal(wrapper.cancelled(state), false);
	assert.equal(state.ended, true);
	assert.equal(state.log.at(-1)?.type, "result");
	assert.deepEqual(wrapper.replay(structuredClone(state)), state);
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
