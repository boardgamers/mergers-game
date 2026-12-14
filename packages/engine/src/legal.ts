import { activeChains, chainSize } from "./board.js";
import { CHAIN_IDS, type ChainId } from "./config.js";
import { merger } from "./merger.js";
import { currentSeat, sanitizeMove } from "./moves.js";
import { sharePurchaseLimit } from "./options.js";
import { fundingShares } from "./lloyds.js";
import { maxStockSale } from "./stock-sale.js";
import { maxStockSwap } from "./stock-swap.js";
import { sharePrice } from "./prices.js";
import { gridOf, tileLabel } from "./tiles.js";
import type { GameState, Move, Shares } from "./types.js";

/**
 * Every purchase of up to `limit` shares in `chains`, keys in chain order. With `afford`, only
 * purchases within the bank's stock and the buyer's cash: rejecting the rest one by one was most
 * of a bot's time.
 */
function buyCombinations(
	chains: ChainId[],
	limit: number,
	afford?: { cash: number; bank: Shares; prices: Partial<Record<ChainId, number>> }
): Partial<Shares>[] {
	const result: Partial<Shares>[] = [];
	const counts = chains.map(() => 0);
	const visit = (from: number, remaining: number, cost: number) => {
		const shares: Partial<Shares> = {};
		counts.forEach((count, i) => {
			if (count > 0) {
				shares[chains[i]!] = count;
			}
		});
		result.push(shares);
		if (remaining === 0) {
			return;
		}
		for (let i = from; i < chains.length; i++) {
			const chain = chains[i]!;
			const next = cost + (afford?.prices[chain] ?? 0);
			if (afford && (next > afford.cash || counts[i]! >= afford.bank[chain])) {
				continue;
			}
			counts[i]! += 1;
			visit(i, remaining - 1, next);
			counts[i]! -= 1;
		}
	};
	visit(0, limit, 0);
	return result;
}

function permutations<T>(items: T[]): T[][] {
	if (items.length <= 1) {
		return [items];
	}
	return items.flatMap((item, i) =>
		permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [item, ...rest])
	);
}

function phaseCandidates(state: GameState): Move[] {
	switch (state.phase) {
		case "place":
			return [
				{ type: "pass" },
				...state.seats[state.activeSeat]!.hand.map(
					(tile): Move => ({ type: "place", tile: tileLabel(tile, gridOf(state.board)) })
				),
			];
		case "found":
			return CHAIN_IDS.map((chain) => ({ type: "found", chain }));
		case "survivor":
			return CHAIN_IDS.map((chain) => ({ type: "survivor", chain }));
		case "defunctOrder":
			return permutations(
				CHAIN_IDS.filter((chain) => {
					const m = merger(state);
					return m.sizes[chain] !== undefined && chain !== m.survivor;
				})
			).map((chains) => ({ type: "defunctOrder", chains }));
		case "dispose": {
			const m = merger(state);
			const held = state.seats[currentSeat(state)!]!.shares[m.current!];
			const moves: Move[] = [];
			for (let trade = 0; trade <= held; trade += 2) {
				for (let sell = 0; sell + trade <= held; sell++) {
					moves.push({ type: "dispose", sell, trade });
				}
			}
			return moves;
		}
		default:
			return [];
	}
}

/**
 * The buy step's moves: purchases, Lloyd's funding trades, swaps and sales, in that order.
 * Purchases, swaps and sales are built within the limits sanitizeMove enforces, which can mean
 * hundreds of moves, so only the funding trades go through `check`. legal.spec.ts checks that
 * the result is exactly what sanitizeMove accepts.
 */
function buyStep(state: GameState, check: (moves: Move[]) => Move[]): Move[] {
	const active = activeChains(state.board);
	const limit = sharePurchaseLimit(state.options);
	const prices = Object.fromEntries(
		active.map((chain) => [chain, sharePrice(state.options, chain, chainSize(state.board, chain))])
	);
	const afford = { cash: state.seats[state.activeSeat]!.cash, bank: state.bank, prices };
	const moves: Move[] = buyCombinations(active, limit, afford).map((shares) => ({ type: "buy", shares }));
	// Lloyd's funding trades pay for purchases beyond the buyer's cash.
	const held = state.seats[state.activeSeat]!.shares;
	const funded: Move[] = [];
	for (const shares of state.options.edition === "lloyds" ? buyCombinations(active, limit) : []) {
		// Only a purchase the bank can fill and the buyer can't afford, paid with a chain it holds
		// and isn't buying.
		const cost = active.reduce((sum, chain) => sum + (shares[chain] ?? 0) * prices[chain]!, 0);
		if (cost <= afford.cash || active.some((chain) => (shares[chain] ?? 0) > state.bank[chain])) {
			continue;
		}
		for (const give of active) {
			if (held[give] <= 0 || (shares[give] ?? 0) > 0) {
				continue;
			}
			const count = fundingShares(state, state.activeSeat, shares, give);
			if (count !== undefined) {
				funded.push({ type: "buy", shares, give: { [give]: count } });
			}
		}
	}
	moves.push(...check(funded));
	for (const from of active) {
		for (const to of active) {
			const max = maxStockSwap(state, from, to);
			for (let count = 1; count <= max; count++) {
				moves.push({ type: "swap", from, to, count });
			}
		}
	}
	for (const chain of active) {
		const max = maxStockSale(state, chain);
		for (let count = 1; count <= max; count++) {
			moves.push({ type: "sell", chain, count });
		}
	}
	return moves;
}

/** Every move the current seat may make, each one accepted by sanitizeMove. */
export function legalMoves(state: GameState): Move[] {
	if (state.ended) {
		return [];
	}
	const seat = currentSeat(state)!;
	const check = (moves: Move[]) =>
		moves.filter((move) => {
			try {
				sanitizeMove(state, move, seat);
				return true;
			} catch {
				return false;
			}
		});
	const announce = state.phase === "place" || state.phase === "buy" ? check([{ type: "announce" }]) : [];
	return [...announce, ...(state.phase === "buy" ? buyStep(state, check) : check(phaseCandidates(state)))];
}
