import { defaultMove } from "./autoplay.js";
import { botView } from "./memory.js";
import { applyMove, currentSeat } from "./moves.js";
import type { GameState, Move } from "./types.js";

/**
 * Plays `player`'s decisions until their turn passes or another player must decide, choosing
 * each from the player's own view, with what it remembers of a limited log (memory.ts). A choice
 * the engine rejects falls back to the default move.
 */
export function playBotTurn(
	data: GameState,
	player: number,
	choose: (view: GameState, player: number) => Move
): GameState {
	const turn = data.turn;
	for (let moves = 0; moves < 100; moves++) {
		const seat = currentSeat(data);
		if (seat === undefined || data.seatOwner[seat] !== player || (moves > 0 && data.turn !== turn)) {
			break;
		}
		let next: GameState;
		try {
			next = applyMove(data, choose(botView(data, player), player), seat);
		} catch {
			next = applyMove(data, defaultMove(data, seat), seat);
		}
		data = next;
	}
	return data;
}
