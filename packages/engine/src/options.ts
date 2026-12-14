import { HAND_SIZE, MAX_BUY, TWO_TILE_HAND_SIZE } from "./config.js";
import { EDITIONS, gridFor, type Edition } from "./rules.js";
import { GRIDS } from "./tiles.js";

/** rules.md §15, after normalisation against the player count. */
export interface GameOptions {
	/** rules.md §17: the rule edition. Omitted for the classic game, so older games replay. */
	edition?: Exclude<Edition, "classic">;
	/** rules.md §15: a smaller or larger board than the classic 12×9. Omitted for classic. */
	boardSize?: "small" | "large";
	/**
	 * rules.md §8: set in large-board games created since the 51+ price bracket, which also end
	 * at 51. Large-board games logged before lack it, keeping 41+ as the top bracket and the end at 50.
	 */
	bracket51?: true;
	/** rules.md §10.1: a third bonus of 2.5× the share price (house rule). Omitted when off. */
	tertiaryBonus?: true;
	/** Full public holdings (rules.md §13), also the highest holdingsVisibility level. */
	publicHoldings: boolean;
	/**
	 * Only the intermediate levels are stored: private and public remain publicHoldings
	 * false/true, preserving the init log of games created before this option.
	 */
	holdingsVisibility?: "cash" | "cashAndShareCount";
	teamPlay: boolean;
	twoPlayerMode: "bank" | "fourHands";
	autoEnd: boolean;
	endSize: number;
	/** Omitted when off, preserving the init log of games created before this variant. */
	stockSwap?: 3 | 5 | 7 | "unlimited";
	/** Omitted at the standard limit of 3, preserving historical init logs. */
	sharesPerTurn?: 4 | 5;
	/** Omitted when off, like stockSwap. */
	twoTiles?: true;
	/** rules.md §9.2: shares may be sold back to the bank before buying (house rule). Omitted when off. */
	stockSale?: true;
	/** Omitted at the legacy size (6, or 8 with twoTiles), so games created before it replay. */
	handSize?: 6 | 8 | 10 | 12;
	/**
	 * Set with twoTiles in games created under the relaxed founding/merger limits (rules.md
	 * §4.1). Two-tile games logged before them lack it and keep the original limits.
	 */
	twoTilesRelaxed?: true;
	/**
	 * Set with twoTiles in games created since dead tiles are replaced only at the end of the
	 * turn (rules.md §4.1). Two-tile games logged before lack it and also replace them at the
	 * start of the turn, also when replayed.
	 */
	twoTilesEndDraw?: true;
	/** Omitted when off, like stockSwap. */
	limitedLog?: true;
	/**
	 * rules.md §5.3: set in games created since drawn dead tiles are replaced at once. Games
	 * logged before lack it and keep replacing dead tiles only once per turn, also when replayed.
	 */
	deadDrawsReplaced?: true;
	/** rules.md §7.2: the mergermaker orders the defunct chains freely (house rule). Omitted when off. */
	freeMergerOrder?: true;
	/** rules.md §7.2: stock disposal goes largest holding first (house rule). Omitted at turn order. */
	disposalOrder?: "shares";
}

export interface IgnoredOption {
	option: string;
	value: unknown;
	reason: string;
}

export const DEFAULT_OPTIONS: GameOptions = {
	publicHoldings: false,
	teamPlay: false,
	twoPlayerMode: "bank",
	autoEnd: false,
	endSize: GRIDS.classic.end,
	deadDrawsReplaced: true,
};

const END_SIZES = [41, 31];
/** rules.md §11.1: large boards with the 51+ bracket end at 51 by default and may also end at 41 or 31. */
const LARGE_END = 51;
/** The large board's shorter endings. Their own item names let the setup form switch to 51 when
 * the large board is chosen (the classic "41" item is then unavailable), and leave plain "41" and
 * "31", which large-board games ignored when the 51+ bracket arrived, replaying unchanged. */
const LARGE_ENDS: Record<string, number> = { large41: 41, large31: 31 };
const HAND_SIZES = [6, 8, 10, 12, "6", "8", "10", "12"];

/** The optionIgnored reason when Lloyd's overrides a holdings level. */
const LLOYDS_SECRET = "Lloyd's keeps holdings secret";

/** The optionIgnored reason when the legacy checkbox already makes holdings public. */
export const PUBLIC_HOLDINGS_OVERRIDE = "publicHoldings makes all holdings public";

/** rules.md §13: how much of other players' holdings everyone sees, from least to most. */
export const HOLDINGS_VISIBILITY = ["private", "cash", "cashAndShareCount", "public"] as const;
export type HoldingsVisibility = (typeof HOLDINGS_VISIBILITY)[number];

/** The holdings level during play; everything becomes public when the game ends. */
export function holdingsVisibility(options: GameOptions): HoldingsVisibility {
	return options.publicHoldings ? "public" : (options.holdingsVisibility ?? "private");
}

/** Whether exact cash is public, so decisions that depend only on cash may reveal it. */
export function cashIsPublic(options: GameOptions): boolean {
	return holdingsVisibility(options) !== "private";
}

/**
 * Reads the creator's options defensively. BGS omits unticked checkboxes and always sends
 * selects (as strings), so a missing checkbox means false. Options are never rejected
 * (rules.md §3.5/§15): anything that does not apply, or has an unknown value, is ignored
 * and reported so the log can say so. Replay passes the options `recorded` in the game's
 * init log, so games created under an earlier rule revision rebuild with that revision.
 */
export function normalizeOptions(
	players: number,
	raw: Record<string, unknown>,
	recorded?: Partial<GameOptions>
): { options: GameOptions; ignored: IgnoredOption[] } {
	const options: GameOptions = { ...DEFAULT_OPTIONS };
	const ignored: IgnoredOption[] = [];
	if (recorded !== undefined && recorded.deadDrawsReplaced !== true) {
		delete options.deadDrawsReplaced;
	}

	if (EDITIONS.includes(raw.edition as Edition)) {
		if (raw.edition !== "classic") {
			options.edition = raw.edition as GameOptions["edition"];
		}
	} else if (raw.edition !== undefined) {
		ignored.push({ option: "edition", value: raw.edition, reason: "unknown value" });
	}
	const edition = options.edition;
	if (raw.boardSize === "small" || raw.boardSize === "large") {
		if (edition === "2016") {
			ignored.push({ option: "boardSize", value: raw.boardSize, reason: "the 2016 edition uses its own 10×10 board" });
		} else {
			options.boardSize = raw.boardSize;
		}
	} else if (raw.boardSize !== undefined && raw.boardSize !== "classic") {
		ignored.push({ option: "boardSize", value: raw.boardSize, reason: "unknown value" });
	}
	if (options.boardSize === "large" && (recorded === undefined || recorded.bracket51 === true)) {
		options.bracket51 = true;
	}
	options.endSize = options.bracket51 ? LARGE_END : gridFor(options).end;

	// The legacy publicHoldings checkbox always means full public holdings and wins over the
	// holdingsVisibility select. Only an intermediate level it overrides is reported: the
	// select's default "private" is always sent.
	let visibility: HoldingsVisibility = "private";
	if (HOLDINGS_VISIBILITY.includes(raw.holdingsVisibility as HoldingsVisibility)) {
		visibility = raw.holdingsVisibility as HoldingsVisibility;
	} else if (raw.holdingsVisibility !== undefined) {
		ignored.push({ option: "holdingsVisibility", value: raw.holdingsVisibility, reason: "unknown value" });
	}
	if (raw.publicHoldings === true) {
		if (visibility === "cash" || visibility === "cashAndShareCount") {
			ignored.push({ option: "holdingsVisibility", value: visibility, reason: PUBLIC_HOLDINGS_OVERRIDE });
		}
		visibility = "public";
	}
	if (edition === "lloyds" && visibility !== "private") {
		ignored.push({ option: "holdingsVisibility", value: visibility, reason: LLOYDS_SECRET });
		visibility = "private";
	}
	options.publicHoldings = visibility === "public";
	if (visibility === "cash" || visibility === "cashAndShareCount") {
		options.holdingsVisibility = visibility;
	}
	// rules.md §17: 1962 ends by itself when a condition holds; Lloyd's when the tiles run out.
	options.autoEnd = edition === "1962" || (raw.autoEnd === true && edition !== "lloyds");
	if (raw.autoEnd === true && edition === "lloyds") {
		ignored.push({ option: "autoEnd", value: true, reason: "a Lloyd's game ends when the tiles run out" });
	}

	if (raw.teamPlay === true) {
		if (players === 4) {
			options.teamPlay = true;
		} else {
			ignored.push({ option: "teamPlay", value: true, reason: "only applies with exactly 4 players" });
		}
	}

	if (raw.twoPlayerMode === "fourHands") {
		if (players === 2) {
			options.twoPlayerMode = "fourHands";
		} else {
			ignored.push({ option: "twoPlayerMode", value: "fourHands", reason: "only applies with exactly 2 players" });
		}
	} else if (raw.twoPlayerMode !== undefined && raw.twoPlayerMode !== "bank") {
		ignored.push({ option: "twoPlayerMode", value: raw.twoPlayerMode, reason: "unknown value" });
	}

	if (raw.endSize !== undefined) {
		const key = String(raw.endSize);
		const large = Object.hasOwn(LARGE_ENDS, key) ? LARGE_ENDS[key] : undefined;
		const size = Number(raw.endSize);
		if (large !== undefined || size === LARGE_END) {
			if (!options.bracket51) {
				ignored.push({ option: "endSize", value: raw.endSize, reason: "only applies to the large board" });
			} else if (large !== undefined) {
				options.endSize = large;
			}
		} else if (END_SIZES.includes(size) && options.endSize === GRIDS.classic.end) {
			options.endSize = size;
		} else if (END_SIZES.includes(size)) {
			if (size !== GRIDS.classic.end) {
				ignored.push({ option: "endSize", value: raw.endSize, reason: "only applies to the classic board" });
			}
		} else {
			ignored.push({ option: "endSize", value: raw.endSize, reason: "unknown value" });
		}
	}

	if (edition === "lloyds") {
		for (const option of ["stockSwap", "stockSale"] as const) {
			if (raw[option] !== undefined && raw[option] !== "off" && raw[option] !== false) {
				ignored.push({ option, value: raw[option], reason: "Lloyd's has its own trading rule" });
			}
		}
	} else if (raw.stockSwap === "unlimited") {
		options.stockSwap = "unlimited";
	} else if (raw.stockSwap !== undefined && raw.stockSwap !== "off") {
		if ([3, 5, 7, "3", "5", "7"].includes(raw.stockSwap as number | string)) {
			options.stockSwap = Number(raw.stockSwap) as 3 | 5 | 7;
		} else {
			ignored.push({ option: "stockSwap", value: raw.stockSwap, reason: "unknown value" });
		}
	}

	if (raw.stockSale === true && edition !== "lloyds") {
		options.stockSale = true;
	}

	if (raw.tertiaryBonus === true) {
		if (edition === "2016") {
			ignored.push({ option: "tertiaryBonus", value: true, reason: "the 2016 edition has its own three bonuses" });
		} else {
			options.tertiaryBonus = true;
		}
	}

	if (raw.sharesPerTurn !== undefined) {
		if (edition === "1962" && [4, 5, "4", "5"].includes(raw.sharesPerTurn as number | string)) {
			ignored.push({
				option: "sharesPerTurn",
				value: raw.sharesPerTurn,
				reason: "the 1962 edition sells one share per turn",
			});
		} else if ([4, 5, "4", "5"].includes(raw.sharesPerTurn as number | string)) {
			options.sharesPerTurn = Number(raw.sharesPerTurn) as 4 | 5;
		} else if (raw.sharesPerTurn !== 3 && raw.sharesPerTurn !== "3") {
			ignored.push({ option: "sharesPerTurn", value: raw.sharesPerTurn, reason: "unknown value" });
		}
	}

	if (raw.twoTiles === true) {
		options.twoTiles = true;
		if (recorded === undefined || recorded.twoTilesRelaxed === true) {
			options.twoTilesRelaxed = true;
		}
		if (recorded === undefined || recorded.twoTilesEndDraw === true) {
			options.twoTilesEndDraw = true;
		}
	}
	if (raw.handSize !== undefined) {
		if (HAND_SIZES.includes(raw.handSize as number | string)) {
			const size = Number(raw.handSize) as 6 | 8 | 10 | 12;
			if (size !== legacyHandSize(options)) {
				options.handSize = size;
			}
		} else {
			ignored.push({ option: "handSize", value: raw.handSize, reason: "unknown value" });
		}
	}
	if (raw.limitedLog === true) {
		options.limitedLog = true;
	}
	if (raw.freeMergerOrder === true) {
		options.freeMergerOrder = true;
	}
	if (edition === "lloyds") {
		// rules.md §17.1: the largest holder decides first.
		options.disposalOrder = "shares";
	} else if (raw.disposalOrder === "shares") {
		options.disposalOrder = "shares";
	} else if (raw.disposalOrder !== undefined && raw.disposalOrder !== "turn") {
		ignored.push({ option: "disposalOrder", value: raw.disposalOrder, reason: "unknown value" });
	}

	return { options, ignored };
}

/** Total purchases across all chains, independent of stock swaps and tile placements. */
export function sharePurchaseLimit(options: GameOptions): number {
	return options.edition === "1962" ? 1 : (options.sharesPerTurn ?? MAX_BUY);
}

/** Games created before the handSize option hold 6 tiles, or 8 with twoTiles. */
function legacyHandSize(options: GameOptions): number {
	return options.twoTiles ? TWO_TILE_HAND_SIZE : HAND_SIZE;
}

/** rules.md §15 handSize: the number of tiles each seat draws up to. */
export function handSize(options: GameOptions): number {
	return options.handSize ?? legacyHandSize(options);
}

/** Internal seats per real player: fourHands gives each of the 2 players two seats. */
export function seatOwners(players: number, options: GameOptions): number[] {
	if (players === 2 && options.twoPlayerMode === "fourHands") {
		// rules.md §15: player A has seats 1 and 3, player B seats 2 and 4.
		return [0, 1, 0, 1];
	}
	return Array.from({ length: players }, (_, seat) => seat);
}
