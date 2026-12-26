import type { AchievementManifest, SeatAchievements } from "@boardgamers/protocol/engine";
import { playerRankings } from "./scoring.js";
import type { GameState } from "./types.js";

/** Stable game-local IDs. Never repurpose an ID; definition changes require a revision bump. */
export function achievementDefinitions(): AchievementManifest {
	const definitions: [string, string, string, string][] = [
		["win", "Hotel magnate", "Win a completed game, including a shared victory.", "WIN"],
		...[2, 3, 4, 5, 6].map((n): [string, string, string, string] => [
			`win-${n}-players`,
			`${n}-player victor`,
			`Win a completed ${n}-player game, including a shared victory.`,
			"WIN",
		]),
		["team-win", "Partners in profit", "Win a completed team game, including a shared victory.", "DEAL"],
		["four-hands-win", "Two portfolios", "Win a completed four-hands game, including a shared victory.", "WIN"],
		["win-1962", "1962 victor", "Win a completed game under the 1962 rules, including a shared victory.", "WIN"],
		["win-lloyds", "Lloyd's victor", "Win a completed game under Lloyd's rules, including a shared victory.", "WIN"],
		["win-2016", "2016 victor", "Win a completed game under the 2016 rules, including a shared victory.", "WIN"],
		[
			"win-large-board",
			"Big board victor",
			"Win a completed game on the large 14×10 board, including a shared victory.",
			"WIN",
		],
		[
			"found-three-chains",
			"Hotel developer",
			"Found three distinct hotel chains with one seat in a completed game.",
			"HOTL",
		],
		["refound-chain", "Grand reopening", "Found the same hotel chain twice with one seat in a completed game.", "HOTL"],
		[
			"make-merger",
			"Deal maker",
			"Place a tile that triggers a merger in a completed game (bank tiles excluded).",
			"DEAL",
		],
		[
			"three-chain-merger",
			"Big deal",
			"Place a tile merging at least three chains in a completed game (bank tiles excluded).",
			"DEAL",
		],
		[
			"four-chain-merger",
			"Mega deal",
			"Place a tile merging four chains in a completed game (bank tiles excluded).",
			"DEAL",
		],
		[
			"trade-six-shares",
			"Trade up",
			"Trade at least six defunct shares for survivor stock in one merger disposal in a completed game.",
			"SWAP",
		],
		[
			"ten-share-investor",
			"Major investor",
			"Sell at least ten shares of one chain from one seat at final scoring.",
			"10",
		],
		[
			"thirteen-share-investor",
			"Controlling interest",
			"Sell at least thirteen shares of one chain from one seat at final scoring.",
			"13",
		],
		[
			"three-chain-portfolio",
			"Diversified portfolio",
			"Sell shares of at least three distinct chains from one seat at final scoring.",
			"3",
		],
		[
			"luxury-investor",
			"Luxury investor",
			"Sell at least ten Imperial or ten Continental shares from one seat at final scoring.",
			"HOTL",
		],
		[
			"thirty-thousand",
			"Growing fortune",
			"Finish a completed game with at least $30,000 cash in one seat after final scoring.",
			"CASH",
		],
		[
			"fifty-thousand",
			"Hotel fortune",
			"Finish a completed game with at least $50,000 cash in one seat after final scoring.",
			"CASH",
		],
		[
			"seventy-thousand",
			"Hotel empire",
			"Finish a completed game with at least $70,000 cash in one seat after final scoring.",
			"CASH",
		],
		[
			"hundred-thousand",
			"Hotel dynasty",
			"Finish a completed game with at least $100,000 cash in one seat after final scoring.",
			"CASH",
		],
	];
	return {
		revision: 3,
		achievements: definitions.map(([id, name, description]) => ({
			id: id!,
			name: name!,
			description: description!,
			icon: { type: "asset", key: `achievement-${id}` },
		})),
	};
}

/** Pure projection of the complete serialized engine state, never a stripped/private view.
 * BGS owns account/bot eligibility and platform-only analysis/practice metadata. Cancelled
 * games have no settled result, so they never earn achievements, including after replay.
 */
export function achievements(data: GameState): SeatAchievements[] {
	if (
		!data.ended ||
		data.cancelled === true ||
		data.phase !== "ended" ||
		data.tentative ||
		data.seed.startsWith("acquire-tutorial-")
	) {
		return [];
	}
	// These are not native Acquire fields; fail closed if a host supplies explicit markers.
	const markers = data as GameState & Record<string, unknown>;
	if (["cancelled", "canceled", "analysis", "practice", "tutorial"].some((key) => markers[key] === true)) {
		return [];
	}
	if (data.log.at(-1)?.type !== "result" || !data.log.some((entry) => entry.type === "gameEnd")) {
		return [];
	}
	const ranks = playerRankings(data); // Includes team/four-hands rules and dropped-player demotion.
	const order = achievementDefinitions().achievements.map(({ id }) => id);
	return Array.from({ length: data.players }, (_, player) => {
		const seats = data.seats.flatMap((seat, index) =>
			data.seatOwner[index] === player && !seat.dropped ? [index] : []
		);
		const earned = new Set<string>();
		const win = seats.length > 0 && ranks[player] === 1;
		if (win) {
			earned.add("win");
			earned.add(`win-${data.players}-players`);
			if (data.options.teamPlay) {
				earned.add("team-win");
			}
			if (data.players === 2 && data.options.twoPlayerMode === "fourHands") {
				earned.add("four-hands-win");
			}
			if (data.options.edition) {
				earned.add(`win-${data.options.edition}`);
			}
			if (data.options.boardSize === "large") {
				earned.add("win-large-board");
			}
		}
		for (const seat of seats) {
			const founded = new Set<string>();
			let refounded = false;
			const sold = new Set<string>();
			for (const entry of data.log) {
				if (!("seat" in entry) || entry.seat !== seat) {
					continue;
				}
				if (entry.type === "founded") {
					refounded ||= founded.has(entry.chain);
					founded.add(entry.chain);
				}
				if (entry.type === "merger" && !entry.byBank) {
					earned.add("make-merger");
					if (Object.keys(entry.sizes).length >= 3) {
						earned.add("three-chain-merger");
					}
					if (Object.keys(entry.sizes).length >= 4) {
						earned.add("four-chain-merger");
					}
				}
				if (entry.type === "disposed" && entry.traded >= 6) {
					earned.add("trade-six-shares");
				}
				if (entry.type === "finalSale" && entry.shares > 0) {
					sold.add(entry.chain);
					if (entry.shares >= 10) {
						earned.add("ten-share-investor");
						if (entry.chain === "imperial" || entry.chain === "continental") {
							earned.add("luxury-investor");
						}
					}
					if (entry.shares >= 13) {
						earned.add("thirteen-share-investor");
					}
				}
			}
			if (founded.size >= 3) {
				earned.add("found-three-chains");
			}
			if (refounded) {
				earned.add("refound-chain");
			}
			if (sold.size >= 3) {
				earned.add("three-chain-portfolio");
			}
			if (data.seats[seat]!.cash >= 30000) {
				earned.add("thirty-thousand");
			}
			if (data.seats[seat]!.cash >= 50000) {
				earned.add("fifty-thousand");
			}
			if (data.seats[seat]!.cash >= 70000) {
				earned.add("seventy-thousand");
			}
			if (data.seats[seat]!.cash >= 100000) {
				earned.add("hundred-thousand");
			}
		}
		return { seat: player, earned: order.filter((id) => earned.has(id)), outcome: win ? "win" : "loss" };
	});
}
