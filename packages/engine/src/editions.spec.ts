import assert from "node:assert/strict";
import { test } from "node:test";
import * as wrapper from "../wrapper.js";
import { activeChains, isSafe } from "./board.js";
import { computeBonuses } from "./bonuses.js";
import { botMove } from "./bot.js";
import { playBotTurn } from "./bot-turn.js";
import { CHAIN_IDS } from "./config.js";
import { legalMoves } from "./legal.js";
import { maxTrade } from "./merger.js";
import { applyMove, currentSeat } from "./moves.js";
import { normalizeOptions, sharePurchaseLimit } from "./options.js";
import { positionAt } from "./position.js";
import { bonusAmounts, sharePrice } from "./prices.js";
import { replayGame } from "./replay.js";
import { DEALT_1962, SHARES_1962, sharesPerChain } from "./rules.js";
import { canAnnounce } from "./scoring.js";
import { initGame } from "./setup.js";
import { simpleLine } from "./simple.js";
import { chainAt, checkInvariants, row, scenario } from "./test/helpers.js";
import { GRIDS, gridOf, parseTile, tileLabel } from "./tiles.js";
import type { GameState } from "./types.js";
import { HIDDEN, viewFor } from "./view.js";

/** Whole games by the heuristic bot (the search bot behind moveAI would take minutes here). */
function playByBots(players: number, options: Record<string, unknown>, seed: string): GameState {
	let state = wrapper.init(players, [], options, seed);
	for (let calls = 0; calls < 3000 && !state.ended; calls++) {
		state = playBotTurn(state, wrapper.currentPlayer(state)!, botMove);
	}
	return state;
}

test("editions and board sizes default to classic and keep the historical option shape", () => {
	const classic = normalizeOptions(4, {});
	assert.equal("edition" in classic.options, false);
	assert.equal("boardSize" in classic.options, false);
	assert.equal(classic.options.endSize, 41);
	assert.deepEqual(normalizeOptions(4, { edition: "classic", boardSize: "classic" }), classic);
	for (const bad of ["1999", 7, true]) {
		const { options, ignored } = normalizeOptions(4, { edition: bad, boardSize: bad });
		assert.equal(options.edition, undefined);
		assert.equal(options.boardSize, undefined);
		assert.equal(ignored.length, 2);
	}
	assert.equal(normalizeOptions(4, { boardSize: "small" }).options.endSize, 31);
	assert.equal(normalizeOptions(4, { boardSize: "large" }).options.endSize, 51);
	assert.equal(normalizeOptions(4, { boardSize: "large", endSize: "31" }).ignored[0]?.option, "endSize");
	const square = normalizeOptions(4, { edition: "2016", boardSize: "large", endSize: "41" });
	assert.equal(square.options.boardSize, undefined);
	assert.equal(square.options.endSize, 38);
	assert.deepEqual(
		square.ignored.map((entry) => entry.option),
		["boardSize"]
	);
	const old = initGame(3, {}, "before-editions");
	assert.deepEqual(wrapper.replay(old), old);
});

test("edition overrides: 1962 ends by itself and sells one share; Lloyd's keeps holdings secret", () => {
	const early = normalizeOptions(4, { edition: "1962", sharesPerTurn: "5" });
	assert.equal(early.options.autoEnd, true);
	assert.equal(sharePurchaseLimit(early.options), 1);
	assert.equal(early.ignored[0]?.option, "sharesPerTurn");
	const lloyds = normalizeOptions(4, {
		edition: "lloyds",
		holdingsVisibility: "public",
		autoEnd: true,
		stockSwap: "3",
		stockSale: true,
	});
	assert.equal(lloyds.options.publicHoldings, false);
	assert.equal(lloyds.options.autoEnd, false);
	assert.equal(lloyds.options.disposalOrder, "shares");
	assert.equal(lloyds.options.stockSwap, undefined);
	assert.equal(lloyds.options.stockSale, undefined);
	assert.deepEqual(lloyds.ignored.map((entry) => entry.option).sort(), [
		"autoEnd",
		"holdingsVisibility",
		"stockSale",
		"stockSwap",
	]);
});

test("board sizes: 10×10, 10×8 and 14×10 boards label, parse and scale their safe size", () => {
	assert.equal(GRIDS.square.columns * GRIDS.square.rows, 100);
	assert.equal(tileLabel(99, GRIDS.square), "10J");
	assert.equal(parseTile("10J", GRIDS.square), 99);
	assert.equal(parseTile("11A", GRIDS.square), undefined);
	assert.equal(parseTile("10J", GRIDS.classic), undefined);
	assert.equal(parseTile("14J", GRIDS.large), 139);
	assert.equal(parseTile("1I", GRIDS.small), undefined);
	const state = initGame(3, { edition: "2016" }, "square");
	assert.equal(state.board.length, 100);
	assert.equal(gridOf(state.board).safe, 10);
	const board = state.board.map((_, tile) => (tile < 10 ? ("tower" as const) : null));
	assert.equal(isSafe(board, "tower"), true);
	assert.equal(
		isSafe(
			board.map((cell, tile) => (tile === 9 ? null : cell)),
			"tower"
		),
		false
	);
});

test("2016 prices use its brackets, 24 shares a chain, and three bonus places", () => {
	const rules = { edition: "2016" as const };
	assert.equal(sharePrice(rules, "tower", 7), 600);
	assert.equal(sharePrice(rules, "tower", 8), 700);
	assert.equal(sharePrice(rules, "tower", 18), 800);
	assert.equal(sharePrice(rules, "continental", 38), 1200);
	assert.equal(sharePrice({}, "tower", 8), 600);
	assert.equal(sharesPerChain(rules, "tower"), 24);
	assert.deepEqual(bonusAmounts(rules, "tower", 2), [2000, 1500, 1000]);
	assert.deepEqual(bonusAmounts(rules, "tower", 3), [3000, 2300, 1500]);
	const three = [2000, 1500, 1000];
	assert.deepEqual(computeBonuses([5, 3, 1, 0], three), [2000, 1500, 1000, 0]);
	assert.deepEqual(computeBonuses([0, 4, 0], three), [0, 3000, 0], "a sole holder takes first and third");
	assert.deepEqual(computeBonuses([5, 5, 1], three), [1800, 1800, 1000], "tied first share 1st+2nd");
	assert.deepEqual(computeBonuses([6, 2, 2, 1], three), [2000, 1300, 1300, 0], "tied second share 2nd+3rd");
	assert.deepEqual(computeBonuses([6, 4, 1, 1], three), [2000, 1500, 500, 500], "tied third split it");
	assert.deepEqual(computeBonuses([6, 4], three), [2000, 1500, 0].slice(0, 2), "no third holder, no third bonus");
});

test("1962 prices every chain alike, deals 60 secret shares and keeps the turn-order tiles in hand", () => {
	assert.equal(sharePrice({ edition: "1962" }, "continental", 3), 300);
	assert.equal(sharePrice({ edition: "1962" }, "tower", 9), 600);
	const state = initGame(4, { edition: "1962" }, "deal");
	assert.equal(
		state.board.every((cell) => cell === null),
		true
	);
	assert.ok(state.seats.every((seat) => seat.hand.length === 6));
	for (const chain of CHAIN_IDS) {
		const held = state.seats.reduce((sum, seat) => sum + seat.shares[chain], 0);
		assert.equal(held, DEALT_1962[chain]);
		assert.equal(state.bank[chain], SHARES_1962[chain] - DEALT_1962[chain]);
	}
	assert.ok(state.seats.every((seat) => Object.values(seat.shares).reduce((a, b) => a + b, 0) === 15));
	const view = viewFor(state, 0);
	const dealt = view.log.find((entry) => entry.type === "dealt");
	assert.ok(dealt?.type === "dealt");
	assert.deepEqual(dealt.shares[0], state.seats[0]!.shares);
	assert.equal(dealt.shares[1]!.tower, HIDDEN);
	const logged = wrapper.logSlice(state, { player: 0 }).log.find((entry) => entry.type === "dealt");
	assert.ok(logged?.type === "dealt");
	assert.ok(
		logged.shares.every((shares) => shares.tower === HIDDEN),
		"BGS's log endpoint never carries the deal"
	);
	assert.deepEqual(view.bank, state.bank, "the bank's stock is public in 1962");
	checkInvariants(state);
});

test("1962 founders get no share and dead tiles stay in hand", () => {
	const state = scenario({
		board: { "1A": "loose", ...chainAt("tower", row("A", 3, 13 - 2)), ...chainAt("luxor", row("C", 3, 13 - 2)) },
		hands: [["1B", "3B"]],
		options: { edition: "1962" },
	});
	applyMove(state, { type: "place", tile: "1B" }, 0);
	applyMove(state, { type: "found", chain: "american" }, 0);
	assert.equal(state.seats[0]!.shares.american, 0);
	applyMove(state, { type: "buy", shares: {} }, 0);
	assert.ok(state.seats[0]!.hand.includes(parseTile("3B", GRIDS.classic)!), "the dead 3B is kept");
});

test("Lloyd's: no merger trades, cash for founding without stock, turnover tiles and no announcement", () => {
	const options = { edition: "lloyds" };
	const start = initGame(3, options, "lloyds-start");
	assert.equal(
		start.board.every((cell) => cell === null),
		true,
		"turn-order tiles go back into the pool"
	);
	checkInvariants(start);

	const founding = scenario({ board: { "1A": "loose" }, hands: [["1B"]], options });
	founding.bank.american = 0;
	founding.seats[1]!.shares.american = 25;
	applyMove(founding, { type: "place", tile: "1B" }, 0);
	applyMove(founding, { type: "found", chain: "american" }, 0);
	assert.equal(founding.seats[0]!.cash, 6000 + 300);
	assert.deepEqual(
		founding.log.find((entry) => entry.type === "founded"),
		{
			type: "founded",
			seat: 0,
			chain: "american",
			size: 2,
			bonus: false,
			cash: 300,
		}
	);

	const merging = scenario({
		board: { ...chainAt("tower", row("A", 1, 3)), ...chainAt("luxor", row("A", 5, 9)) },
		hands: [["4A"]],
		shares: [{ tower: 4 }, { tower: 2 }],
		options,
	});
	applyMove(merging, { type: "place", tile: "4A" }, 0);
	assert.equal(merging.phase, "dispose");
	assert.equal(maxTrade(merging, currentSeat(merging)!), 0);
	assert.ok(legalMoves(merging).every((move) => move.type !== "dispose" || move.trade === 0));

	const safe = { ...chainAt("tower", row("A", 1, 11)), ...chainAt("luxor", row("C", 1, 11)) };
	const dead = scenario({ board: safe, hands: [["12I", "1B"]], options });
	applyMove(dead, { type: "place", tile: "12I" }, 0);
	applyMove(dead, { type: "buy", shares: {} }, 0);
	assert.equal(dead.board[parseTile("1B", GRIDS.classic)!], "dead");
	assert.equal(canAnnounce(dead), false, "every chain is safe, but Lloyd's is not announced");
	checkInvariants(dead);
});

test("Lloyd's funding trade: only when short of cash, giving no more shares than needed", () => {
	const position = (cash: number) => {
		const state = scenario({
			board: { ...chainAt("tower", row("A", 1, 3)), ...chainAt("continental", row("E", 1, 6)) },
			hands: [["12I"]],
			shares: [{ tower: 8 }],
			cash: [cash],
			options: { edition: "lloyds" },
		});
		applyMove(state, { type: "place", tile: "12I" }, 0);
		return state;
	};
	const rich = position(6000);
	assert.throws(() => applyMove(rich, { type: "buy", shares: { continental: 2 }, give: { tower: 5 } }, 0));
	const poor = position(500);
	// Two Continental cost $1,600; $500 cash leaves $1,100 short, so four $300 Tower shares.
	assert.throws(() => applyMove(poor, { type: "buy", shares: { continental: 2 }, give: { tower: 5 } }, 0));
	assert.throws(() => applyMove(poor, { type: "buy", shares: { continental: 2 }, give: { tower: 3 } }, 0));
	assert.ok(
		legalMoves(poor).some((move) => move.type === "buy" && move.give?.tower === 4 && move.shares.continental === 2)
	);
	applyMove(poor, { type: "buy", shares: { continental: 2 }, give: { tower: 4 } }, 0);
	assert.equal(poor.seats[0]!.cash, 100, "$500 + $1,200 in stock − $1,600");
	assert.equal(poor.seats[0]!.shares.tower, 4);
	assert.equal(poor.seats[0]!.shares.continental, 2);
	checkInvariants(poor);
});

test("Lloyd's views hide other players' purchases and the bank's exact stock", () => {
	const state = playByBots(3, { edition: "lloyds" }, "lloyds-secret");
	assert.ok(state.ended);
	// Rewind to a live position by replaying part of the log.
	const live = initGame(3, { edition: "lloyds" }, "lloyds-secret");
	for (const entry of state.log) {
		if (live.ended || entry.type !== "move" || entry.auto) {
			continue;
		}
		if (live.log.filter((e) => e.type === "bought").length >= 6) {
			break;
		}
		applyMove(live, entry.move, entry.seat);
	}
	const view = viewFor(live, 0);
	const theirs = view.log.filter((entry) => entry.type === "bought" && entry.seat !== 0);
	assert.ok(theirs.length > 0);
	assert.ok(theirs.every((entry) => entry.type === "bought" && entry.hidden && entry.cost === HIDDEN));
	assert.ok(CHAIN_IDS.every((chain) => view.bank[chain] <= 3));
	const line = simpleLine(
		live,
		[...live.log].reverse().find((entry) => entry.type === "bought")!
	);
	assert.match(line, /bought stock$/);
	// BGS's log endpoint must not carry the purchases either, for players or spectators.
	for (const player of [undefined, 0, 1, 2]) {
		const bought = wrapper.logSlice(live, { player }).log.filter((entry) => entry.type === "bought");
		assert.ok(bought.length >= 6);
		assert.ok(bought.every((entry) => entry.type === "bought" && entry.hidden && entry.cost === HIDDEN));
		const moves = wrapper.logSlice(live, { player }).log.filter((entry) => entry.type === "move");
		assert.ok(
			moves.every(
				(entry) => entry.type !== "move" || entry.move.type !== "buy" || !Object.keys(entry.move.shares).length
			)
		);
	}
});

test("every edition and board size plays to the end with bots and replays exactly", () => {
	const setups: [number, Record<string, unknown>][] = [
		[4, { edition: "2016" }],
		[3, { edition: "1962" }],
		[5, { edition: "lloyds" }],
		[2, { edition: "1962", twoPlayerMode: "bank" }],
		[4, { edition: "2016", teamPlay: true }],
		[3, { boardSize: "small" }],
		[6, { boardSize: "large" }],
		[2, { edition: "lloyds", twoPlayerMode: "fourHands" }],
	];
	setups.forEach(([players, options], i) => {
		const state = playByBots(players, options, `edition-${i}`);
		assert.equal(state.ended, true, JSON.stringify(options));
		checkInvariants(state);
		assert.deepEqual(replayGame(state), state, JSON.stringify(options));
		const position = positionAt(state, state.log.length);
		assert.deepEqual(position.board, state.board, JSON.stringify(options));
		assert.deepEqual(position.bank, state.bank, JSON.stringify(options));
		assert.ok(activeChains(state.board).length >= 0);
	});
});
