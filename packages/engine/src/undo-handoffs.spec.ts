import assert from "node:assert/strict";
import { test } from "node:test";
import { legalMoves } from "./legal.js";
import { currentSeat } from "./moves.js";
import type { GameState, Move } from "./types.js";
import * as engine from "../wrapper.js";

type Transition = { before: GameState; after: GameState; player: number };

function play(before: GameState, move: Move): Transition {
	const player = engine.currentPlayer(before)!;
	const after = structuredClone(before);
	engine.move(after, move, player);
	return { before, after, player };
}

/** Real seeded play, not the handcrafted scenarios whose logs cannot be replayed. */
function gameSample(
	options: Record<string, unknown> = {},
	seed = "undo-seeded"
): {
	safe: Transition;
	draw: Transition;
	normalDraw: Transition;
	merger: Transition;
	mergerHandoff: Transition;
	sameActor: Transition;
	bonusInterval: Transition;
	safeBySeat: Map<number, Transition>;
} {
	let state = engine.init(options.twoPlayerMode ? 2 : 3, [], options, seed);
	let safe: Transition | undefined;
	let draw: Transition | undefined;
	let normalDraw: Transition | undefined;
	let merger: Transition | undefined;
	let mergerHandoff: Transition | undefined;
	let sameActor: Transition | undefined;
	let bonusInterval: Transition | undefined;
	let bonusStart: { before: GameState; player: number } | undefined;
	const safeBySeat = new Map<number, Transition>();
	for (let i = 0; i < 800 && !state.ended; i++) {
		const moves = legalMoves(state).filter((move) => move.type !== "announce");
		assert.ok(moves.length);
		const move =
			state.phase === "buy"
				? (moves.find((candidate) => candidate.type === "buy" && Object.keys(candidate.shares).length > 0) ??
					moves.find((candidate) => candidate.type === "buy")!)
				: moves[(i * 37 + 13) % moves.length]!;
		const transition = play(state, move);
		const appended = transition.after.log.slice(state.log.length);
		const handoff = engine.currentPlayer(transition.after) !== transition.player;
		const draws = appended.some((entry) => entry.type === "drew");
		const bonuses = appended.some((entry) => entry.type === "bonuses");
		// These fixtures are chosen solely from observable transitions, never from canUndoMove.
		if (move.type === "place" && handoff && draws && !draw) {
			draw = transition;
		}
		if (move.type === "buy" && handoff && draws && !normalDraw) {
			normalDraw = transition;
		}
		if (bonuses && !merger) {
			merger = transition;
		}
		if (bonuses) {
			bonusStart = { before: state, player: transition.player };
		}
		if (state.phase === "dispose" && handoff && !mergerHandoff) {
			mergerHandoff = transition;
		}
		const quiet =
			handoff &&
			!draws &&
			!bonuses &&
			!transition.after.ended &&
			transition.after.rngCounter === state.rngCounter &&
			JSON.stringify(transition.after.pool) === JSON.stringify(state.pool) &&
			appended.some((entry) => entry.type === "move" && !entry.auto) &&
			!appended.some(
				(entry) => entry.type === "move" && (entry.auto || state.seatOwner[entry.seat] !== transition.player)
			);
		if (quiet) {
			safe ??= transition;
			safeBySeat.set(currentSeat(state)!, transition);
		}
		if (bonusStart && handoff) {
			const span = transition.after.log.slice(bonusStart.before.log.length);
			if (
				!bonusInterval &&
				transition.player === bonusStart.player &&
				span.filter((entry) => entry.type === "move").length > 1 &&
				!span.some((entry) => entry.type === "drew" || entry.type === "bankTile") &&
				span
					.filter((entry) => entry.type === "move")
					.every((entry) => !entry.auto && state.seatOwner[entry.seat] === bonusStart!.player)
			) {
				bonusInterval = { before: bonusStart.before, after: transition.after, player: bonusStart.player };
			}
			bonusStart = undefined;
		}
		if (!handoff && !sameActor) {
			sameActor = transition;
		}
		state = transition.after;
	}
	assert.ok(safe, "seeded game should have a safe handoff");
	assert.ok(draw, "placement should end a turn and automatically refill a hand");
	assert.ok(merger, "seeded game should pay a merger bonus");
	assert.ok(mergerHandoff, "seeded game should hand merger disposal to another player");
	assert.ok(sameActor, "seeded game should have a non-handoff move");
	assert.ok(bonusInterval, "bonus and final safe disposal should span multiple moves");
	assert.ok(normalDraw, "buying should end a turn and refill a hand");
	return { safe, draw, normalDraw, merger, mergerHandoff, sameActor, bonusInterval, safeBySeat };
}

test("seeded safe turn handoff and merger disposal handoff replay to precisely the prior state", () => {
	const { safe, mergerHandoff } = gameSample();
	for (const { before, after, player } of [safe, mergerHandoff]) {
		assert.equal(engine.currentPlayer(before), player);
		assert.notEqual(engine.currentPlayer(after), player);
		assert.equal(engine.canUndoMove(before, after, player), true);
		assert.deepEqual(engine.replay(after, { to: engine.logLength(before) }), before);
	}
});

test("fourHands handoffs use physical players for internal seats 2 and 3", () => {
	const { safeBySeat } = gameSample({ twoPlayerMode: "fourHands" }, "undo-fourhands");
	for (const seat of [2, 3]) {
		const safe = safeBySeat.get(seat);
		assert.ok(safe, `seat ${seat} should have an independently selected safe handoff`);
		assert.equal(safe.before.players, 2);
		assert.deepEqual(safe.before.seatOwner, [0, 1, 0, 1]);
		assert.equal(currentSeat(safe.before), seat);
		assert.equal(safe.player, safe.before.seatOwner[seat]);
		assert.notEqual(engine.currentPlayer(safe.after), safe.player);
		assert.equal(engine.canUndoMove(safe.before, safe.after, safe.player), true);
		assert.equal(engine.canUndoMove(safe.before, safe.after, 1 - safe.player), false);
	}
});

test("bonuses earlier in the whole multi-move interval block undo after a quiet final disposal", () => {
	const { bonusInterval } = gameSample();
	const { before, after, player } = bonusInterval;
	assert.notEqual(engine.currentPlayer(after), player);
	const entries = after.log.slice(before.log.length);
	assert.ok(entries.some((entry) => entry.type === "bonuses"));
	assert.ok(entries.filter((entry) => entry.type === "move").length > 1);
	const lastBonus = entries.reduce((index, entry, i) => (entry.type === "bonuses" ? i : index), -1);
	assert.ok(entries.slice(lastBonus + 1).some((entry) => entry.type === "move"));
	assert.equal(engine.canUndoMove(before, after, player), false);
});

test("an actual opponent move in the interval blocks undo, even after an earlier safe handoff", () => {
	const { safe } = gameSample();
	const opponent = engine.currentPlayer(safe.after)!;
	const moves = legalMoves(safe.after).filter((move) => move.type !== "announce");
	assert.ok(moves.length > 0);
	const after = structuredClone(safe.after);
	engine.move(after, moves[0]!, opponent);
	assert.ok(
		after.log
			.slice(safe.after.log.length)
			.some((entry) => entry.type === "move" && after.seatOwner[entry.seat] === opponent)
	);
	assert.equal(engine.canUndoMove(safe.before, after, safe.player), false);
});

test("actual auto-played moves after a drop cannot be undone", () => {
	const { safe } = gameSample();
	const dropped = engine.currentPlayer(safe.after)!;
	const after = structuredClone(safe.after);
	engine.dropPlayer(after, dropped);
	assert.ok(after.log.slice(safe.after.log.length).some((entry) => entry.type === "move" && entry.auto));
	assert.equal(engine.canUndoMove(safe.before, after, safe.player), false);
});

test("reordered persisted state keys and player names do not invalidate a safe replay", () => {
	const { safe } = gameSample({ holdingsVisibility: "not-an-option" }, "undo-options-order");
	const before = structuredClone(safe.before);
	const after = structuredClone(safe.after);
	before.seats[0]!.name = "Ada";
	after.seats[0]!.name = "Ada";
	const reordered = Object.fromEntries(Object.entries(after).reverse()) as unknown as GameState;
	assert.equal(engine.canUndoMove(before, reordered, safe.player), true);
	assert.equal(engine.canUndoMove(before, { ...reordered, players: 99 }, safe.player), false);
	assert.equal(engine.canUndoMove(before, { ...reordered, board: [] }, safe.player), false);
});

test("historical recorded options remain replayable at a safe handoff", () => {
	const initial = engine.init(3, [], {}, "undo-legacy-options");
	const first = initial.log[0];
	assert.equal(first?.type, "init");
	if (first?.type !== "init") {
		throw new Error("missing initialization log");
	}
	delete first.options.deadDrawsReplaced;
	let state = engine.replay(initial);
	assert.equal(state.options.deadDrawsReplaced, undefined);
	let safe: Transition | undefined;
	for (let i = 0; i < 800 && !state.ended; i++) {
		const moves = legalMoves(state).filter((move) => move.type !== "announce");
		const move =
			state.phase === "buy"
				? (moves.find((candidate) => candidate.type === "buy" && Object.keys(candidate.shares).length > 0) ??
					moves.find((candidate) => candidate.type === "buy")!)
				: moves[(i * 37 + 13) % moves.length]!;
		const step = play(state, move);
		const appended = step.after.log.slice(state.log.length);
		if (
			engine.currentPlayer(step.after) !== step.player &&
			!step.after.ended &&
			step.after.rngCounter === state.rngCounter &&
			JSON.stringify(step.after.pool) === JSON.stringify(state.pool) &&
			!appended.some((entry) => entry.type === "bonuses" || entry.type === "drew" || entry.type === "bankTile")
		) {
			safe = step;
			break;
		}
		state = step.after;
	}
	assert.ok(safe, "legacy options should reach a no-draw handoff");
	assert.equal(engine.canUndoMove(safe.before, safe.after, safe.player), true);
});

test("an already-ended before state never permits handoff undo", () => {
	const { safe } = gameSample();
	const before = structuredClone(safe.before);
	before.ended = true;
	assert.equal(engine.canUndoMove(before, safe.after, safe.player), false);
});

test("deny draws, bonus payouts, seed/pool/hand changes, game end and bank-tile logs", () => {
	const { safe, draw, normalDraw, merger } = gameSample();
	assert.equal(normalDraw.before.phase, "buy");
	assert.equal(
		engine.canUndoMove(normalDraw.before, normalDraw.after, normalDraw.player),
		false,
		"normal turn-end refill"
	);
	assert.equal(draw.before.phase, "place");
	assert.ok(
		draw.after.log.slice(draw.before.log.length).some((entry) => entry.type === "move" && entry.move.type === "place")
	);
	assert.ok(draw.after.log.slice(draw.before.log.length).some((entry) => entry.type === "drew"));
	assert.notEqual(engine.currentPlayer(draw.after), draw.player);
	assert.ok(draw.after.pool.length < draw.before.pool.length);
	assert.equal(
		engine.canUndoMove(draw.before, draw.after, draw.player),
		false,
		"automatic placement-triggered turn-end refill"
	);
	assert.equal(engine.canUndoMove(merger.before, merger.after, merger.player), false, "merger bonuses");
	for (const change of [
		(s: GameState) => {
			s.seed = "";
		},
		(s: GameState) => {
			s.seed = "different-seed";
		},
		(s: GameState) => {
			s.pool.pop();
		},
		(s: GameState) => {
			s.rngCounter++;
		},
		(s: GameState) => {
			s.seats[0]!.hand.pop();
		},
		(s: GameState) => {
			s.ended = true;
		},
		(s: GameState) => {
			s.log.push({ type: "bankTile", tile: 0, result: "removed" });
		},
		(s: GameState) => {
			s.log.push({ type: "bonuses", chain: "tower", size: 2, payouts: [] });
		},
		(s: GameState) => {
			s.log.push({ type: "drew", seat: 0, count: 1 });
		},
		(s: GameState) => {
			s.log.push({ type: "gameEnd", reason: "condition" });
		},
	]) {
		const after = structuredClone(safe.after);
		change(after);
		assert.equal(engine.canUndoMove(safe.before, after, safe.player), false);
	}
});

test("real two-player bank draws and automatic game end always block undo", () => {
	let state = engine.init(2, [], { autoEnd: true }, "undo-bank-auto-end");
	let bank: Transition | undefined;
	let end: Transition | undefined;
	for (let i = 0; i < 900 && !state.ended; i++) {
		const moves = legalMoves(state).filter((move) => move.type !== "announce");
		assert.ok(moves.length);
		const chosen =
			state.phase === "buy" ? moves.find((move) => move.type === "buy")! : moves[(i * 13 + 7) % moves.length]!;
		const step = play(state, chosen);
		if (step.after.log.slice(state.log.length).some((entry) => entry.type === "bankTile")) {
			bank = step;
		}
		if (step.after.ended) {
			end = step;
		}
		state = step.after;
	}
	assert.ok(bank, "real two-player bank tile processing must occur");
	assert.equal(engine.canUndoMove(bank.before, bank.after, bank.player), false);
	assert.ok(end, "automatic finish must occur");
	assert.equal(engine.canUndoMove(end.before, end.after, end.player), false);
});

test("deny invalid actors, dropped seats, unrelated actions, forged history and non-boundaries", () => {
	const { safe, sameActor } = gameSample();
	const { before, after, player } = safe;
	for (let seat = 0; seat < before.seats.length; seat++) {
		for (const [wasDropped, isDropped] of [
			[true, true],
			[true, false],
			[false, true],
		]) {
			const b = structuredClone(before);
			const a = structuredClone(after);
			b.seats[seat]!.dropped = wasDropped!;
			a.seats[seat]!.dropped = isDropped!;
			assert.equal(engine.canUndoMove(b, a, player), false, `dropped seat ${seat}: ${wasDropped} → ${isDropped}`);
		}
	}
	assert.equal(engine.canUndoMove(sameActor.before, sameActor.after, sameActor.player), false, "not a handoff");
	assert.equal(engine.canUndoMove(before, after, player + 100), false);
	assert.equal(engine.canUndoMove(before, after, -1), false);
	assert.equal(engine.canUndoMove(before, after, 0.5), false);
	assert.equal(engine.canUndoMove(before, after, (player + 1) % before.players), false);
	assert.equal(engine.canUndoMove(after, before, player), false);
	assert.equal(engine.canUndoMove(before, before, player), false);
	assert.equal(engine.canUndoMove(engine.stripSecret(before, player), after, player), false);
	assert.equal(engine.canUndoMove(before, engine.stripSecret(after, player), player), false);
	const midMove = structuredClone(before);
	midMove.log.push(after.log[before.log.length]!);
	assert.equal(engine.canUndoMove(midMove, after, player), false, "not a replay boundary");
	assert.equal(engine.canUndoMove(null as unknown as GameState, after, player), false);
	assert.equal(engine.canUndoMove(before, null as unknown as GameState, player), false);
	const edits: ((b: GameState, a: GameState) => void)[] = [
		(b) => {
			b.seed = "";
		},
		(b) => {
			b.tentative = { player, from: b.log.length };
		},
		(_b, a) => {
			a.tentative = { player, from: before.log.length };
		},
		(_b, a) => {
			a.players++;
		},
		(_b, a) => {
			a.seatOwner[0] = (a.seatOwner[0]! + 1) % a.players;
		},
		(b) => {
			b.seats[0]!.dropped = true;
		},
		(_b, a) => {
			a.seats[0]!.dropped = true;
		},
		(_b, a) => {
			a.log.push({ type: "dropped", seat: 0 });
		},
		(_b, a) => {
			a.log.push({ type: "move", seat: 0, move: { type: "pass" }, auto: true });
		},
		(_b, a) => {
			a.log.push({ type: "move", seat: a.seatOwner.findIndex((owner) => owner !== player), move: { type: "pass" } });
		},
		(b) => {
			b.log[0] = { type: "hidden" };
		},
		(_b, a) => {
			a.log[0] = { type: "hidden" };
		},
		(b) => {
			b.seats[0]!.cash = 0;
		},
	];
	for (const [i, edit] of edits.entries()) {
		const b = structuredClone(before);
		const a = structuredClone(after);
		edit(b, a);
		assert.equal(engine.canUndoMove(b, a, player), false, `edit ${i}`);
	}
});
