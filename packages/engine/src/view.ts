import { CHAIN_IDS } from "./config.js";
import { visibleLog } from "./limited-log.js";
import { settled } from "./lifecycle.js";
import { holdingsVisibility, sharePurchaseLimit, type HoldingsVisibility } from "./options.js";
import type { GameState, LogEntry, Shares } from "./types.js";

/** Value sent in place of anything the viewer may not see. */
export const HIDDEN = -1;

const HIDDEN_SHARES = Object.fromEntries(CHAIN_IDS.map((chain) => [chain, HIDDEN])) as Shares;

/** The internal seats a real player controls (two in fourHands); none for a spectator. */
export function seatsOf(state: GameState, player: number | undefined): number[] {
	return state.seatOwner.flatMap((owner, seat) => (owner === player ? [seat] : []));
}

/** The holdings level everyone sees now: all of them once the game has settled. */
export function visibilityNow(state: GameState): HoldingsVisibility {
	return settled(state) ? "public" : holdingsVisibility(state.options);
}

/**
 * rules.md §13: another seat's cash and shares as shown at `level`. Below public, the
 * per-chain holdings are hidden; cashAndShareCount adds their total as `shareCount`.
 */
export function maskHoldings(
	holdings: { cash: number; shares: Shares },
	level: HoldingsVisibility
): { cash: number; shares: Shares; shareCount?: number } {
	if (level === "public") {
		return { cash: holdings.cash, shares: { ...holdings.shares } };
	}
	return {
		cash: level === "private" ? HIDDEN : holdings.cash,
		shares: { ...HIDDEN_SHARES },
		...(level === "cashAndShareCount"
			? { shareCount: Object.values(holdings.shares).reduce((sum, count) => sum + count, 0) }
			: {}),
	};
}

/**
 * rules.md §13: the state as `player` may see it (undefined for a spectator). Hidden numbers
 * are replaced by HIDDEN so the shape stays the same. Hands and the pool order are always
 * private; other seats' cash and holdings are shown as far as the holdings level allows
 * (maskHoldings), and fully once the game has settled. With limitedLog, older log entries are
 * replaced. The seed is removed because it determines the pool order.
 */
export function viewFor(state: GameState, player: number | undefined): GameState {
	const own = seatsOf(state, player);
	const level = visibilityNow(state);
	return {
		...structuredClone(state),
		seed: "",
		rngCounter: 0,
		pool: state.pool.map(() => HIDDEN),
		log: visibleLog(state).map((entry) => maskEntry(state, entry, own, level)),
		bank: maskBank(state, state.bank),
		seats: state.seats.map((seat, index) => {
			if (own.includes(index)) {
				return structuredClone(seat);
			}
			return {
				...structuredClone(seat),
				hand: seat.hand.map(() => HIDDEN),
				...maskHoldings(seat, level),
			};
		}),
	};
}

/** Lloyd's keeps purchases and the bank's stock secret until a settled finish (rules.md §17.1). */
function lloydsSecret(state: GameState): boolean {
	return state.options.edition === "lloyds" && !settled(state);
}

/**
 * rules.md §17.1: in a Lloyd's game nobody is told the bank's stock. Each count is shown only
 * up to the purchase limit, which is all a buyer needs to know which purchases are possible.
 */
export function maskBank(state: GameState, bank: Shares): Shares {
	if (!lloydsSecret(state)) {
		return { ...bank };
	}
	const limit = sharePurchaseLimit(state.options);
	return Object.fromEntries(CHAIN_IDS.map((chain) => [chain, Math.min(bank[chain], limit)])) as Shares;
}

/**
 * The whole log as `player` saw each entry when it happened, ignoring limitedLog: what a player
 * with perfect memory would know. Secrets stay masked as in viewFor.
 */
export function rememberedLog(state: GameState, player: number | undefined): LogEntry[] {
	const own = seatsOf(state, player);
	const level = visibilityNow(state);
	return state.log.map((entry) => maskEntry(state, structuredClone(entry), own, level));
}

/** Log entries that would reveal hidden holdings: the 1962 deal and Lloyd's purchases. */
function maskEntry(state: GameState, entry: LogEntry, own: number[], level: HoldingsVisibility): LogEntry {
	if (entry.type === "dealt" && level !== "public") {
		return {
			...structuredClone(entry),
			shares: entry.shares.map((shares, seat) => (own.includes(seat) ? { ...shares } : { ...HIDDEN_SHARES })),
		};
	}
	if (entry.type === "bought" && lloydsSecret(state) && !own.includes(entry.seat)) {
		return { type: "bought", seat: entry.seat, shares: {}, cost: HIDDEN, hidden: true };
	}
	if (entry.type === "move" && entry.move.type === "buy" && lloydsSecret(state) && !own.includes(entry.seat)) {
		return { ...entry, move: { type: "buy", shares: {} } };
	}
	return entry;
}
