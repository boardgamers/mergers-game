import type { GameState } from "./types.js";

/** Only a settled finish reveals everything; cancellation preserves configured visibility. */
export function settled(state: GameState): boolean {
	return state.ended && state.cancelled !== true;
}
