import { getContext } from "svelte";
import type { PlayerAppearance } from "@boardgamers/protocol";
import { ChatController } from "@boardgamers/protocol/chat";
import { seatsOf, settled, type GameState, type Move, type TurnRequest, type Tile } from "acquire-engine";
import { movesFor } from "./decisions";
import { langFor } from "./format";
import { isRightToLeft, type Locale } from "./i18n";
import { replayStart, replayView } from "./replay";
import { hostUndoVisible, PlatformUndo, type HostUndoContext, type HostUndoState } from "./platform-undo";
import { moveOutcome, reviewFor, TurnDraft, type MoveOutcome } from "./turn-draft";

/** A move held back for confirmation: the end of the turn, or a step that ends undo. */
export interface PendingReview {
	move: Move;
	kind: "end" | "commit";
	outcome: MoveOutcome;
}

/** Context key: the store is given to every component at mount, for viewer-wide settings. */
export const STORE = Symbol("viewer-store");

export function useStore(): ViewerStore {
	return getContext<ViewerStore>(STORE);
}

export class ViewerStore {
	state = $state<GameState | undefined>();
	/** The viewer's BGS player index; undefined for a spectator. */
	player = $state<number | undefined>();
	/** The internal seats this player controls (two in fourHands, none for a spectator). */
	seats = $derived(this.state ? seatsOf(this.state, this.player) : []);
	/** BGS replay: the log position being shown, or undefined when showing the live game. */
	replayAt = $state<number | undefined>();
	/** What the viewer shows: the live state, or the replayed position. */
	view = $derived(
		this.state && this.replayAt !== undefined ? replayView(this.state, this.player, this.replayAt) : this.state
	);
	/** Completed tutorials keep reference controls usable but no longer accept game moves. */
	readOnly = $state(false);
	/** Legal moves for this viewer right now, straight from the engine. */
	moves = $derived(this.state && this.replayAt === undefined && !this.readOnly ? movesFor(this.state, this.seats) : []);
	/** A tile chosen in the hand but not yet placed. */
	selected = $state<Tile | undefined>();
	/** Player avatars from BGS, in player order. */
	avatars = $state<string[]>([]);
	/** BGS player appearance (colours and Supporter badges), in player order; cosmetic only. */
	appearance = $state<PlayerAppearance | undefined>();
	/** BGS interface language (preferences.locale), English until BGS sends one. */
	locale = $state<Locale>("en");
	/** Text helpers in the current language. */
	lang = $derived(langFor(this.locale));
	rightToLeft = $derived(isRightToLeft(this.locale));
	/** True in a BGS analysis sandbox, where live chat is hidden. */
	analysis = $state(false);
	/** The shared BGS chat, one controller per viewer launch. */
	readonly chat = new ChatController();
	/** The BGS light/dark setting; undefined until BGS sends one (prefers-color-scheme applies). */
	theme = $state<"light" | "dark" | undefined>();
	/** True between sending a move and receiving the resulting state, so it cannot be sent twice. */
	sending = $state(false);

	private readonly draft = new TurnDraft();
	undoCount = $state(0);
	/** The first log entry that Undo can still take back (earlier entries are final). */
	undoFrom = $state(0);
	/** The move awaiting confirmation in the turn summary, if any. */
	review = $state<PendingReview | undefined>();
	reviewing = $derived(this.review !== undefined && this.moves.length > 0 && !this.sending);
	canUndo = $derived(
		this.undoCount > 0 && !this.sending && !this.readOnly && !this.analysis && this.replayAt === undefined
	);

	/** Saved-history undo is a separate host uplink, never a TurnDraft action. */
	hostUndoState = $state<HostUndoState>({ available: false, expiresAt: null, pending: false, now: Date.now() });
	readonly platformUndo = new PlatformUndo((state) => (this.hostUndoState = state));
	private hostUndoContext: HostUndoContext = $derived({
		logLength: this.state?.log.length ?? 0,
		playing: !!this.state && this.seats.length > 0,
		ended: !!this.state?.ended,
		replay: this.replayAt !== undefined,
		analysis: this.analysis,
		readOnly: this.readOnly,
		sending: this.sending,
		draftMoves: this.undoCount,
		reviewing: this.review !== undefined,
	});
	canHostUndo = $derived.by(() => !!this.options.undo && hostUndoVisible(this.hostUndoState, this.hostUndoContext));

	requestHostUndo(): void {
		if (this.options.undo) {
			this.platformUndo.request(this.hostUndoContext, this.options.undo);
		}
	}

	constructor(
		private readonly sendMove: (move: Move | TurnRequest) => boolean,
		private readonly options: {
			turnDrafts?: boolean;
			undo?: () => boolean;
			/** Confirm the end of each turn with a summary (off in tutorials, whose steps name each button). */
			reviewTurns?: boolean;
			onState?: (state: GameState) => void;
		} = {}
	) {}

	private display(state: GameState): void {
		this.state = state;
		if (!this.replayable) {
			this.replayAt = undefined;
		}
		this.selected = undefined;
		this.sending = false;
		this.review = undefined;
		this.undoCount = this.draft.count;
		this.undoFrom = this.draft.base?.log.length ?? state.log.length;
		this.options.onState?.(state);
	}

	setState(state: GameState): void {
		if (this.draft.committed(state)) {
			this.platformUndo.stateReceived(state.log.length);
			this.display(state);
		}
	}

	setPlayer(player: number | undefined): void {
		if (player !== this.player) {
			this.platformUndo.reset();
			this.draft.reset();
			this.undoCount = 0;
		}
		this.player = player;
	}

	preview(state: GameState): void {
		if (this.draft.accept(state, this.player)) {
			this.display(state);
		}
	}

	moveResult(move: unknown, ok: boolean): void {
		// A success acknowledgement can precede the queued preview/state callback.
		if (!ok && (!this.draft.pending || this.draft.reject(move))) {
			this.sending = false;
		}
	}

	undo(): void {
		if (!this.canUndo) {
			return;
		}
		this.review = undefined;
		const previous = this.draft.undo();
		if (previous) {
			this.display(previous);
		}
	}

	/** Cancelled games have no scored replay; limited logs also wait for a settled finish. */
	replayable = $derived(
		!!this.state && this.state.cancelled !== true && (!this.state.options.limitedLog || settled(this.state))
	);

	/** The replay range BGS shows in its controls: setup done, up to the live position. */
	replayRange(): { start: number; end: number } {
		const end = this.state!.log.length;
		return { start: this.replayable ? replayStart(this.state!) : end, end };
	}

	/** Moves are private drafts that can be undone until a commit boundary. */
	get drafting(): boolean {
		return !!(this.options.turnDrafts && this.state?.supportsTurnDrafts && !this.analysis);
	}

	/** What sending `move` now would do to the private turn draft. */
	outcome(move: Move): MoveOutcome | undefined {
		return this.state ? moveOutcome($state.snapshot(this.state), move, this.player) : undefined;
	}

	/** Sends a move, first holding back the end of the turn for its summary unless `confirmed`. */
	send(move: Move, confirmed = false): void {
		if (this.sending || this.readOnly || this.replayAt !== undefined) {
			return;
		}
		const action = $state.snapshot(move);
		if (!confirmed && this.options.reviewTurns && this.state) {
			const view = $state.snapshot(this.state);
			const outcome = moveOutcome(view, action, this.player);
			const kind = reviewFor(view, action, outcome);
			if (kind) {
				this.review = { move: action, kind, outcome };
				return;
			}
		}
		this.review = undefined;
		const request =
			this.options.turnDrafts && this.state?.supportsTurnDrafts && !this.analysis ? this.draft.begin(action) : action;
		this.sending = true;
		if (!this.sendMove(request)) {
			this.moveResult(request, false);
		}
	}
}
