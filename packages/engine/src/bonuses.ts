function roundUpToHundred(amount: number): number {
	return Math.ceil(amount / 100) * 100;
}

/**
 * rules.md §10 and §17.2: stockholder bonuses for one chain. `holdings[i]` is holder i's share
 * count and `amounts` the bonus for each place, best first; the result gives each holder's
 * payout. Holders tied for a place share it and every place they jointly occupy, so a tie for
 * first takes the first and second bonuses. A sole holder takes `sole` (soleBonus), by default
 * the first and last bonus (both, with two places). Holders with no shares never receive anything; split amounts round up to
 * the next $100.
 */
export function computeBonuses(
	holdings: number[],
	amounts: readonly number[],
	sole = amounts[0]! + amounts[amounts.length - 1]!
): number[] {
	const payouts = holdings.map(() => 0);
	const holders = holdings.filter((n) => n > 0).length;
	if (holders === 0) {
		return payouts;
	}
	if (holders === 1) {
		payouts[holdings.findIndex((n) => n > 0)] = sole;
		return payouts;
	}
	const counts = [...new Set(holdings.filter((n) => n > 0))].sort((a, b) => b - a);
	let place = 0;
	for (const count of counts) {
		if (place >= amounts.length) {
			break;
		}
		const tied = holdings.flatMap((n, i) => (n === count ? [i] : []));
		const pool = amounts.slice(place, place + tied.length).reduce((a, b) => a + b, 0);
		const share = roundUpToHundred(pool / tied.length);
		for (const i of tied) {
			payouts[i] = share;
		}
		place += tied.length;
	}
	return payouts;
}
