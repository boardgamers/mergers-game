import { playBotTurn } from "./src/bot-turn.js";
import { mctsMove } from "./src/mcts.js";
import { applyTurnRequest, earnedTimeIncrements, isTurnRequest } from "./src/turn-draft.js";
import { visibleLog } from "./src/limited-log.js";
import { applyMove, currentSeat, dropPlayerSeats } from "./src/moves.js";
import { replayGame } from "./src/replay.js";
import { round } from "./src/round.js";
import { playerRankings, playerScores } from "./src/scoring.js";
import { initGame } from "./src/setup.js";
import { simpleLineAt } from "./src/simple.js";
import type { GameState, LogEntry } from "./src/types.js";
import { seatsOf, viewFor } from "./src/view.js";

export { achievementDefinitions, achievements } from "./src/achievements.js";

// The seed fixes the hidden tile order, so BGS must hash it before init (rules.md §13).
export const hashSeed = true;

// BGS addresses real players; the engine works in internal seats. They are the same except in
// fourHands, where each of the 2 players controls two seats (state.seatOwner).

export function init(
	players: number,
	_expansions: string[],
	options: Record<string, unknown>,
	seed: string,
	_creator?: number
): GameState {
	return initGame(players, options ?? {}, seed);
}

export function move(data: GameState, mv: unknown, player: number): GameState {
	if (isTurnRequest(mv)) {
		return applyTurnRequest(data, mv, player);
	}
	// Bare moves retain the existing protocol for older viewers and analyses.
	const seat = currentSeat(data);
	if (seat === undefined || data.seatOwner[seat] !== player) {
		throw new Error("It is not your turn");
	}
	// mv is untrusted JSON from the network; applyMove validates it before any mutation.
	return applyMove(data, mv, seat);
}

/**
 * BGS bot seats: plays `player`'s decisions until another player must act or the turn passes,
 * each chosen by the search bot from the player's own view, so hidden hands, holdings and draws
 * stay unused.
 */
export function moveAI(data: GameState, player: number): GameState {
	return playBotTurn(data, player, (view, owner) => mctsMove(view, owner));
}

export function ended(data: GameState): boolean {
	return data.ended;
}

export function cancelled(data: GameState): boolean {
	return data.cancelled === true;
}

export function scores(data: GameState): number[] {
	return playerScores(data);
}

export function rankings(data: GameState): number[] {
	return playerRankings(data);
}

export function dropPlayer(data: GameState, player: number): GameState {
	return dropPlayerSeats(data, player);
}

export function currentPlayer(data: GameState): number | undefined {
	const seat = currentSeat(data);
	return seat === undefined ? undefined : data.seatOwner[seat];
}

export function stripSecret(data: GameState, player?: number): GameState {
	return { ...viewFor(data, player), supportsTurnDrafts: true };
}

export function logLength(data: GameState): number {
	return data.log.length;
}

// Compare JSON states structurally: BGS round-trips objects through JSON and may reorder keys.
// Serialization also excludes transient undefined properties, matching the persisted state format.
function sameJsonState(a: unknown, b: unknown): boolean {
	const canonical = (value: unknown): string =>
		JSON.stringify(value, (_key, item: unknown) =>
			item !== null && typeof item === "object" && !Array.isArray(item)
				? Object.fromEntries(Object.entries(item).sort(([left], [right]) => left.localeCompare(right)))
				: item
		);
	return canonical(a) === canonical(b);
}

/**
 * A saved multiplayer handoff is reversible only if the entire interval belongs to one real
 * player and contains no fresh private information or terminal result. Replay is the final
 * authority: it checks the log against the seed and proves `to` is an actual move boundary.
 */
export function canUndoMove(before: GameState, after: GameState, player: number): boolean {
	try {
		if (
			!before ||
			!after ||
			!Number.isInteger(player) ||
			!Number.isInteger(before.players) ||
			before.players !== after.players ||
			player < 0 ||
			player >= before.players ||
			!before.seed ||
			before.seed !== after.seed ||
			before.ended ||
			after.ended ||
			before.tentative ||
			after.tentative ||
			!Array.isArray(before.log) ||
			!Array.isArray(after.log) ||
			!Array.isArray(before.seats) ||
			!Array.isArray(after.seats) ||
			!Array.isArray(before.seatOwner) ||
			!Array.isArray(after.seatOwner) ||
			before.seats.length !== after.seats.length ||
			before.seatOwner.length !== before.seats.length ||
			!sameJsonState(before.seatOwner, after.seatOwner) ||
			before.seats.some((seat, i) => seat?.dropped || after.seats[i]?.dropped) ||
			after.log.length <= before.log.length ||
			!Array.isArray(before.pool) ||
			!sameJsonState(before.pool, after.pool) ||
			before.rngCounter !== after.rngCounter
		) {
			return false;
		}
		const seat = currentSeat(before);
		const next = currentSeat(after);
		if (
			seat === undefined ||
			next === undefined ||
			before.seatOwner[seat] !== player ||
			after.seatOwner[next] === player ||
			!sameJsonState(before.log, after.log.slice(0, before.log.length))
		) {
			return false;
		}
		let moved = false;
		for (const entry of after.log.slice(before.log.length)) {
			if (entry.type === "move") {
				if (entry.auto || after.seatOwner[entry.seat] !== player) {
					return false;
				}
				moved = true;
			} else if (
				entry.type === "drew" ||
				entry.type === "bonuses" ||
				entry.type === "bankTile" ||
				entry.type === "gameEnd"
			) {
				return false;
			}
		}
		if (!moved) {
			return false;
		}
		// Check both the saved result and the exact pre-move position, including private hands,
		// names and options. A forged log, stripped view or mid-move `to` cannot pass replay.
		return sameJsonState(replay(after), after) && sameJsonState(replay(after, { to: logLength(before) }), before);
	} catch {
		return false;
	}
}

export interface LogSliceOptions {
	player?: number;
	start?: number;
	end?: number;
}

// Both endpoints are inclusive. The log is public (rules.md §13) except with limitedLog, where
// entries before the shared window (the current turn and the round before it) are placeholders
// for every viewer. Each entry gets a `simple` line for BGS's last-move display.
export function logSlice(
	data: GameState,
	options?: LogSliceOptions
): {
	log: (LogEntry & { simple: string })[];
	preview?: GameState;
} {
	const start = Math.max(0, options?.start ?? 0);
	const end = options?.end ?? data.log.length - 1;
	const log = visibleLog(data);
	// Summaries must use the same filtered history: a visible turn can follow hidden moves.
	const shown = { ...data, log };
	// Entries are masked as a spectator sees them, so every player gets the same log and none
	// carries a secret: Lloyd's purchases and the 1962 deal (rules.md §13, §17).
	const masked = viewFor(data, undefined).log;
	return {
		log: masked.slice(start, end + 1).map((entry, i) => ({
			...entry,
			simple: simpleLineAt(shown, start + i),
		})),
		...(data.tentative && data.tentative.player === options?.player
			? { preview: stripSecret(data, options.player) }
			: {}),
	};
}

export function setPlayerMetaData(data: GameState, player: number, metaData: { name: string }): GameState {
	for (const seat of seatsOf(data, player)) {
		data.seats[seat]!.name = metaData.name;
	}
	return data;
}

export { round };

/** BGS undo (games against bots) and analysis: `to` is a log length at a move boundary. */
export function replay(data: GameState, options?: { to?: number }): GameState {
	return replayGame(data, options?.to);
}

/** Ongoing analysis stays off because Acquire has hidden hands, holdings and future draws. */
export function canLaunchAnalysisMode(data: GameState): boolean {
	return data.ended && !cancelled(data);
}

export function createAnalysis(data: GameState, options: { to: number; sourceEnded: boolean }): GameState {
	if (cancelled(data)) {
		throw new Error("A cancelled game cannot be analysed");
	}
	return replay(data, { to: options.to });
}

/** Private previews do not save history, send notifications or award clock increments. */
export function toSave(data: GameState): GameState | undefined {
	return data.tentative ? undefined : data;
}

export const timeIncrements = earnedTimeIncrements;
