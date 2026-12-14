import type { GameState, LogEntry } from "./types.js";
import { rememberedLog, viewFor } from "./view.js";

/*
 * Bots' memory of the public log (rules.md §13 limitedLog). A human opponent remembers trades that
 * have scrolled out of a limited log, so bots do too, imperfectly: each holdings event older than
 * the shared window is recalled with a chance that falls with every round since, at a rate that
 * differs between bots. Large trades stay memorable for longer. Recall depends only on the bot's
 * name and the entry's place in the log, so a forgotten entry stays forgotten and moves repeat.
 * Only entries the player saw when they happened are restored; secrets stay masked.
 */

/** The chance an entry survives each further round, from the sharpest memory to the vaguest. */
export const RECALL = [0.97, 0.9, 0.8, 0.65] as const;

/** Entries that change holdings or cash, which are all the bot's estimate reads. */
export const MEMORABLE = new Set<LogEntry["type"]>([
	"founded",
	"mergerPlan",
	"bonuses",
	"disposed",
	"swapped",
	"soldStock",
	"bought",
]);

function hash(text: string): number {
	let h = 2166136261;
	for (let i = 0; i < text.length; i++) {
		h = Math.imul(h ^ text.charCodeAt(i), 16777619);
	}
	// Final avalanche so neighbouring inputs give unrelated values.
	h ^= h >>> 16;
	h = Math.imul(h, 0x45d9f3b);
	h ^= h >>> 16;
	return h >>> 0;
}

/** The bot's memory, by its name: an index into RECALL. */
export function memoryOf(name: string): number {
	return hash(`memory|${name}`) % RECALL.length;
}

/** How many shares an entry moves; mergers and large trades are easier to remember. */
function weight(entry: LogEntry): number {
	switch (entry.type) {
		case "swapped":
		case "soldStock":
			return entry.count;
		case "disposed":
			return entry.sold + entry.traded;
		case "bought":
			return Object.values(entry.shares).reduce((sum, count) => sum + (count ?? 0), 0);
		case "mergerPlan":
		case "bonuses":
			return 4;
		default:
			return 0;
	}
}

/**
 * `player`'s view, with the older holdings events it still remembers put back in place of the
 * limited log's placeholders. Without limitedLog this is exactly viewFor.
 */
export function botView(state: GameState, player: number): GameState {
	const view = viewFor(state, player);
	if (!view.log.some((entry) => entry.type === "hidden")) {
		return view;
	}
	const seat = state.seatOwner.indexOf(player);
	const name = state.seats[seat]?.name || `seat ${seat}`;
	const recall = RECALL[memoryOf(name)]!;
	const full = rememberedLog(state, player);
	let turns = 0;
	for (let index = full.length - 1; index >= 0; index--) {
		const entry = full[index]!;
		if (entry.type === "turn") {
			turns += 1;
		}
		if (view.log[index]!.type !== "hidden" || !MEMORABLE.has(entry.type)) {
			continue;
		}
		const rounds = turns / state.seats.length / (weight(entry) >= 4 ? 2 : 1);
		if (hash(`${name}|${index}`) / 2 ** 32 < recall ** rounds) {
			view.log[index] = entry;
		}
	}
	return view;
}
