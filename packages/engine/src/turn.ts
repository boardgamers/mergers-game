import { activeChains, chainSize, playableTiles, tileLegality } from "./board.js";
import { AUTO_TURN_LIMIT } from "./config.js";
import { cashIsPublic, handSize } from "./options.js";
import { sharePrice } from "./prices.js";
import { canAnnounce, endConditionMet, endGame } from "./scoring.js";
import type { Tile } from "./tiles.js";
import { secondPlacementDue } from "./two-tiles.js";
import type { GameState } from "./types.js";

export function drawTile(state: GameState): Tile | undefined {
	return state.pool.pop();
}

/**
 * rules.md §9.6: whether the buy step has anything to offer. Only public facts count unless
 * cash is public (holdings level cash or above), so skipping the step never reveals it.
 */
export function buyStepAvailable(state: GameState): boolean {
	const seat = state.seats[state.activeSeat]!;
	// A swap may release cash even when buying is unaffordable. Do not use hidden holdings
	// to decide whether this step is shown; opponents must not learn them from an auto-skip.
	const active = activeChains(state.board);
	if (state.options.stockSwap && active.length > 1 && active.some((chain) => state.bank[chain] > 0)) {
		return true;
	}
	// Likewise a sale may be possible whenever a chain is active (rules.md §9.2).
	if (state.options.stockSale && active.length > 0) {
		return true;
	}
	const cashKnown = cashIsPublic(state.options);
	return activeChains(state.board).some(
		(chain) =>
			state.bank[chain] > 0 &&
			(!cashKnown || sharePrice(state.options, chain, chainSize(state.board, chain)) <= seat.cash)
	);
}

/**
 * Advance from the start of the active seat's turn until a player has a decision to make.
 * Placement is skipped when no tile is playable (rules.md §5.3) and buying when there is
 * nothing to buy (§9.6), but never at an announcement point (§4).
 */
export function startTurn(state: GameState): void {
	for (let advances = 0; ; advances++) {
		if (advances >= AUTO_TURN_LIMIT) {
			throw new Error(`Deadlock: ${AUTO_TURN_LIMIT} turns passed automatically with no player able to act`);
		}
		state.turn += 1;
		state.placedThisTurn = false;
		state.log.push({ type: "turn", seat: state.activeSeat });
		if (state.options.twoTiles && !state.options.twoTilesEndDraw) {
			// rules.md §4.1: two-tile games created before twoTilesEndDraw also replace dead tiles here.
			replaceDeadTiles(state);
		}
		if (playableTiles(state, state.activeSeat).length > 0 || canAnnounce(state)) {
			state.phase = "place";
			return;
		}
		state.log.push({ type: "skipPlace", seat: state.activeSeat });
		if (buyStepAvailable(state)) {
			state.phase = "buy";
			return;
		}
		if (finishTurn(state)) {
			return;
		}
	}
}

/**
 * Called once a placement and everything it caused (a founding, a merger, bank tiles) is
 * resolved. With twoTiles the seat then places its second tile, if any is playable.
 */
export function afterPlacement(state: GameState): void {
	if (secondPlacementDue(state) && playableTiles(state, state.activeSeat).length > 0) {
		state.phase = "place";
		return;
	}
	enterBuyPhase(state);
}

export function enterBuyPhase(state: GameState): void {
	if (buyStepAvailable(state) || canAnnounce(state)) {
		state.phase = "buy";
		return;
	}
	endTurn(state);
}

export function endTurn(state: GameState): void {
	if (!finishTurn(state)) {
		startTurn(state);
	}
}

/**
 * rules.md §5.3: discard the active seat's permanently unplayable tiles and refill the hand.
 * Drawn tiles that are already dead are discarded and replaced at once (deadDrawsReplaced).
 */
function replaceDeadTiles(state: GameState): void {
	const seat = state.seats[state.activeSeat]!;
	const discarded: Tile[] = [];
	let drawn = 0;
	for (;;) {
		const dead = seat.hand.filter((tile) => tileLegality(state.board, tile) === "permanentlyUnplayable");
		seat.hand = seat.hand.filter((tile) => !dead.includes(tile));
		if (state.options.edition === "lloyds") {
			// rules.md §17.1: turned face down onto its own square, where it joins nothing.
			for (const tile of dead) {
				state.board[tile] = "dead";
			}
		} else {
			state.removed.push(...dead);
		}
		discarded.push(...dead);
		const more = fillHand(state);
		drawn += more;
		if (!state.options.deadDrawsReplaced || more === 0) {
			break;
		}
	}
	if (discarded.length > 0) {
		state.log.push({ type: "discarded", seat: state.activeSeat, tiles: discarded });
	}
	if (drawn > 0) {
		state.log.push({ type: "drew", seat: state.activeSeat, count: drawn });
	}
}

function refillHand(state: GameState): void {
	const drawn = fillHand(state);
	if (drawn > 0) {
		state.log.push({ type: "drew", seat: state.activeSeat, count: drawn });
	}
}

/** Draws up to the hand size from the pool; returns how many tiles were drawn. */
function fillHand(state: GameState): number {
	const seat = state.seats[state.activeSeat]!;
	let drawn = 0;
	while (seat.hand.length < handSize(state.options)) {
		const tile = drawTile(state);
		if (tile === undefined) {
			break;
		}
		seat.hand.push(tile);
		drawn++;
	}
	return drawn;
}

/**
 * rules.md §4.4-4.5: replace permanently unplayable tiles (with twoTiles in games created
 * before deadDrawsReplaced, only refill) and
 * draw. Then either end the game (an announcement this turn, or the §11.1 stall rule) or pass
 * the turn on. Returns whether the game ended.
 */
function finishTurn(state: GameState): boolean {
	if ((state.options.twoTiles && !state.options.deadDrawsReplaced) || state.options.edition === "1962") {
		// rules.md §17.3: in 1962 unplayable tiles stay in hand.
		refillHand(state);
	} else {
		replaceDeadTiles(state);
	}
	state.turnsWithoutPlacement = state.placedThisTurn ? 0 : state.turnsWithoutPlacement + 1;
	if (state.endAnnounced !== null) {
		endGame(state, "announced");
		return true;
	}
	if (state.options.autoEnd && endConditionMet(state)) {
		endGame(state, "condition");
		return true;
	}
	if (state.turnsWithoutPlacement >= state.seats.length) {
		endGame(state, "stall");
		return true;
	}
	state.activeSeat = (state.activeSeat + 1) % state.seats.length;
	return false;
}
