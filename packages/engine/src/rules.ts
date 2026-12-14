import { CHAIN_IDS, SHARES_PER_CHAIN, type ChainId } from "./config.js";
import type { GameOptions } from "./options.js";
import { GRIDS, type Grid } from "./tiles.js";

/** rules.md §17: the rule editions a game can follow. Classic is the default. */
export const EDITIONS = ["classic", "lloyds", "2016", "1962"] as const;
export type Edition = (typeof EDITIONS)[number];

/** The options that decide the edition-dependent rules, so helpers accept any options object. */
export type RuleOptions = Pick<GameOptions, "edition" | "bracket51" | "tertiaryBonus">;

export function editionOf(options: RuleOptions): Edition {
	return options.edition ?? "classic";
}

/** rules.md §17.3: 1962 stock certificates per chain, and the 60 dealt out at setup. */
export const SHARES_1962: Record<ChainId, number> = {
	continental: 22,
	tower: 24,
	luxor: 26,
	american: 29,
	worldwide: 31,
	imperial: 33,
	festival: 35,
};
export const DEALT_1962: Record<ChainId, number> = {
	continental: 8,
	tower: 8,
	luxor: 8,
	american: 9,
	worldwide: 9,
	imperial: 9,
	festival: 9,
};

/** Stock certificates of `chain` in the game (bank plus every holder). */
export function sharesPerChain(options: RuleOptions, chain: ChainId): number {
	switch (editionOf(options)) {
		case "2016":
			return 24;
		case "1962":
			return SHARES_1962[chain];
		default:
			return SHARES_PER_CHAIN;
	}
}

export function shareTotals(options: RuleOptions): Record<ChainId, number> {
	return Object.fromEntries(CHAIN_IDS.map((chain) => [chain, sharesPerChain(options, chain)])) as Record<
		ChainId,
		number
	>;
}

/** The board a game is played on: 2016 always uses its 10×10 board (rules.md §17.2). */
export function gridFor(options: Pick<GameOptions, "edition" | "boardSize">): Grid {
	if (options.edition === "2016") {
		return GRIDS.square;
	}
	return options.boardSize ? GRIDS[options.boardSize] : GRIDS.classic;
}
