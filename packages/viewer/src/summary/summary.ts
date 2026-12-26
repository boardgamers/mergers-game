// Endgame summary: folds a finished game's log into per-seat money, stock, merger and chain
// statistics. Every figure comes from committed log events, so it works for any saved game. It is
// shown only after a settled finish, when every holding is public and the whole log is visible;
// early-drop cancellation has no scored summary.
import {
	bonusAmounts,
	CHAIN_IDS,
	type ChainId,
	type GameState,
	gridOf,
	sharePrice,
	STARTING_CASH,
	tileLabel,
} from "acquire-engine";

type PerChain = Record<ChainId, number>;
const perChain = (): PerChain => Object.fromEntries(CHAIN_IDS.map((c) => [c, 0])) as PerChain;

export type Place = "first" | "firstTied" | "second" | "secondTied" | "third" | "thirdTied" | "none" | "absent";

const PLACES = [
	["first", "firstTied"],
	["second", "secondTied"],
	["third", "thirdTied"],
] as const;

export interface StockActivity {
	founded: number;
	bought: number;
	tradedIn: number;
	tradedOut: number;
	sold: number;
	swappedIn: number;
	swappedOut: number;
	heldThrough: number;
	final: number;
	peak: number;
}

export interface SeatSummary {
	start: number;
	final: number;
	bonusFirst: PerChain;
	bonusSecond: PerChain;
	/** Third-place bonuses: the 2016 edition and the tertiaryBonus house rule. */
	bonusThird: PerChain;
	mergerSales: number;
	finalSales: PerChain;
	swapNet: number;
	/** Shares sold back to the bank on a player's own turn (stockSale). */
	turnSales: number;
	buys: number;
	/** Value of founders' free shares when received (already counted in sales). */
	founderShareValue: number;
	stock: Record<ChainId, StockActivity>;
	places: Record<Place, number>;
	tieLoss: number;
	triggered: number;
	triggeredOnlyRivals: number;
	bonusByRound: number[];
}

export interface Settlement {
	chain: ChainId;
	turn: number;
	size: number;
	end: boolean;
	holdings: number[];
	bank?: number;
	payouts: { seat: number; amount: number; place: Place }[];
	bankAmount?: number;
	disposals: { seat: number; sold: number; traded: number; held: number }[];
}

export interface MergerSummary {
	turn: number;
	seat: number;
	byBank: boolean;
	tile: string;
	sizes: Partial<PerChain>;
	survivor: ChainId;
	settlements: Settlement[];
}

export interface ChainSummary {
	chain: ChainId;
	foundings: { seat: number; turn: number; founderAtEnd: number | undefined }[];
	peak: number;
	absorbed: number;
	midBonus: number;
	endBonus: number;
	finalSize: number | undefined;
}

export interface GameSummary {
	seats: SeatSummary[];
	mergers: MergerSummary[];
	endSettlements: Settlement[];
	chains: ChainSummary[];
	timeline: { turn: number; worth: number[] }[];
	mergerTurns: number[];
	turns: number;
	balanced: boolean;
	/** Bonus places paid per chain: 3 in the 2016 edition or with tertiaryBonus, otherwise 2. */
	bonusPlaces: number;
}

/** Each holder's bonus place, by how many holders have more shares (rules.md §10, §10.1). */
function placesFor(holdings: number[], paid: number): Place[] {
	return holdings.map((h) => {
		if (h === 0) {
			return "absent";
		}
		const above = holdings.filter((other) => other > h).length;
		if (above >= paid) {
			return "none";
		}
		const tied = holdings.filter((other) => other === h).length;
		return PLACES[above]![tied > 1 ? 1 : 0];
	});
}

export function summarize(state: GameState): GameSummary {
	const n = state.seats.length;
	const seats: SeatSummary[] = state.seats.map(() => ({
		start: STARTING_CASH,
		final: 0,
		bonusFirst: perChain(),
		bonusSecond: perChain(),
		bonusThird: perChain(),
		mergerSales: 0,
		finalSales: perChain(),
		swapNet: 0,
		turnSales: 0,
		buys: 0,
		founderShareValue: 0,
		stock: Object.fromEntries(
			CHAIN_IDS.map((c) => [
				c,
				{
					founded: 0,
					bought: 0,
					tradedIn: 0,
					tradedOut: 0,
					sold: 0,
					swappedIn: 0,
					swappedOut: 0,
					heldThrough: 0,
					final: 0,
					peak: 0,
				},
			])
		) as Record<ChainId, StockActivity>,
		places: {
			first: 0,
			firstTied: 0,
			second: 0,
			secondTied: 0,
			third: 0,
			thirdTied: 0,
			none: 0,
			absent: 0,
		},
		tieLoss: 0,
		triggered: 0,
		triggeredOnlyRivals: 0,
		bonusByRound: [],
	}));
	const cash = seats.map(() => STARTING_CASH);
	const shares = seats.map(() => perChain());
	const size = perChain();
	const chains: ChainSummary[] = CHAIN_IDS.map((chain) => ({
		chain,
		foundings: [],
		peak: 0,
		absorbed: 0,
		midBonus: 0,
		endBonus: 0,
		finalSize: undefined,
	}));
	const chainOf = (c: ChainId) => chains.find((x) => x.chain === c)!;
	const mergers: MergerSummary[] = [];
	const endSettlements: Settlement[] = [];
	const timeline: GameSummary["timeline"] = [];
	let turn = 0;
	let ended = false;
	let current: MergerSummary | undefined;
	let settlement: Settlement | undefined;

	const worth = () =>
		cash.map(
			(c, seat) =>
				c +
				CHAIN_IDS.reduce(
					(sum, ch) => sum + (size[ch] >= 2 ? shares[seat]![ch] * sharePrice(state.options, ch, size[ch]) : 0),
					0
				)
		);
	const setShares = (seat: number, chain: ChainId, value: number) => {
		shares[seat]![chain] = value;
		const s = seats[seat]!.stock[chain];
		s.peak = Math.max(s.peak, value);
	};
	const grow = (chain: ChainId, value: number) => {
		size[chain] = value;
		chainOf(chain).peak = Math.max(chainOf(chain).peak, value);
	};
	const closeFounding = (chain: ChainId) => {
		const founding = chainOf(chain).foundings.at(-1);
		if (founding && founding.founderAtEnd === undefined) {
			founding.founderAtEnd = shares[founding.seat]![chain];
		}
	};

	for (const entry of state.log) {
		switch (entry.type) {
			case "turn":
				timeline.push({ turn, worth: worth() });
				turn += 1;
				break;
			case "founded":
				grow(entry.chain, entry.size);
				chainOf(entry.chain).foundings.push({
					seat: entry.seat,
					turn,
					founderAtEnd: undefined,
				});
				if (entry.bonus) {
					setShares(entry.seat, entry.chain, shares[entry.seat]![entry.chain] + 1);
					seats[entry.seat]!.stock[entry.chain].founded += 1;
					seats[entry.seat]!.founderShareValue += sharePrice(state.options, entry.chain, entry.size);
				}
				if (entry.cash) {
					// rules.md §17.1: Lloyd's founding bonus in cash, shown with the bonuses.
					seats[entry.seat]!.bonusFirst[entry.chain] += entry.cash;
					cash[entry.seat]! += entry.cash;
				}
				break;
			case "dealt":
				// rules.md §17.3: the 1962 opening deal counts as free shares.
				entry.shares.forEach((held, seat) => {
					for (const chain of CHAIN_IDS) {
						if (held[chain] > 0) {
							setShares(seat, chain, shares[seat]![chain] + held[chain]);
							seats[seat]!.stock[chain].founded += held[chain];
						}
					}
				});
				break;
			case "grew":
				grow(entry.chain, entry.size);
				break;
			case "merger":
				current = {
					turn,
					seat: entry.seat,
					byBank: entry.byBank === true,
					tile: tileLabel(entry.tile, gridOf(state.board)),
					sizes: entry.sizes,
					survivor: CHAIN_IDS[0]!,
					settlements: [],
				};
				mergers.push(current);
				break;
			case "mergerPlan":
				if (current) {
					current.survivor = entry.survivor;
				}
				break;
			case "bonuses": {
				const holdings = shares.map((s) => s[entry.chain]);
				const all = entry.bank ? [...holdings, entry.bank.shares] : holdings;
				const amounts = bonusAmounts(state.options, entry.chain, entry.size);
				const places = placesFor(all, amounts.length);
				settlement = {
					chain: entry.chain,
					turn,
					size: entry.size,
					end: ended,
					holdings,
					...(entry.bank ? { bank: entry.bank.shares, bankAmount: entry.bank.amount } : {}),
					payouts: entry.payouts.map((p) => ({ ...p, place: places[p.seat]! })),
					disposals: [],
				};
				(ended ? endSettlements : (current?.settlements ?? [])).push(settlement);
				holdings.forEach((_, seat) => {
					const s = seats[seat]!;
					const place = places[seat]!;
					s.places[place] += 1;
					const amount = entry.payouts.find((p) => p.seat === seat)?.amount ?? 0;
					const rank = PLACES.findIndex((names) => (names as readonly Place[]).includes(place));
					if (rank >= 0) {
						[s.bonusFirst, s.bonusSecond, s.bonusThird][rank]![entry.chain] += amount;
					}
					if (place === PLACES[rank]?.[1]) {
						s.tieLoss += Math.max(0, amounts[rank]! - amount);
					}
					const round = Math.floor(Math.max(0, turn - 1) / n);
					s.bonusByRound[round] = (s.bonusByRound[round] ?? 0) + amount;
					cash[seat]! += amount;
				});
				const paid = entry.payouts.reduce((sum, p) => sum + p.amount, 0);
				if (ended) {
					chainOf(entry.chain).endBonus += paid;
				} else {
					chainOf(entry.chain).midBonus += paid;
				}
				break;
			}
			case "disposed": {
				const s = seats[entry.seat]!.stock[entry.chain];
				s.sold += entry.sold;
				s.tradedOut += entry.traded;
				s.heldThrough += entry.held;
				seats[entry.seat]!.mergerSales += entry.proceeds;
				cash[entry.seat]! += entry.proceeds;
				setShares(entry.seat, entry.chain, entry.held);
				if (current) {
					const survivor = current.survivor;
					seats[entry.seat]!.stock[survivor].tradedIn += entry.traded / 2;
					setShares(entry.seat, survivor, shares[entry.seat]![survivor] + entry.traded / 2);
				}
				settlement?.disposals.push({
					seat: entry.seat,
					sold: entry.sold,
					traded: entry.traded,
					held: entry.held,
				});
				break;
			}
			case "merged":
				if (current) {
					for (const { chain } of current.settlements) {
						closeFounding(chain);
						chainOf(chain).absorbed += 1;
						size[chain] = 0;
					}
					if (!current.byBank) {
						const trigger = seats[current.seat]!;
						trigger.triggered += 1;
						const paid = new Set(current.settlements.flatMap((x) => x.payouts.map((p) => p.seat)));
						if (paid.size > 0 && !paid.has(current.seat)) {
							trigger.triggeredOnlyRivals += 1;
						}
					}
				}
				grow(entry.survivor, entry.size);
				current = undefined;
				settlement = undefined;
				break;
			case "swapped": {
				const s = seats[entry.seat]!;
				s.swapNet -= entry.cost;
				cash[entry.seat]! -= entry.cost;
				s.stock[entry.from].swappedOut += entry.count;
				s.stock[entry.to].swappedIn += entry.count;
				setShares(entry.seat, entry.from, shares[entry.seat]![entry.from] - entry.count);
				setShares(entry.seat, entry.to, shares[entry.seat]![entry.to] + entry.count);
				break;
			}
			case "soldStock": {
				const s = seats[entry.seat]!;
				s.turnSales += entry.proceeds;
				cash[entry.seat]! += entry.proceeds;
				s.stock[entry.chain].sold += entry.count;
				setShares(entry.seat, entry.chain, shares[entry.seat]![entry.chain] - entry.count);
				break;
			}
			case "bought":
				seats[entry.seat]!.buys += entry.cost + (entry.gaveValue ?? 0);
				seats[entry.seat]!.swapNet += entry.gaveValue ?? 0;
				cash[entry.seat]! -= entry.cost;
				for (const [chain, count] of Object.entries(entry.gave ?? {}) as [ChainId, number][]) {
					seats[entry.seat]!.stock[chain].swappedOut += count;
					setShares(entry.seat, chain, shares[entry.seat]![chain] - count);
				}
				for (const chain of CHAIN_IDS) {
					const count = entry.shares[chain] ?? 0;
					if (count > 0) {
						seats[entry.seat]!.stock[chain].bought += count;
						setShares(entry.seat, chain, shares[entry.seat]![chain] + count);
					}
				}
				break;
			case "gameEnd":
				ended = true;
				for (const chain of CHAIN_IDS) {
					if (size[chain] >= 2) {
						chainOf(chain).finalSize = size[chain];
						closeFounding(chain);
					}
				}
				timeline.push({ turn, worth: worth() });
				break;
			case "finalSale":
				seats[entry.seat]!.finalSales[entry.chain] += entry.proceeds;
				seats[entry.seat]!.stock[entry.chain].final += entry.shares;
				cash[entry.seat]! += entry.proceeds;
				shares[entry.seat]![entry.chain] = 0;
				break;
			default:
				break;
		}
	}
	timeline.push({ turn, worth: cash.slice() });

	seats.forEach((s, seat) => {
		s.final = state.seats[seat]!.cash;
	});
	return {
		seats,
		mergers,
		endSettlements,
		chains: chains.filter((c) => c.foundings.length > 0),
		timeline,
		mergerTurns: mergers.map((m) => m.turn),
		turns: turn,
		bonusPlaces: bonusAmounts(state.options, CHAIN_IDS[0]!, 2).length,
		balanced: cash.every((c, seat) => c === state.seats[seat]!.cash),
	};
}
