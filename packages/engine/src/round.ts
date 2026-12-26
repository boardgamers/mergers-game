import type { GameState } from "./types.js";

/** BGS rounds contain one turn per internal seat; setup and the first cycle are round 1. */
export function round(state: GameState): number {
	return Math.ceil(state.turn / state.seats.length);
}
