import assert from "node:assert/strict";
import { test } from "node:test";
import {
	HOST_UNDO_TIMEOUT_MS,
	hostUndoVisible,
	listenForPlatformUndo,
	PlatformUndo,
	type HostUndoContext,
} from "./platform-undo.ts";
import { TurnDraft } from "./turn-draft.ts";
import * as engine from "acquire-engine/wrapper";
import { preparedPosition } from "../tutorial/lessons.ts";

const context: HostUndoContext = {
	logLength: 100,
	playing: true,
	ended: false,
	replay: false,
	analysis: false,
	readOnly: false,
	sending: false,
	draftMoves: 0,
	reviewing: false,
};
const parent = {} as Window;

function fixture() {
	let now = 1000;
	let changes = 0;
	const undo = new PlatformUndo(
		() => changes++,
		() => now
	);
	const message = (type: string, available: unknown, expiresAt?: unknown, source = parent) =>
		undo.message({ source, data: { type, available, expiresAt } }, parent);
	return {
		undo,
		message,
		advance: (time: number) => {
			now = time;
			undo.tick();
		},
		changes: () => changes,
	};
}

for (const type of ["undo:available", "undo:state"]) {
	test(`${type}: parent state and legacy callback preserve deadline in either order`, () => {
		for (const booleanFirst of [true, false]) {
			const { undo, message } = fixture();
			if (booleanFirst) {
				undo.available(true);
			}
			message(type, true, 4000);
			if (!booleanFirst) {
				undo.available(true);
			}
			assert.equal(undo.state.expiresAt, 4000);
			assert.equal(hostUndoVisible(undo.state, context), true);
			message(type, false, 4000);
			assert.equal(undo.state.available, false);
			assert.equal(undo.state.expiresAt, null);
		}
	});

	test(`${type}: foreign/null sources and malformed payloads are ignored`, () => {
		const { undo, message, changes } = fixture();
		message(type, true, 4000, {} as Window);
		undo.message({ source: null, data: { type, available: true } }, parent);
		message(type, "true", 4000);
		for (const expiry of ["4000", NaN, Infinity, {}]) {
			message(type, true, expiry);
		}
		undo.message({ source: parent, data: null }, parent);
		message("other", true, 4000);
		assert.equal(changes(), 0);
		assert.equal(undo.state.available, false);
	});
}

test("deadline expiry hides undo and rejects clicks, including before the next timer tick", () => {
	const { undo, message, advance } = fixture();
	message("undo:state", true, 2000);
	advance(1999);
	assert.equal(hostUndoVisible(undo.state, context), true);
	advance(2000);
	assert.equal(hostUndoVisible(undo.state, context), false);
	let calls = 0;
	undo.request(context, () => {
		calls++;
		return true;
	});
	undo.available(true);
	assert.equal(hostUndoVisible(undo.state, context), false, "late boolean must not discard an expired deadline");
	assert.equal(calls, 0);
	let wallClock = 1000;
	const expired = new PlatformUndo(
		() => {},
		() => wallClock
	);
	expired.message({ source: parent, data: { type: "undo:state", available: true, expiresAt: 2000 } }, parent);
	wallClock = 3000; // No interval tick yet: request must check the actual clock itself.
	expired.request(context, () => {
		calls++;
		return true;
	});
	assert.equal(calls, 0);
});

test("untimed solo undo and duplicate-click lock survive deadline refreshes", () => {
	const { undo, message, advance } = fixture();
	message("undo:state", true, null);
	advance(100000);
	assert.equal(hostUndoVisible(undo.state, context), true);
	let calls = 0;
	const send = () => {
		calls++;
		return true;
	};
	undo.request(context, send);
	undo.request(context, send);
	message("undo:state", true, 200000);
	message("undo:available", true, 300000);
	undo.available(true);
	undo.request(context, send);
	assert.equal(calls, 1);
	assert.equal(undo.state.pending, true);
	undo.stateReceived(context.logLength - 1);
	undo.request(context, send);
	assert.equal(calls, 2);
	undo.reset();
	assert.equal(undo.state.pending, false);
	assert.equal(undo.state.available, false);
});

test("unrelated changed history never acknowledges pending undo; only a rollback below the requested length does", () => {
	const { undo } = fixture();
	undo.available(true);
	let calls = 0;
	const send = () => {
		calls++;
		return true;
	};
	undo.request(context, send);
	// Model changed same-length history and a longer opponent/automatic move update.
	const changedLog = Array.from({ length: context.logLength }, () => ({ type: "move", seat: 1 }));
	undo.stateReceived(changedLog.length);
	undo.stateReceived(changedLog.length + 10);
	// A rewind of that unrelated update is still not the requested rollback.
	undo.stateReceived(changedLog.length + 5);
	undo.stateReceived(changedLog.length);
	undo.request(context, send);
	assert.equal(undo.state.pending, true);
	assert.equal(calls, 1);
	undo.stateReceived(context.logLength - 1);
	assert.equal(undo.state.pending, false);
	undo.request({ ...context, logLength: context.logLength - 1 }, send);
	assert.equal(calls, 2);
});

test("host revocation releases pending undo through the callback and both message types", () => {
	for (const type of ["callback", "undo:available", "undo:state"]) {
		const { undo, message } = fixture();
		undo.available(true);
		undo.request(context, () => true);
		if (type === "callback") {
			undo.available(false);
		} else {
			message(type, false);
		}
		assert.equal(undo.state.pending, false);
		assert.equal(undo.state.available, false);
	}
});

test("a timed-out host request unlocks without extending the lock on deadline refresh", () => {
	const { undo, message, advance } = fixture();
	undo.available(true);
	undo.request(context, () => true);
	advance(1000 + HOST_UNDO_TIMEOUT_MS - 1);
	assert.equal(undo.state.pending, true);
	message("undo:state", true, 100000);
	advance(1000 + HOST_UNDO_TIMEOUT_MS);
	assert.equal(undo.state.pending, false);
	undo.request(context, () => true);
	assert.equal(undo.state.pending, true);
});

test("failed local dispatch unlocks for retry", () => {
	const { undo } = fixture();
	undo.available(true);
	undo.request(context, () => false);
	assert.equal(undo.state.pending, false);
	undo.request(context, () => {
		throw new Error("offline");
	});
	assert.equal(undo.state.pending, false);
});

test("host undo is hidden and cannot send in drafts, review, replay, analysis, spectator or ended states", () => {
	const { undo } = fixture();
	undo.available(true);
	for (const blocked of [
		{ playing: false },
		{ ended: true },
		{ replay: true },
		{ analysis: true },
		{ readOnly: true },
		{ sending: true },
		{ draftMoves: 1 },
		{ reviewing: true },
	]) {
		const view = { ...context, ...blocked };
		assert.equal(hostUndoVisible(undo.state, view), false);
		undo.request(view, () => {
			assert.fail("must not send");
		});
	}
});

test("host undo cannot mutate private TurnDraft state, nor can draft undo send a host request", () => {
	const draft = new TurnDraft();
	const full = preparedPosition("founding");
	const base = engine.stripSecret(full, 0);
	draft.committed(base);
	const request = draft.begin({ type: "place", tile: "2A" });
	const preview = engine.logSlice(engine.move(full, request, 0), { player: 0 }).preview!;
	assert.equal(draft.accept(preview, 0), true);
	const { undo } = fixture();
	undo.available(true);
	let calls = 0;
	undo.request({ ...context, draftMoves: draft.count }, () => {
		calls++;
		return true;
	});
	assert.equal(calls, 0);
	assert.equal(draft.count, 1);
	assert.deepEqual(draft.undo(), base);
	assert.equal(undo.state.available, true);
	assert.equal(calls, 0);
	undo.request({ ...context, draftMoves: draft.count }, () => {
		calls++;
		return true;
	});
	assert.equal(calls, 1);
	assert.equal(draft.count, 0);
	assert.deepEqual(draft.base, base);
	assert.equal(draft.pending, undefined);
});

test("listener validates against parent, ticks, and removes listener and timer on destroy", () => {
	const { undo } = fixture();
	let receive: ((event: MessageEvent) => void) | undefined;
	let tick: (() => void) | undefined;
	let cleared = false;
	const target = {
		parent,
		addEventListener: (type: string, fn: typeof receive) => {
			assert.equal(type, "message");
			receive = fn;
		},
		removeEventListener: (type: string, fn: typeof receive) => {
			assert.equal(type, "message");
			assert.equal(fn, receive);
			receive = undefined;
		},
		setInterval: (fn: () => void) => {
			tick = fn;
			return 42;
		},
		clearInterval: (id: number) => {
			assert.equal(id, 42);
			cleared = true;
		},
	} as unknown as Window;
	const stop = listenForPlatformUndo(target, undo);
	receive!({ source: parent, data: { type: "undo:state", available: true, expiresAt: 4000 } } as MessageEvent);
	assert.equal(undo.state.available, true);
	tick!();
	stop();
	assert.equal(receive, undefined);
	assert.equal(cleared, true);
});
