/** Host-authorized saved-history undo. Never uses the private TurnDraft move channel. */
export interface HostUndoState {
	available: boolean;
	expiresAt: number | null;
	pending: boolean;
	now: number;
}

export const HOST_UNDO_TIMEOUT_MS = 15_000;

export interface HostUndoContext {
	/** Saved history length at the time the request is sent. */
	logLength: number;
	playing: boolean;
	ended: boolean;
	replay: boolean;
	analysis: boolean;
	readOnly: boolean;
	sending: boolean;
	draftMoves: number;
	reviewing: boolean;
}

export function hostUndoVisible(state: HostUndoState, context: HostUndoContext): boolean {
	return (
		state.available &&
		(state.expiresAt === null || state.expiresAt > state.now) &&
		context.playing &&
		!context.ended &&
		!context.replay &&
		!context.analysis &&
		!context.readOnly &&
		!context.sending &&
		context.draftMoves === 0 &&
		!context.reviewing
	);
}

export class PlatformUndo {
	state: HostUndoState;
	private readonly changed: (state: HostUndoState) => void;
	private readonly clock: () => number;
	private pendingUndoLogLength?: number;
	private pendingUntil?: number;

	constructor(changed: (state: HostUndoState) => void, clock: () => number = Date.now) {
		this.changed = changed;
		this.clock = clock;
		this.state = { available: false, expiresAt: null, pending: false, now: clock() };
	}

	private update(value: Partial<HostUndoState>): void {
		if (value.pending === false) {
			this.pendingUndoLogLength = undefined;
			this.pendingUntil = undefined;
		}
		this.state = { ...this.state, ...value, now: this.clock() };
		this.changed(this.state);
	}

	/** The protocol's legacy boolean may arrive before OR after the deadline message. */
	available(available: boolean): void {
		this.update({
			available,
			expiresAt: available ? this.state.expiresAt : null,
			pending: available && this.state.pending,
		});
	}

	/** Accept only parent messages, even when embedded alongside other game frames. */
	message(event: Pick<MessageEvent, "source" | "data">, parent: Window): void {
		if (event.source !== parent) {
			return;
		}
		const data: unknown = event.data;
		if (!data || typeof data !== "object") {
			return;
		}
		const message = data as { type?: unknown; available?: unknown; expiresAt?: unknown };
		if (message.type !== "undo:available" && message.type !== "undo:state") {
			return;
		}
		if (typeof message.available !== "boolean") {
			return;
		}
		if (
			message.expiresAt !== undefined &&
			message.expiresAt !== null &&
			(typeof message.expiresAt !== "number" || !Number.isFinite(message.expiresAt))
		) {
			return;
		}
		this.update({
			available: message.available,
			pending: message.available && this.state.pending,
			expiresAt: message.available
				? message.expiresAt === undefined
					? this.state.expiresAt
					: message.expiresAt
				: null,
		});
	}

	tick(): void {
		const now = this.clock();
		if (
			this.state.pending &&
			((this.pendingUntil !== undefined && now >= this.pendingUntil) ||
				(this.state.expiresAt !== null && now >= this.state.expiresAt))
		) {
			this.update({ pending: false });
		} else if (this.state.available && this.state.expiresAt !== null && this.state.now < this.state.expiresAt) {
			// Keep an elapsed deadline: a late boolean true must not revive it as untimed undo.
			this.update({});
		}
	}

	/** Only a rollback below the requested saved position acknowledges an in-flight undo. */
	stateReceived(nextLogLength: number): void {
		if (this.pendingUndoLogLength !== undefined && nextLogLength < this.pendingUndoLogLength) {
			this.update({ pending: false });
		}
	}

	reset(): void {
		this.update({ available: false, expiresAt: null, pending: false });
	}

	request(context: HostUndoContext, undo: () => boolean): void {
		this.tick();
		if (this.state.pending || !hostUndoVisible(this.state, context)) {
			return;
		}
		this.pendingUndoLogLength = context.logLength;
		this.pendingUntil = this.clock() + HOST_UNDO_TIMEOUT_MS;
		this.update({ pending: true });
		// Only rollback, host revocation, dispatch failure or timeout releases this lock.
		try {
			if (!undo()) {
				this.update({ pending: false });
			}
		} catch {
			this.update({ pending: false });
		}
	}
}

export function listenForPlatformUndo(target: Window, undo: PlatformUndo): () => void {
	const receive = (event: MessageEvent) => undo.message(event, target.parent);
	target.addEventListener("message", receive);
	const timer = target.setInterval(() => undo.tick(), 200);
	return () => {
		target.removeEventListener("message", receive);
		target.clearInterval(timer);
	};
}
