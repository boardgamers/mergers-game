import { botMove, candidateMoves, estimateHoldings, evaluate } from "./bot.js";
import { CHAIN_IDS } from "./config.js";
import { applyMove, currentSeat } from "./moves.js";
import { allTiles, gridOf, type Tile } from "./tiles.js";
import type { GameState, Move } from "./types.js";
import { HIDDEN } from "./view.js";

/*
 * A Monte Carlo search bot. It decides from the acting player's own view: each sample fills in
 * what the player cannot see (opponents' hands and the draw order from the unseen tiles, hidden
 * holdings from the heuristic's estimate), then plays a few candidate moves forward with the
 * heuristic bot in every seat for about a round and scores the result with the heuristic's own
 * evaluation. Every candidate meets the same samples. Sampling is seeded from the view alone, so
 * the same view always gives the same move.
 */

export interface SearchOptions {
	/** Sampled games each candidate is played out in. */
	samples?: number;
	/** Candidate moves searched, the heuristic's own choice first. */
	candidates?: number;
	/** Turns played forward after the move; defaults to one round (one turn per seat). */
	turns?: number;
}

// BGS stops an engine call after 10 s and flags any over 2 s; moveAI plays a whole turn, so the
// budget is a fixed count (repeatable). Measured at six players on the large board with five
// shares a turn and unlimited swaps, a turn takes about 0.25 s typically and under 1 s at worst.
const DEFAULTS = { samples: 4, candidates: 3 };

/** A small seeded generator (mulberry32). */
function generator(seed: number): () => number {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
	};
}

function hash(text: string): number {
	let h = 2166136261;
	for (let i = 0; i < text.length; i++) {
		h = Math.imul(h ^ text.charCodeAt(i), 16777619);
	}
	return h >>> 0;
}

/** One complete game consistent with `view`, or undefined if the unseen tiles don't add up. */
function sample(view: GameState, mine: number[], random: () => number): GameState | undefined {
	const known = new Set<Tile>([
		...view.board.flatMap((cell, tile) => (cell === null ? [] : [tile])),
		...mine.flatMap((seat) => view.seats[seat]!.hand),
		...view.removed,
		...view.bankTiles,
	]);
	const unseen = allTiles(gridOf(view.board)).filter((tile) => !known.has(tile));
	const others = view.seats.flatMap((_, seat) => (mine.includes(seat) ? [] : [seat]));
	const needed = others.reduce((sum, seat) => sum + view.seats[seat]!.hand.length, 0) + view.pool.length;
	if (unseen.length !== needed) {
		return undefined;
	}
	for (let i = unseen.length - 1; i > 0; i--) {
		const j = Math.floor(random() * (i + 1));
		[unseen[i], unseen[j]] = [unseen[j]!, unseen[i]!];
	}
	const game = structuredClone(view);
	for (const seat of others) {
		game.seats[seat]!.hand = unseen.splice(0, game.seats[seat]!.hand.length);
	}
	game.pool = unseen;
	const estimate = estimateHoldings(view, mine);
	game.seats.forEach((seat, i) => {
		if (seat.cash === HIDDEN) {
			seat.cash = estimate.cash[i]!;
		}
		for (const chain of CHAIN_IDS) {
			if (seat.shares[chain] === HIDDEN) {
				seat.shares[chain] = estimate.shares[i]![chain];
			}
		}
	});
	return game;
}

/** Plays `move` in `game`, then the heuristic bot for every seat for `turns` turns. */
function playout(game: GameState, move: Move, seat: number, turns: number): GameState {
	applyMove(game, move, seat);
	const until = game.turn + turns;
	for (let steps = 0; steps < 200 && !game.ended && game.turn < until; steps++) {
		const next = currentSeat(game);
		if (next === undefined) {
			break;
		}
		const owner = game.seatOwner[next]!;
		try {
			applyMove(game, botMove(game, owner), next);
		} catch {
			break;
		}
	}
	return game;
}

/** The search bot's move for the seat to act, chosen from `view`, the player's own view. */
export function mctsMove(view: GameState, player: number, options: SearchOptions = {}): Move {
	const { samples, candidates } = { ...DEFAULTS, ...options };
	const moves = candidateMoves(view, player, candidates);
	if (moves.length < 2 || moves[0]!.type === "announce") {
		return moves[0]!;
	}
	const seat = currentSeat(view)!;
	const mine = view.seatOwner.flatMap((owner, s) => (owner === player ? [s] : []));
	const turns = options.turns ?? view.seats.length;
	const random = generator(hash([player, view.turn, view.log.length, view.phase, view.board.join(",")].join("|")));
	const games: GameState[] = [];
	for (let i = 0; i < samples; i++) {
		const game = sample(view, mine, random);
		if (!game) {
			return moves[0]!;
		}
		games.push(game);
	}
	let pick: Move = moves[0]!;
	let top = -Infinity;
	for (const move of moves) {
		let total = 0;
		for (const game of games) {
			try {
				total += evaluate(playout(structuredClone(game), move, seat, turns), player);
			} catch {
				total = -Infinity;
				break;
			}
		}
		if (total > top + 1e-6) {
			top = total;
			pick = move;
		}
	}
	return pick;
}
