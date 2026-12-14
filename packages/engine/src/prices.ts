import { chainTier, type ChainId, type Tier } from "./config.js";
import { editionOf, type RuleOptions } from "./rules.js";

const TIER_OFFSET: Record<Tier, number> = { minor: 0, medium: 100, major: 200 };

// rules.md §8: price of a minor-tier chain by size; medium adds $100, major adds $200. With
// `bracket51` (large boards) chains of 51 or more cost $100 more than at 41-50.
function minorPrice(size: number, bracket51 = false): number {
	if (size <= 5) {
		return size * 100;
	}
	if (size <= 10) {
		return 600;
	}
	if (size <= 40) {
		return 700 + Math.floor((size - 11) / 10) * 100;
	}
	return bracket51 && size >= 51 ? 1100 : 1000;
}

// rules.md §17.2: the 2016 brackets are 6-7, 8-17, 18-27, 28-37 and 38 or more.
function minorPrice2016(size: number): number {
	if (size <= 5) {
		return size * 100;
	}
	if (size <= 7) {
		return 600;
	}
	if (size <= 37) {
		return 700 + Math.floor((size - 8) / 10) * 100;
	}
	return 1000;
}

export function sharePrice(options: RuleOptions, chain: ChainId, size: number): number {
	if (!Number.isInteger(size) || size < 2) {
		throw new Error(`A chain has at least 2 tiles, got ${size}`);
	}
	switch (editionOf(options)) {
		case "2016":
			return minorPrice2016(size) + TIER_OFFSET[chainTier(chain)];
		case "1962":
			// rules.md §17.3: every chain is priced alike.
			return minorPrice(size, options.bracket51);
		default:
			return minorPrice(size, options.bracket51) + TIER_OFFSET[chainTier(chain)];
	}
}

/**
 * rules.md §10 and §17.2: the stockholder bonuses in order of place. Two places pay 10× and
 * 5× the share price; 2016 pays three, 10×, 7.5× (rounded up to $100) and 5×; tertiaryBonus
 * adds a third of 2.5× (rounded to the nearest $100, so $50 rounds up).
 */
export function bonusAmounts(options: RuleOptions, chain: ChainId, size: number): number[] {
	const price = sharePrice(options, chain, size);
	if (editionOf(options) === "2016") {
		return [price * 10, Math.ceil((price * 7.5) / 100) * 100, price * 5];
	}
	return options.tertiaryBonus
		? [price * 10, price * 5, Math.round((price * 2.5) / 100) * 100]
		: [price * 10, price * 5];
}

/**
 * rules.md §10.1 and §17.2: what a sole holder receives. They take the first and second
 * bonuses, except in 2016, where they take the first and third.
 */
export function soleBonus(options: RuleOptions, amounts: readonly number[]): number {
	return amounts[0]! + amounts[editionOf(options) === "2016" ? 2 : 1]!;
}
