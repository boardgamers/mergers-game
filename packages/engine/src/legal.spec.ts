import assert from "node:assert/strict";
import { test } from "node:test";
import { CHAIN_IDS } from "./config.js";
import { legalMoves } from "./legal.js";
import { applyMove, currentSeat, sanitizeMove } from "./moves.js";
import { sharePurchaseLimit } from "./options.js";
import { initGame } from "./setup.js";
import type { GameState, Move, Shares } from "./types.js";
import { viewFor } from "./view.js";

/** Every purchase of up to `limit` shares across all seven chains, valid or not. */
function allPurchases(limit: number): Partial<Shares>[] {
	const result: Partial<Shares>[] = [];
	const visit = (from: number, remaining: number, current: Partial<Shares>) => {
		result.push({ ...current });
		for (let i = from; remaining > 0 && i < CHAIN_IDS.length; i++) {
			const chain = CHAIN_IDS[i]!;
			current[chain] = (current[chain] ?? 0) + 1;
			visit(i, remaining - 1, current);
			current[chain]! -= 1;
			if (current[chain] === 0) {
				delete current[chain];
			}
		}
	};
	visit(0, limit, {});
	return result;
}

function accepted(state: GameState, move: Move): boolean {
	try {
		sanitizeMove(state, move, currentSeat(state)!);
		return true;
	} catch {
		return false;
	}
}

const key = (shares: Partial<Shares>) => JSON.stringify(CHAIN_IDS.map((chain) => shares[chain] ?? 0));

test("legal purchases, swaps and sales are exactly the ones the engine accepts", () => {
	const setups: [number, Record<string, unknown>][] = [
		[4, {}],
		[6, { boardSize: "large", stockSwap: "unlimited", sharesPerTurn: "5", stockSale: true }],
		[3, { edition: "lloyds", sharesPerTurn: "4" }],
		[5, { edition: "1962" }],
		[2, { twoPlayerMode: "bank", boardSize: "small" }],
	];
	let checked = 0;
	setups.forEach(([players, options], game) => {
		const state = initGame(players, options, `legal-${game}`);
		let random = game + 1;
		for (let step = 0; step < 2000 && !state.ended; step++) {
			if (state.phase === "buy") {
				for (const view of [state, viewFor(state, state.seatOwner[state.activeSeat])]) {
					const moves = legalMoves(view);
					assert.ok(moves.every((move) => accepted(view, move)));
					const listed = new Set(
						moves.flatMap((move) => (move.type === "buy" && !move.give ? [key(move.shares)] : []))
					);
					const expected = allPurchases(sharePurchaseLimit(view.options))
						.filter((shares) => accepted(view, { type: "buy", shares }))
						.map(key);
					assert.deepEqual([...listed].sort(), [...new Set(expected)].sort());
					// Every swap and sale of up to 25 shares.
					const others: Move[] = CHAIN_IDS.flatMap((from) =>
						Array.from({ length: 25 }, (_, i): Move[] => [
							{ type: "sell", chain: from, count: i + 1 },
							...CHAIN_IDS.map((to): Move => ({ type: "swap", from, to, count: i + 1 })),
						]).flat()
					);
					const name = (move: Move) => JSON.stringify(move);
					assert.deepEqual(
						moves
							.filter((move) => move.type === "swap" || move.type === "sell")
							.map(name)
							.sort(),
						others
							.filter((move) => accepted(view, move))
							.map(name)
							.sort()
					);
					checked++;
				}
			}
			const moves = legalMoves(state);
			random = (random * 1103515245 + 12345) % 2147483648;
			applyMove(state, moves[random % moves.length]!, currentSeat(state)!);
		}
	});
	assert.ok(checked > 100);
});
