import { activeChains, chainSize, connectedLoose, placementEffect } from "./board.js";
import { computeBonuses } from "./bonuses.js";
import { CHAIN_IDS, STARTING_CASH, type ChainId } from "./config.js";
import { legalMoves } from "./legal.js";
import { merger } from "./merger.js";
import { currentSeat } from "./moves.js";
import { sharePurchaseLimit } from "./options.js";
import { bonusAmounts, sharePrice, soleBonus } from "./prices.js";
import { sharesPerChain, type RuleOptions } from "./rules.js";
import { gridOf, parseTile, type Tile } from "./tiles.js";
import type { GameState, Move, Shares } from "./types.js";
import { HIDDEN } from "./view.js";

/*
 * A heuristic bot for BGS bot seats. It decides from the acting player's own view (viewFor), so it
 * never uses opponents' hands, the draw order or holdings the player could not see. Each option is
 * scored by a one-step model of every seat's worth: cash, shares at prices that include growth the
 * bot's own tiles make likely, and the bonuses current holdings would pay, weighted by how settled
 * each majority is. The bot plays to lead its opponents, using the game's own scoring groups.
 * A few house habits sit on top: purchases that take a majority or reach a bonus place come first,
 * no chain is bought past 13 shares (or a guaranteed majority if smaller), mergers that mostly pay rivals
 * are avoided, swaps and two-for-one trades are made only when they pay, and with the stock-sale
 * rule, shares that earn no bonus are sold when the cash buys into a bonus place elsewhere.
 */

interface Model {
	/** The game's rules, for prices and bonuses. */
	rules: RuleOptions;
	size: Record<ChainId, number>;
	shares: Shares[];
	cash: number[];
}

interface Context {
	view: GameState;
	/** The seats the bot's player controls. */
	mine: number[];
	/** Every scoring group: one seat each, both seats of a fourHands player, or a team. */
	groups: number[][];
	combine: "sum" | "max";
	/** 0 at the start of the game, 1 once it could end. */
	progress: number;
	/** Likely extra size of each chain from the bot's own tiles. */
	growth: Record<ChainId, number>;
	/** Each chain's size on the board, and its share price now. */
	sizes: Record<ChainId, number>;
	prices: Record<ChainId, number>;
	/** Size at which a chain is safe on this board. */
	safe: number;
	/**
	 * Each chain's contribution to every seat's worth, by its size and holdings: one decision
	 * weighs hundreds of options that each change only a chain or two.
	 */
	chainWorth: Map<ChainId, { size: number; realize?: number; holdings: number[]; terms: number[] }[]>;
}

const noShares = (): Shares => Object.fromEntries(CHAIN_IDS.map((chain) => [chain, 0])) as Shares;
const perChain = (value: (chain: ChainId) => number) =>
	Object.fromEntries(CHAIN_IDS.map((chain) => [chain, value(chain)])) as Record<ChainId, number>;

function price(rules: RuleOptions, chain: ChainId, size: number): number {
	return size < 2 ? 0 : sharePrice(rules, chain, size);
}

/**
 * Opponents' holdings as the player may know them: shown values first, then the public log folded
 * from the start, or as much of a limited log as the bot remembers (memory.ts). Shares the log
 * doesn't account for (from the bank's public counts) are spread evenly, and unknown cash is
 * taken to match the bot's own. Lloyd's is estimated separately.
 */
export function estimateHoldings(view: GameState, mine: number[]): { cash: number[]; shares: Shares[] } {
	// A limited log leaves placeholders (memory.ts restores what the bot recalls): its partial fold
	// still places shares, but its cash would miss earlier events.
	const remembered = foldLog(view);
	const folded = view.log.some((entry) => entry.type === "hidden") ? undefined : remembered;
	const ownCash = view.seats[mine[0]!]?.cash ?? STARTING_CASH;
	const cash = view.seats.map((seat, i) => (seat.cash !== HIDDEN ? seat.cash : (folded?.cash[i] ?? ownCash)));
	const shares = view.seats.map((seat) => ({ ...seat.shares }));
	if (view.options.edition === "lloyds") {
		return { cash, shares: secretHoldings(view, mine, shares) };
	}
	for (const chain of CHAIN_IDS) {
		const unknown = view.seats.flatMap((seat, i) => (seat.shares[chain] === HIDDEN ? [i] : []));
		if (unknown.length === 0) {
			continue;
		}
		const known = view.seats.reduce((sum, seat) => sum + Math.max(0, seat.shares[chain]), 0);
		const total = Math.max(0, sharesPerChain(view.options, chain) - view.bank[chain] - known);
		const guess = unknown.map((i) => Math.max(0, remembered.shares[i]![chain]));
		reconcile(guess, total);
		unknown.forEach((seat, k) => (shares[seat]![chain] = guess[k]!));
	}
	return { cash, shares };
}

/**
 * Makes `guess` add up to `total`: shares the remembered log doesn't account for are spread
 * evenly, and any excess comes off the largest guesses first.
 */
function reconcile(guess: number[], total: number): void {
	let sum = guess.reduce((a, b) => a + b, 0);
	for (let k = 0; sum < total; k = (k + 1) % guess.length, sum++) {
		guess[k]! += 1;
	}
	while (sum > total) {
		const k = guess.indexOf(Math.max(...guess));
		guess[k]! -= 1;
		sum--;
	}
}

/**
 * Lloyd's shows the bank only up to the purchase limit, so shares missing from it say little about
 * who holds them. Public events (founders' shares, merger disposals) are folded as usual, and each
 * secret purchase is taken to be the size of the bot's own average purchase, spread over the
 * chains now on the board by size.
 */
function secretHoldings(view: GameState, mine: number[], shares: Shares[]): Shares[] {
	const folded = foldLog(view);
	const own = view.log.filter(
		(entry): entry is Extract<GameState["log"][number], { type: "bought" }> =>
			entry.type === "bought" && mine.includes(entry.seat) && !entry.hidden
	);
	const ownShares = own.reduce(
		(sum, entry) => sum + CHAIN_IDS.reduce((total, chain) => total + (entry.shares[chain] ?? 0), 0),
		0
	);
	const each = own.length ? ownShares / own.length : 2;
	const size = perChain((chain) => chainSize(view.board, chain));
	const board = CHAIN_IDS.reduce((sum, chain) => sum + (size[chain] >= 2 ? size[chain] : 0), 0) || 1;
	return view.seats.map((seat, i) => {
		const secret = view.log.filter((entry) => entry.type === "bought" && entry.hidden && entry.seat === i).length;
		const estimate = { ...shares[i]! };
		for (const chain of CHAIN_IDS) {
			if (seat.shares[chain] === HIDDEN) {
				const part = size[chain] >= 2 ? size[chain] / board : 0;
				estimate[chain] = Math.round(Math.max(0, folded.shares[i]![chain]) + secret * each * part);
			}
		}
		return estimate;
	});
}

function foldLog(view: GameState): { cash: number[]; shares: Shares[] } {
	const cash = view.seats.map(() => STARTING_CASH);
	const shares = view.seats.map(noShares);
	let survivor: ChainId | undefined;
	for (const entry of view.log) {
		switch (entry.type) {
			case "founded":
				if (entry.bonus) {
					shares[entry.seat]![entry.chain] += 1;
				}
				cash[entry.seat]! += entry.cash ?? 0;
				break;
			case "mergerPlan":
				survivor = entry.survivor;
				break;
			case "bonuses":
				for (const { seat, amount } of entry.payouts) {
					cash[seat]! += amount;
				}
				break;
			case "disposed":
				shares[entry.seat]![entry.chain] -= entry.sold + entry.traded;
				cash[entry.seat]! += entry.proceeds;
				if (survivor) {
					shares[entry.seat]![survivor] += entry.traded / 2;
				}
				break;
			case "swapped":
				shares[entry.seat]![entry.from] -= entry.count;
				shares[entry.seat]![entry.to] += entry.count;
				cash[entry.seat]! -= entry.cost;
				break;
			case "soldStock":
				shares[entry.seat]![entry.chain] -= entry.count;
				cash[entry.seat]! += entry.proceeds;
				break;
			case "bought":
				if (entry.hidden) {
					break;
				}
				for (const chain of CHAIN_IDS) {
					shares[entry.seat]![chain] += (entry.shares[chain] ?? 0) - (entry.gave?.[chain] ?? 0);
				}
				cash[entry.seat]! -= entry.cost;
				break;
		}
	}
	return { cash, shares };
}

function context(view: GameState, player: number): Context {
	const mine = view.seatOwner.flatMap((owner, seat) => (owner === player ? [seat] : []));
	const teams = view.options.teamPlay && view.seats.length === 4;
	const groups = teams
		? [
				[0, 2],
				[1, 3],
			]
		: Array.from({ length: view.players }, (_, owner) =>
				view.seatOwner.flatMap((o, seat) => (o === owner ? [seat] : []))
			);
	const sizes = perChain((chain) => chainSize(view.board, chain));
	const largest = Math.max(0, ...CHAIN_IDS.map((chain) => sizes[chain]));
	const filled = view.board.filter((cell) => cell !== null).length;
	const progress = Math.min(1, Math.max(largest / view.options.endSize, filled / (0.65 * view.board.length)));
	const hand = mine.flatMap((seat) => view.seats[seat]!.hand.filter((tile) => tile !== HIDDEN));
	const growth = perChain(() => 0);
	for (const tile of hand) {
		const effect = placementEffect(view.board, tile);
		if (effect.kind === "grow") {
			growth[effect.chain] = Math.min(3, growth[effect.chain] + 1);
		}
	}
	return {
		view,
		mine,
		groups,
		combine: teams ? "sum" : "max",
		progress,
		growth,
		sizes,
		prices: perChain((chain) => price(view.options, chain, sizes[chain])),
		safe: gridOf(view.board).safe,
		chainWorth: new Map(),
	};
}

function baseModel(ctx: Context): Model {
	const { view } = ctx;
	const { cash, shares } = estimateHoldings(view, ctx.mine);
	const size = { ...ctx.sizes };
	const m = view.merger;
	if (m?.survivor) {
		// Mid-merger: chains already settled are gone, the survivor will absorb every defunct chain.
		for (const chain of CHAIN_IDS) {
			if (m.sizes[chain] !== undefined && chain !== m.survivor) {
				size[chain] = m.defunct.includes(chain) ? m.sizes[chain]! : 0;
			}
		}
		size[m.survivor] = Object.values(m.sizes).reduce((a, b) => a + (b ?? 0), 0) + 1;
	}
	return { rules: view.options, size, shares, cash };
}

function copy(model: Model): Model {
	return {
		rules: model.rules,
		size: { ...model.size },
		shares: model.shares.map((s) => ({ ...s })),
		cash: [...model.cash],
	};
}

/** Each seat's worth: cash, shares and weighted bonuses (`realize` fixes the bonus weight). */
function worth(ctx: Context, model: Model, realize?: number): number[] {
	const values = [...model.cash];
	for (const chain of CHAIN_IDS) {
		const size = model.size[chain];
		if (size < 2) {
			continue;
		}
		let known = ctx.chainWorth.get(chain);
		if (!known) {
			known = [];
			ctx.chainWorth.set(chain, known);
		}
		let terms = known.find(
			(entry) =>
				entry.size === size &&
				entry.realize === realize &&
				entry.holdings.every((count, seat) => count === model.shares[seat]![chain])
		)?.terms;
		if (!terms) {
			const holdings = model.shares.map((s) => s[chain]);
			terms = chainWorth(ctx, model.rules, chain, size, holdings, realize);
			known.push({ size, realize, holdings, terms });
		}
		terms.forEach((term, seat) => (values[seat]! += term));
	}
	return values;
}

/** What one chain adds to each seat's worth: its shares at price plus the weighted bonus. */
function chainWorth(
	ctx: Context,
	rules: RuleOptions,
	chain: ChainId,
	size: number,
	holdings: number[],
	realize: number | undefined
): number[] {
	const valued = realize === undefined ? size + ctx.growth[chain] : size;
	const each = price(rules, chain, valued);
	const amounts = bonusAmounts(rules, chain, valued);
	const bonus = computeBonuses(holdings, amounts, soleBonus(rules, amounts));
	const weight = realize ?? (size >= ctx.safe ? 0.8 + 0.2 * ctx.progress : 0.45 + 0.45 * ctx.progress);
	return holdings.map((count, seat) => {
		const held =
			realize === undefined ? securedBonus(holdings, seat, bonus[seat]!, amounts, ctx.progress) : bonus[seat]!;
		return count * each + weight * held;
	});
}

/** How much of a bonus a tied lead protects, and how much each further share of lead adds. */
const LEAD_BASE = 0.6;
const LEAD_STEP = 0.15;

/**
 * The part of a seat's bonus its lead protects. A rival can buy past a lead of a share or two in
 * a turn, so a thin lead counts for less until the game nears its end. A sole holder's share of
 * the last place is lost to the first share anyone else buys.
 */
function securedBonus(
	holdings: number[],
	seat: number,
	bonus: number,
	amounts: readonly number[],
	progress: number
): number {
	const held = holdings[seat]!;
	if (bonus <= 0) {
		return 0;
	}
	const next = Math.max(0, ...holdings.filter((count, other) => other !== seat && count <= held));
	const secure = (margin: number) => {
		const base = Math.min(1, LEAD_BASE + LEAD_STEP * margin);
		return base + (1 - base) * progress;
	};
	if (holdings.every((count, other) => other === seat || count <= 0)) {
		const last = amounts[amounts.length - 1]!;
		return (bonus - last) * secure(held) + last * secure(0);
	}
	return bonus * secure(held - next);
}

function groupValue(ctx: Context, values: number[], seats: number[]): number {
	const own = seats.map((seat) => values[seat]!);
	return ctx.combine === "sum" ? own.reduce((a, b) => a + b, 0) : Math.max(...own);
}

/** How good `model` is for the bot: its lead over the field, plus a little for cash in hand. */
function score(ctx: Context, model: Model, realize?: number): number {
	const values = worth(ctx, model, realize);
	const mine = groupValue(ctx, values, ctx.mine);
	const others = ctx.groups
		.filter((group) => !group.some((seat) => ctx.mine.includes(seat)))
		.map((group) => groupValue(ctx, values, group));
	const best = others.length ? Math.max(...others) : 0;
	const mean = others.length ? others.reduce((a, b) => a + b, 0) / others.length : 0;
	const liquidity =
		realize === undefined ? ctx.mine.reduce((sum, seat) => sum + 0.1 * Math.min(model.cash[seat]!, 3000), 0) : 0;
	return mine - 0.5 * best - 0.5 * mean + liquidity;
}

/** At most 13 shares of a chain, fewer where that already guarantees the majority (12 of 1962's 22). */
function shareCap(rules: RuleOptions, chain: ChainId): number {
	return Math.min(13, Math.floor(sharesPerChain(rules, chain) / 2) + 1);
}

/**
 * The seat's place among the chain's shareholders, counting only rival groups: 2 when it holds
 * the majority alone, 1 when it would share a bonus (tied first, second or tied second), else 0.
 */
function standing(ctx: Context, model: Model, chain: ChainId, seat: number): number {
	const held = model.shares[seat]![chain];
	if (held <= 0) {
		return 0;
	}
	const friends = ctx.groups.find((group) => group.includes(seat)) ?? [seat];
	// The two largest rival holdings, found in one pass (this runs for every option the bot weighs).
	let top = 0;
	let next = 0;
	model.shares.forEach((shares, other) => {
		const count = shares[chain];
		if (friends.includes(other) || count <= next) {
			return;
		}
		if (count > top) {
			next = top;
			top = count;
		} else {
			next = count;
		}
	});
	return held > top ? 2 : held >= next ? 1 : 0;
}

/**
 * How far `next` lifts the seat in a chain's standings: 2 for taking the majority (from second or
 * from nothing), 1 for moving into a paying place, 0 otherwise. Chains in `chains` only.
 */
function climb(ctx: Context, before: Model, next: Model, seat: number, chains: readonly ChainId[]): number {
	let best = 0;
	for (const chain of chains) {
		const was = standing(ctx, before, chain, seat);
		const now = standing(ctx, next, chain, seat);
		best = Math.max(best, now === 2 && was < 2 ? 2 : now === 1 && was === 0 ? 1 : 0);
	}
	return best;
}

/** True when a merger would raise the best rival group's worth by more than the bot's own. */
function helpsRivals(ctx: Context, before: Model, after: Model): boolean {
	const was = worth(ctx, before);
	const now = worth(ctx, after);
	const gain = (group: number[]) => groupValue(ctx, now, group) - groupValue(ctx, was, group);
	const own = ctx.groups.filter((group) => group.some((seat) => ctx.mine.includes(seat)));
	const mine = Math.max(...own.map(gain));
	const rivals = ctx.groups.filter((group) => !own.includes(group)).map(gain);
	return rivals.length > 0 && Math.max(...rivals) > mine;
}

/** Pays a chain's bonuses and sells every holder's shares at its size, as a merger does. */
function settle(model: Model, chain: ChainId, size: number): void {
	const holdings = model.shares.map((s) => s[chain]);
	const amounts = bonusAmounts(model.rules, chain, size);
	const bonus = computeBonuses(holdings, amounts, soleBonus(model.rules, amounts));
	holdings.forEach((count, seat) => {
		model.cash[seat]! += bonus[seat]! + count * price(model.rules, chain, size);
		model.shares[seat]![chain] = 0;
	});
	model.size[chain] = 0;
}

function afterMerger(model: Model, chains: ChainId[], survivor: ChainId, added: number): Model {
	const next = copy(model);
	const total = chains.reduce((sum, chain) => sum + model.size[chain], 0);
	for (const chain of chains) {
		if (chain !== survivor) {
			settle(next, chain, model.size[chain]);
		}
	}
	next.size[survivor] = total + added;
	return next;
}

/** The best result of founding each available chain with `size` tiles, for `seat`. */
function bestFounding(ctx: Context, model: Model, size: number, seat: number): { chain: ChainId; value: number } {
	const active = activeChains(ctx.view.board);
	let best = { chain: CHAIN_IDS.find((c) => !active.includes(c))!, value: -Infinity };
	for (const chain of CHAIN_IDS) {
		if (active.includes(chain) || model.size[chain] >= 2) {
			continue;
		}
		const next = copy(model);
		next.size[chain] = size;
		// The founder's free share; the 1962 edition gives none.
		if (ctx.view.bank[chain] > 0 && ctx.view.options.edition !== "1962") {
			next.shares[seat]![chain] += 1;
		}
		const value = score(ctx, next);
		if (value > best.value) {
			best = { chain, value };
		}
	}
	return best;
}

function placeValue(ctx: Context, model: Model, tile: Tile, seat: number): number {
	const board = ctx.view.board;
	const effect = placementEffect(board, tile);
	const added = connectedLoose(board, tile).length;
	switch (effect.kind) {
		case "loose":
			return score(ctx, model);
		case "grow": {
			const next = copy(model);
			next.size[effect.chain] += added;
			return score(ctx, next);
		}
		case "found":
			return bestFounding(ctx, model, added, seat).value;
		case "merge":
			return score(ctx, mergeResult(ctx, model, tile)!);
	}
}

/** The board after a merging tile, with the survivor the bot would pick; undefined if it doesn't merge. */
function mergeResult(ctx: Context, model: Model, tile: Tile): Model | undefined {
	const board = ctx.view.board;
	const effect = placementEffect(board, tile);
	if (effect.kind !== "merge") {
		return undefined;
	}
	const added = connectedLoose(board, tile).length;
	const largest = Math.max(...effect.chains.map((chain) => model.size[chain]));
	const results = effect.chains
		.filter((chain) => model.size[chain] === largest)
		.map((survivor) => afterMerger(model, effect.chains, survivor, added));
	return best(results, (result) => score(ctx, result));
}

function best<T>(options: T[], value: (option: T) => number): T | undefined {
	let pick: T | undefined;
	let top = -Infinity;
	for (const option of options) {
		const v = value(option);
		if (v > top + 1e-9) {
			top = v;
			pick = option;
		}
	}
	return pick;
}

function shouldAnnounce(ctx: Context, model: Model): boolean {
	const values = worth(ctx, model, 1);
	const mine = groupValue(ctx, values, ctx.mine);
	return ctx.groups
		.filter((group) => !group.some((seat) => ctx.mine.includes(seat)))
		.every((group) => groupValue(ctx, values, group) < mine);
}

/** The bot's move for the seat to act, chosen from `view`, the player's own view of the game. */
export function botMove(view: GameState, player: number): Move {
	const seat = currentSeat(view)!;
	const moves = legalMoves(view);
	const ctx = context(view, player);
	const model = baseModel(ctx);
	if (moves.some((move) => move.type === "announce") && shouldAnnounce(ctx, model)) {
		return { type: "announce" };
	}
	const of = <K extends Move["type"]>(type: K) =>
		moves.filter((move): move is Extract<Move, { type: K }> => move.type === type);
	switch (view.phase) {
		case "place": {
			const places = of("place");
			if (places.length === 0) {
				return of("pass")[0] ?? moves[0]!;
			}
			// A merger that mostly pays rivals is played only when every tile would trigger one.
			const fair = places.filter((move) => {
				const result = mergeResult(ctx, model, parseTile(move.tile, gridOf(view.board))!);
				return !result || !helpsRivals(ctx, model, result);
			});
			return best(fair.length ? fair : places, (move) =>
				placeValue(ctx, model, parseTile(move.tile, gridOf(view.board))!, seat)
			)!;
		}
		case "found": {
			const size = connectedLoose(view.board, view.pendingTile!).length;
			const chain = bestFounding(ctx, model, size, seat).chain;
			return of("found").find((move) => move.chain === chain) ?? of("found")[0]!;
		}
		case "survivor": {
			const m = merger(view);
			const chains = CHAIN_IDS.filter((chain) => m.sizes[chain] !== undefined);
			const sized = copy(model);
			chains.forEach((chain) => (sized.size[chain] = m.sizes[chain]!));
			return best(of("survivor"), (move) => score(ctx, afterMerger(sized, chains, move.chain, 1)))!;
		}
		case "defunctOrder": {
			// The chain the bot holds most of goes first, while the bank still has survivor shares to trade.
			const held = (chain: ChainId) => model.shares[seat]![chain];
			return best(of("defunctOrder"), (move) =>
				move.chains.reduce((sum, chain, i) => sum + held(chain) * (move.chains.length - i), 0)
			)!;
		}
		case "dispose": {
			const m = merger(view);
			const chain = m.current!;
			const survivor = m.survivor!;
			const salePrice = price(view.options, chain, m.sizes[chain]!);
			const keep = 0.25 * salePrice * (1 - ctx.progress);
			const disposed = (move: Extract<Move, { type: "dispose" }>) => {
				const next = copy(model);
				next.shares[seat]![chain] = 0;
				next.cash[seat]! += move.sell * salePrice;
				next.shares[seat]![survivor] += move.trade / 2;
				return next;
			};
			// Trading two for one pays when a survivor share is worth more than the two sold, or when
			// the extra survivor shares lift the bot into a bonus place; otherwise it sells.
			const tradeWorth = price(view.options, survivor, model.size[survivor]) > 2 * salePrice;
			const trades = of("dispose").filter(
				(move) => move.trade === 0 || tradeWorth || climb(ctx, model, disposed(move), seat, [survivor]) > 0
			);
			return best(trades, (move) => {
				const held = model.shares[seat]![chain];
				return score(ctx, disposed(move)) + (held - move.sell - move.trade) * keep;
			})!;
		}
		case "buy": {
			const sale = stockSale(ctx, model, seat, of("sell"));
			if (sale) {
				return sale;
			}
			const bought = (shares: Partial<Shares>, give: Partial<Shares> = {}) => {
				const next = copy(model);
				for (const chain of CHAIN_IDS) {
					// A Lloyd's funding trade hands shares over at their current price.
					const count = (shares[chain] ?? 0) - (give[chain] ?? 0);
					next.shares[seat]![chain] += count;
					next.cash[seat]! -= count * ctx.prices[chain];
				}
				return next;
			};
			const caps = perChain((chain) => Math.max(shareCap(view.options, chain), model.shares[seat]![chain]));
			const capped = (next: Model) => CHAIN_IDS.every((chain) => next.shares[seat]![chain] <= caps[chain]);
			const chains = activeChains(view.board);
			const swap = best(
				of("swap")
					.filter((move) => standing(ctx, model, move.from, seat) === 0)
					.map((move) => ({ move, next: swapped(ctx, model, move) }))
					.filter(({ move, next }) => capped(next) && climb(ctx, model, next, seat, [move.to]) > 0)
					.map((option) => ({ ...option, value: score(ctx, option.next) })),
				({ value }) => value
			);
			// Swaps only move shares that earn no bonus into a chain where they climb the standings,
			// and only when clearly better than not swapping.
			if (swap && swap.value > score(ctx, model) + 250) {
				return swap.move;
			}
			// Purchases taking the majority come first, then those reaching a paying place, then value.
			const buys = of("buy")
				.map((move) => ({ move, next: bought(move.shares, move.give) }))
				.filter(({ next }) => capped(next))
				.map((buy) => ({ ...buy, tier: climb(ctx, model, buy.next, seat, chains) }));
			const top = Math.max(0, ...buys.map(({ tier }) => tier));
			const pick = best(
				buys.filter(({ tier }) => tier === top),
				({ next }) => score(ctx, next)
			);
			return pick?.move ?? { type: "buy", shares: {} };
		}
		default:
			return moves[0]!;
	}
}

/**
 * With the stock-sale rule: the smallest sale of shares that earn no bonus whose proceeds buy a
 * climb into a paying place in another chain the bot cannot afford now. Undefined otherwise.
 */
function stockSale(
	ctx: Context,
	model: Model,
	seat: number,
	sells: Extract<Move, { type: "sell" }>[]
): Extract<Move, { type: "sell" }> | undefined {
	if (sells.length === 0) {
		return undefined;
	}
	const { view } = ctx;
	const limit = sharePurchaseLimit(view.options);
	const cash = model.cash[seat]!;
	const valueOf = (chain: ChainId) => ctx.prices[chain];
	/** The cheapest purchase outside `skip` that climbs the standings. */
	const climbCost = (skip: ChainId) => {
		let cheapest = Infinity;
		for (const chain of activeChains(view.board)) {
			if (chain === skip) {
				continue;
			}
			for (let count = 1; count <= Math.min(limit, view.bank[chain]); count++) {
				const next = copy(model);
				next.shares[seat]![chain] += count;
				if (climb(ctx, model, next, seat, [chain]) > 0) {
					cheapest = Math.min(cheapest, count * valueOf(chain));
					break;
				}
			}
		}
		return cheapest;
	};
	return best(
		sells.filter((move) => {
			if (standing(ctx, model, move.chain, seat) !== 0) {
				return false;
			}
			const cost = climbCost(move.chain);
			return cost > cash && cost <= cash + move.count * valueOf(move.chain);
		}),
		(move) => -move.count
	);
}

function swapped(ctx: Context, model: Model, move: Extract<Move, { type: "swap" }>): Model {
	const next = copy(model);
	const seat = ctx.view.activeSeat;
	next.shares[seat]![move.from] -= move.count;
	next.shares[seat]![move.to] += move.count;
	next.cash[seat]! -= move.count * (ctx.prices[move.to] - ctx.prices[move.from]);
	return next;
}

/**
 * How good a position is for `player`, by the bot's own evaluation. Search passes complete
 * (sampled) states, so every holding is known; from a player's view hidden ones are estimated.
 */
export function evaluate(state: GameState, player: number): number {
	const ctx = context(state, player);
	return score(ctx, baseModel(ctx));
}

/**
 * Up to `limit` moves worth searching for the seat to act: the bot's own choice first, then the
 * other legal moves by its one-step score. Announcing and swapping are offered only as its pick.
 */
export function candidateMoves(view: GameState, player: number, limit: number): Move[] {
	const pick = botMove(view, player);
	const seat = currentSeat(view)!;
	const ctx = context(view, player);
	const model = baseModel(ctx);
	const value = (move: Move): number => {
		switch (move.type) {
			case "place":
				return placeValue(ctx, model, parseTile(move.tile, gridOf(view.board))!, seat);
			case "found": {
				const next = copy(model);
				next.size[move.chain] = connectedLoose(view.board, view.pendingTile!).length;
				if (view.bank[move.chain] > 0 && view.options.edition !== "1962") {
					next.shares[seat]![move.chain] += 1;
				}
				return score(ctx, next);
			}
			case "survivor": {
				const m = merger(view);
				const chains = CHAIN_IDS.filter((chain) => m.sizes[chain] !== undefined);
				const sized = copy(model);
				chains.forEach((chain) => (sized.size[chain] = m.sizes[chain]!));
				return score(ctx, afterMerger(sized, chains, move.chain, 1));
			}
			case "dispose": {
				const m = merger(view);
				const salePrice = price(view.options, m.current!, m.sizes[m.current!]!);
				const next = copy(model);
				next.shares[seat]![m.current!] = 0;
				next.cash[seat]! += move.sell * salePrice;
				next.shares[seat]![m.survivor!] += move.trade / 2;
				return score(ctx, next);
			}
			case "buy": {
				const next = copy(model);
				for (const chain of CHAIN_IDS) {
					// A Lloyd's funding trade hands shares over at their current price.
					const count = (move.shares[chain] ?? 0) - (move.give?.[chain] ?? 0);
					next.shares[seat]![chain] += count;
					next.cash[seat]! -= count * ctx.prices[chain];
					if (next.shares[seat]![chain] > Math.max(shareCap(view.options, chain), model.shares[seat]![chain])) {
						return -Infinity;
					}
				}
				return score(ctx, next);
			}
			default:
				return -Infinity;
		}
	};
	const key = JSON.stringify(pick);
	const others = legalMoves(view)
		.filter((move) => JSON.stringify(move) !== key)
		.map((move) => ({ move, v: value(move) }))
		.filter(({ v }) => v > -Infinity)
		.sort((a, b) => b.v - a.v)
		.map(({ move }) => move);
	return [pick, ...others].slice(0, limit);
}
