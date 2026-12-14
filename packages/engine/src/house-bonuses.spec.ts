import assert from "node:assert/strict";
import { test } from "node:test";
import { computeBonuses } from "./bonuses.js";
import { normalizeOptions } from "./options.js";
import { bonusAmounts, sharePrice, soleBonus } from "./prices.js";
import { initGame } from "./setup.js";
import type { RuleOptions } from "./rules.js";
import type { GameState } from "./types.js";
import * as wrapper from "../wrapper.js";

const TERTIARY: RuleOptions = { tertiaryBonus: true };

test("§10.1 tertiaryBonus pays 2.5× the share price, rounded to the nearest $100", () => {
	assert.deepEqual(bonusAmounts(TERTIARY, "tower", 2), [2000, 1000, 500]);
	assert.deepEqual(bonusAmounts(TERTIARY, "tower", 3), [3000, 1500, 800]);
	assert.deepEqual(bonusAmounts(TERTIARY, "imperial", 11), [9000, 4500, 2300]);
	assert.deepEqual(bonusAmounts(TERTIARY, "continental", 41), [12000, 6000, 3000]);
	assert.deepEqual(bonusAmounts({ edition: "1962", tertiaryBonus: true }, "continental", 2), [2000, 1000, 500]);
	assert.deepEqual(bonusAmounts({ edition: "lloyds", tertiaryBonus: true }, "american", 4), [5000, 2500, 1300]);
	assert.deepEqual(bonusAmounts({}, "tower", 2), [2000, 1000]);
});

test("§10.1 tertiaryBonus places: a sole holder takes two bonuses, ties share the places they occupy", () => {
	const amounts = bonusAmounts(TERTIARY, "tower", 3);
	const pay = (holdings: number[]) => computeBonuses(holdings, amounts, soleBonus(TERTIARY, amounts));
	assert.deepEqual(pay([0, 4, 0]), [0, 4500, 0]);
	assert.deepEqual(pay([5, 3, 1, 0]), [3000, 1500, 800, 0]);
	// Only two holders: the third bonus is not paid.
	assert.deepEqual(pay([5, 3, 0]), [3000, 1500, 0]);
	// Tie for first: first and second split, the next holder takes the third.
	assert.deepEqual(pay([5, 5, 2, 1]), [2300, 2300, 800, 0]);
	// Tie for second: second and third split.
	assert.deepEqual(pay([5, 3, 3, 1]), [3000, 1200, 1200, 0]);
	// Tie for third: the third is split.
	assert.deepEqual(pay([5, 3, 2, 2]), [3000, 1500, 400, 400]);
	// 2016 keeps its sole holder rule: first and third.
	const square = bonusAmounts({ edition: "2016" }, "tower", 3);
	assert.equal(soleBonus({ edition: "2016" }, square), square[0]! + square[2]!);
	assert.equal(soleBonus({}, [2000, 1000]), 3000);
});

test("§10.1 tertiaryBonus: off by default, omitted when off, ignored by the 2016 edition", () => {
	assert.equal("tertiaryBonus" in normalizeOptions(4, {}).options, false);
	assert.equal("tertiaryBonus" in normalizeOptions(4, { tertiaryBonus: false }).options, false);
	assert.equal(normalizeOptions(4, { tertiaryBonus: true }).options.tertiaryBonus, true);
	assert.equal(normalizeOptions(4, { edition: "1962", tertiaryBonus: true }).options.tertiaryBonus, true);
	const square = normalizeOptions(4, { edition: "2016", tertiaryBonus: true });
	assert.equal("tertiaryBonus" in square.options, false);
	assert.deepEqual(
		square.ignored.map((entry) => entry.option),
		["tertiaryBonus"]
	);
});

test("§10.1 tertiaryBonus: a merger pays three places and the game replays exactly", () => {
	for (const options of [{ tertiaryBonus: true }, { tertiaryBonus: true, twoPlayerMode: "bank" }]) {
		let state = wrapper.init(options.twoPlayerMode ? 2 : 5, [], options, "tertiary");
		let thirds = 0;
		for (let turn = 0; turn < 400 && !state.ended; turn++) {
			state = wrapper.moveAI(state, wrapper.currentPlayer(state)!);
		}
		for (const entry of state.log) {
			if (entry.type === "bonuses" && entry.payouts.length >= 3) {
				thirds++;
			}
		}
		assert.ok(state.ended);
		if (!options.twoPlayerMode) {
			assert.ok(thirds > 0, "some payout reached a third holder");
		}
		assert.deepEqual(wrapper.replay(state), state);
	}
});

test("§8 large boards: chains of 51 or more cost $100 more, and the game ends at 51", () => {
	const large = normalizeOptions(6, { boardSize: "large", endSize: "41" });
	assert.equal(large.options.bracket51, true);
	assert.equal(large.options.endSize, 51);
	assert.deepEqual(large.ignored, []);
	assert.deepEqual(normalizeOptions(6, { boardSize: "large", endSize: "51" }).ignored, []);
	const rules = large.options;
	for (const [chain, before, after] of [
		["tower", 1000, 1100],
		["american", 1100, 1200],
		["continental", 1200, 1300],
	] as const) {
		assert.equal(sharePrice(rules, chain, 50), before);
		assert.equal(sharePrice(rules, chain, 51), after);
		assert.equal(sharePrice(rules, chain, 140), after);
		assert.equal(sharePrice({}, chain, 51), before);
	}
	assert.equal(sharePrice({ ...rules, edition: "1962" }, "continental", 51), 1100);
	assert.deepEqual(bonusAmounts({ ...rules, tertiaryBonus: true }, "tower", 51), [11000, 5500, 2800]);
	for (const boardSize of [undefined, "small"]) {
		const other = normalizeOptions(4, { boardSize, endSize: "51" });
		assert.equal("bracket51" in other.options, false);
		assert.notEqual(other.options.endSize, 51);
		assert.deepEqual(
			other.ignored.map((entry) => entry.option),
			["endSize"]
		);
	}
	assert.equal(normalizeOptions(4, { endSize: "31" }).options.endSize, 31);
	assert.equal(normalizeOptions(4, { endSize: "toString" }).ignored[0]?.reason, "unknown value");
});

test("§8 large boards may also end at 41 or 31, through their own setup items", () => {
	for (const [endSize, end] of [
		["large41", 41],
		["large31", 31],
	] as const) {
		const large = normalizeOptions(6, { boardSize: "large", endSize });
		assert.equal(large.options.endSize, end);
		assert.equal(large.options.bracket51, true);
		assert.deepEqual(large.ignored, []);
		for (const boardSize of [undefined, "small"]) {
			const other = normalizeOptions(4, { boardSize, endSize });
			assert.equal(other.options.endSize, boardSize === "small" ? 31 : 41);
			assert.deepEqual(
				other.ignored.map((entry) => entry.reason),
				["only applies to the large board"]
			);
		}
		const legacy = normalizeOptions(6, { boardSize: "large", endSize }, { boardSize: "large", endSize: 50 });
		assert.equal(legacy.options.endSize, 50);
	}
	// Plain 41 and 31 kept the large board at 51 when the bracket arrived, so they still do.
	assert.equal(normalizeOptions(6, { boardSize: "large", endSize: "31" }).options.endSize, 51);
	let state = initGame(5, { boardSize: "large", endSize: "large31", autoEnd: true }, "large-31");
	for (let turn = 0; turn < 400 && !state.ended; turn++) {
		state = wrapper.moveAI(state, wrapper.currentPlayer(state)!);
	}
	assert.equal(state.options.endSize, 31);
	assert.deepEqual(wrapper.replay(state), state);
});

test("§8 large-board games created before the 51+ bracket keep ending at 50 and replay exactly", () => {
	const legacy = (state: GameState): GameState => {
		delete state.options.bracket51;
		state.options.endSize = 50;
		const init = state.log[0];
		if (init?.type === "init") {
			delete init.options.bracket51;
			init.options.endSize = 50;
		}
		return state;
	};
	assert.deepEqual(
		normalizeOptions(6, { boardSize: "large" }, { boardSize: "large", endSize: 50 }).options.endSize,
		50
	);
	let state = legacy(initGame(6, { boardSize: "large" }, "large-legacy"));
	for (let turn = 0; turn < 60 && !state.ended; turn++) {
		state = wrapper.moveAI(state, wrapper.currentPlayer(state)!);
	}
	const replayed = wrapper.replay(state);
	assert.equal("bracket51" in replayed.options, false);
	assert.equal(replayed.options.endSize, 50);
	assert.deepEqual(replayed, state);
});
