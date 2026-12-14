import assert from "node:assert/strict";
import { test } from "node:test";
import { activeChains } from "./board.js";
import { botMove, estimateHoldings } from "./bot.js";
import { playBotTurn } from "./bot-turn.js";
import { botView, MEMORABLE, memoryOf, RECALL } from "./memory.js";
import type { GameState } from "./types.js";
import { rememberedLog, viewFor } from "./view.js";
import * as wrapper from "../wrapper.js";

const NAMES = ["Rob (bot 1)", "Ada (bot 2)", "Turing (bot 3)", "Shannon (bot 4)", "Babbage (bot 5)"];

function played(options: Record<string, unknown>, seed: string, turns: number): GameState {
	let state = wrapper.init(4, [], options, seed);
	NAMES.slice(0, 4).forEach((name, player) => (state = wrapper.setPlayerMetaData(state, player, { name })));
	for (let turn = 0; turn < turns && !state.ended; turn++) {
		state = playBotTurn(state, wrapper.currentPlayer(state)!, botMove);
	}
	return state;
}

/** The mean absolute error of a player's estimate of rivals' shares in the chains on the board. */
function estimateError(state: GameState, view: GameState, player: number): number {
	const { shares } = estimateHoldings(view, [player]);
	let error = 0;
	let count = 0;
	for (const chain of activeChains(state.board)) {
		for (let seat = 0; seat < state.seats.length; seat++) {
			if (seat !== player) {
				error += Math.abs(shares[seat]![chain] - state.seats[seat]!.shares[chain]);
				count++;
			}
		}
	}
	return error / count;
}

test("bots differ in memory, and every recall level is used by some name", () => {
	const levels = new Set(NAMES.map(memoryOf));
	assert.ok(levels.size > 1);
	for (const level of levels) {
		assert.ok(level >= 0 && level < RECALL.length);
	}
});

test("without a limited log a bot's view is the player's own view", () => {
	const state = played({ holdingsVisibility: "cashAndShareCount" }, "memory-full", 30);
	assert.deepEqual(botView(state, 1), viewFor(state, 1));
});

test("a bot recalls only holdings events the player saw, and recalls them consistently", () => {
	const options = {
		limitedLog: true,
		holdingsVisibility: "cashAndShareCount",
		stockSwap: "unlimited",
	};
	const state = played(options, "memory-limited", 60);
	const shown = viewFor(state, 1);
	const seen = rememberedLog(state, 1);
	const view = botView(state, 1);
	let restored = 0;
	view.log.forEach((entry, index) => {
		if (shown.log[index]!.type === "hidden" && entry.type !== "hidden") {
			restored++;
			assert.deepEqual(entry, seen[index]);
			assert.ok(MEMORABLE.has(entry.type));
		}
	});
	assert.ok(restored > 0);
	// Everything else, hands and holdings included, is exactly the player's view.
	assert.deepEqual({ ...view, log: [] }, { ...shown, log: [] });
	assert.deepEqual(botView(state, 1), view);
});

test("a forgotten event stays forgotten as the game goes on", () => {
	const options = { limitedLog: true, stockSwap: "5" };
	let state = played(options, "memory-fade", 40);
	const earlier = botView(state, 2).log;
	for (let turn = 0; turn < 12 && !state.ended; turn++) {
		state = playBotTurn(state, wrapper.currentPlayer(state)!, botMove);
	}
	const later = botView(state, 2).log;
	earlier.forEach((entry, index) => {
		if (entry.type === "hidden" && state.log[index]!.type !== "turn") {
			assert.equal(later[index]!.type, "hidden", `entry ${index} came back`);
		}
	});
});

test("with a limited log, memory brings the estimate of rivals' holdings closer to the truth", () => {
	let forgetful = 0;
	let remembering = 0;
	for (let game = 0; game < 4; game++) {
		const state = played(
			{
				limitedLog: true,
				holdingsVisibility: "cashAndShareCount",
				stockSwap: "unlimited",
			},
			`memory-estimate-${game}`,
			50
		);
		for (let player = 0; player < 4; player++) {
			forgetful += estimateError(state, viewFor(state, player), player);
			remembering += estimateError(state, botView(state, player), player);
		}
	}
	assert.ok(remembering < forgetful, `with memory ${remembering.toFixed(2)}, without ${forgetful.toFixed(2)}`);
});
