import { applyMove, dropPlayerSeats } from "./moves.js";
import { initGame } from "./setup.js";
import type { GameState } from "./types.js";

/**
 * Rebuilds the game from its seed by re-applying the logged decisions and drops up to log
 * length `to`. Automatic steps are regenerated and must match the log exactly, or this throws.
 * Player names are not logged, so they come from the given state.
 */
export function replayGame(data: GameState, to: number = data.log.length): GameState {
	if (!Number.isInteger(to) || to < 0 || to > data.log.length) {
		throw new Error(`Cannot replay to position ${to}`);
	}
	const first = data.log[0];
	if (!data.seed || first?.type !== "init") {
		throw new Error("Replay needs the full game state, including the seed");
	}
	const state = initGame(first.players, first.rawOptions, data.seed, first.options);
	checkLog(state, data, 0);
	while (state.log.length < to) {
		const checked = state.log.length;
		const entry = data.log[checked]!;
		if (entry.type === "move" && entry.auto !== true) {
			applyMove(state, entry.move, entry.seat);
		} else if (entry.type === "dropped") {
			// Four hands logs one entry per seat but drops the real player once. Only entries
			// from the cancelling drop carry the marker; older and mixed histories retain
			// legacy auto-play on every unmarked early drop.
			const player = state.seatOwner[entry.seat]!;
			let end = checked + 1;
			while (end < data.log.length) {
				const next = data.log[end]!;
				if (next.type !== "dropped" || state.seatOwner[next.seat] !== player) {
					break;
				}
				end++;
			}
			const group = data.log.slice(checked, end);
			const marked = group.some((entry) => entry.type === "dropped" && entry.cancelled === true);
			// bf1badf persisted top-level cancellation with unmarked entries. Recognize that
			// intermediate format only at the terminal group, never retroactively on earlier drops.
			const previousFormat = !marked && end === data.log.length && data.cancelled === true;
			dropPlayerSeats(state, player, marked || previousFormat, marked);
		} else {
			throw new Error(`Replay diverged: log entry ${checked} (${entry.type}) is not a player action`);
		}
		checkLog(state, data, checked);
	}
	if (state.log.length !== to) {
		throw new Error(`Position ${to} is not between two moves`);
	}
	state.seats.forEach((seat, index) => {
		seat.name = data.seats[index]!.name;
	});
	return state;
}

function checkLog(state: GameState, data: GameState, from: number): void {
	for (let i = from; i < state.log.length; i++) {
		if (JSON.stringify(state.log[i]) !== JSON.stringify(data.log[i])) {
			throw new Error(`Replay diverged at log entry ${i}`);
		}
	}
}
