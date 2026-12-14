import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

/** Exercises the shipped viewer, simulating only the BGS host's downlink/uplink. */
export async function checkHostUndo({ page, open, settle, output, preparedPosition, locales }) {
	await page.setViewportSize({ width: 1280, height: 900 });
	await open("players=3&hotseat=0&view=0&theme=light");
	await page.evaluate(() => {
		window.hostUndoCalls = 0;
		window.acquireDev.emitter.on("undo", () => window.hostUndoCalls++);
	});
	// Use a real replayable merger handoff so the screenshot also shows the waiting actor.
	assert.equal(
		await page.evaluate(() => {
			const { engine, rules } = window.acquireDev;
			let before = engine.init(3, [], {}, "undo-seeded");
			for (let i = 0; i < 800 && !before.ended; i++) {
				const moves = rules.legalMoves(before).filter((move) => move.type !== "announce");
				const move =
					before.phase === "buy"
						? (moves.find((move) => move.type === "buy" && Object.keys(move.shares).length) ??
							moves.find((move) => move.type === "buy"))
						: moves[(i * 37 + 13) % moves.length];
				const player = engine.currentPlayer(before);
				const after = engine.move(structuredClone(before), move, player);
				if (player === 0 && before.phase === "dispose" && engine.canUndoMove(before, after, player)) {
					window.hostUndoRestore = engine.replay(after, { to: engine.logLength(before) });
					window.acquireDev.load(after);
					return JSON.stringify(engine.replay(after, { to: engine.logLength(before) })) === JSON.stringify(before);
				}
				before = after;
			}
			return false;
		}),
		true,
		"real non-drawing handoff must be replayable"
	);
	await settle();
	const host = page.locator(".host-undo");
	const state = async (type, expiresIn = 60000) => {
		await page.evaluate(
			({ type, expiresIn }) =>
				window.postMessage(
					{
						type,
						available: true,
						expiresAt: expiresIn === null ? null : Date.now() + expiresIn,
					},
					"*"
				),
			{ type, expiresIn }
		);
		await settle();
	};
	assert.equal(await host.count(), 0);
	await page.evaluate(() => {
		const foreign = document.createElement("iframe");
		document.body.append(foreign);
		window.dispatchEvent(
			new MessageEvent("message", {
				source: foreign.contentWindow,
				data: { type: "undo:state", available: true, expiresAt: Date.now() + 60000 },
			})
		);
		foreign.remove();
	});
	await settle();
	assert.equal(await host.count(), 0, "foreign frame cannot authorize undo");
	await state("undo:state");
	await page.evaluate(() => window.acquireDev.emitter.emit("undo:available", true));
	assert.ok(await host.locator(".countdown").innerText());
	const first = await host.locator(".countdown").innerText();
	await page.waitForFunction((text) => document.querySelector(".host-undo .countdown")?.textContent !== text, first);

	// All catalogs, narrow layouts and both themes keep the host action readable.
	for (const width of [1280, 390, 320]) {
		await page.setViewportSize({ width, height: 900 });
		for (const theme of ["light", "dark"]) {
			await page.evaluate((theme) => window.acquireDev.emitter.emit("theme", { dark: theme === "dark" }), theme);
			for (const locale of locales) {
				await page.evaluate((locale) => window.acquireDev.emitter.emit("preferences", { locale }), locale);
				await settle();
				assert.equal(await host.isVisible(), true);
				assert.ok(await host.evaluate((button) => button.scrollWidth <= button.clientWidth + 1));
				assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
			}
			await page.evaluate(() => window.acquireDev.emitter.emit("preferences", { locale: "en" }));
			await settle();
			await page.screenshot({
				path: fileURLToPath(new URL(`host-undo-${theme}-${width}.png`, output)),
				fullPage: true,
			});
		}
	}
	await page.setViewportSize({ width: 1280, height: 900 });
	await state("undo:available");
	if (process.env.ACQUIRE_UNDO_SCREENSHOT) {
		await page.screenshot({ path: process.env.ACQUIRE_UNDO_SCREENSHOT, fullPage: true });
	}
	await host.evaluate((button) => {
		button.click();
		button.click();
	});
	assert.equal(await page.evaluate(() => window.hostUndoCalls), 1);
	assert.equal(await host.isDisabled(), true);
	await state("undo:state", 90000);
	await state("undo:available", 120000);
	await page.evaluate(() => window.acquireDev.emitter.emit("undo:available", true));
	await host.evaluate((button) => button.click());
	assert.equal(await host.isDisabled(), true, "refresh must not unlock an in-flight undo");
	assert.equal(await page.evaluate(() => window.hostUndoCalls), 1);
	await page.evaluate(() => window.acquireDev.load(window.acquireDev.state));
	await settle();
	assert.equal(await host.isDisabled(), true, "unchanged saved-state refresh must not acknowledge undo");
	await host.evaluate((button) => button.click());
	assert.equal(await page.evaluate(() => window.hostUndoCalls), 1);
	await page.evaluate(() => {
		const { engine, rules, state, load } = window.acquireDev;
		const next = engine.move(structuredClone(state), rules.legalMoves(state)[0], engine.currentPlayer(state));
		load(next);
	});
	await settle();
	assert.equal(await host.isDisabled(), true, "an unrelated opponent move must not acknowledge undo");
	await host.evaluate((button) => button.click());
	assert.equal(await page.evaluate(() => window.hostUndoCalls), 1);
	await page.evaluate(() => window.acquireDev.load(window.hostUndoRestore));
	await settle();
	assert.equal(await host.isEnabled(), true);

	await state("undo:state", 300);
	await host.waitFor({ state: "detached" });
	await page.evaluate(() => window.acquireDev.emitter.emit("undo:available", true));
	await settle();
	assert.equal(await host.count(), 0, "late boolean cannot resurrect expired undo");
	await state("undo:available", null);
	assert.equal(await host.isVisible(), true, "untimed solo undo");
	assert.equal(await host.locator(".countdown").count(), 0);
	await page.evaluate(() => window.acquireDev.emitter.emit("replay:start"));
	await settle();
	assert.equal(await host.count(), 0);
	await page.evaluate(() => window.acquireDev.emitter.emit("replay:end"));
	await settle();
	assert.equal(await host.isVisible(), true);
	await page.evaluate(() => window.acquireDev.emitter.emit("preferences", { analysis: true }));
	await settle();
	assert.equal(await host.count(), 0);
	await page.evaluate(() => window.acquireDev.emitter.emit("preferences", { analysis: false }));
	await page.evaluate(() => window.acquireDev.emitter.emit("player", { index: undefined }));
	await state("undo:state");
	assert.equal(await host.count(), 0, "spectator");
	await page.evaluate(() => window.acquireDev.emitter.emit("player", { index: 0 }));
	await page.evaluate(() => {
		const ended = structuredClone(window.acquireDev.state);
		ended.ended = true;
		window.acquireDev.load(ended);
	});
	await state("undo:state");
	assert.equal(await host.count(), 0, "ended game");

	// Private draft undo neither calls ctx.undo nor consumes saved host availability.
	await page.evaluate((state) => window.acquireDev.load(state), preparedPosition("founding"));
	await state("undo:state");
	assert.equal(await host.isVisible(), true);
	await page.getByRole("button", { name: "Place 2A", exact: true }).click();
	await page.getByRole("button", { name: "Undo", exact: true }).waitFor();
	assert.equal(await host.count(), 0, "unsaved draft hides host undo");
	await state("undo:available");
	assert.equal(await host.count(), 0, "refresh cannot override private draft");
	await page.getByRole("button", { name: "Undo", exact: true }).click();
	await host.waitFor();
	assert.equal(await page.evaluate(() => window.hostUndoCalls), 1, "local undo never sends host uplink");
	await host.click();
	assert.equal(await page.evaluate(() => window.hostUndoCalls), 2);
}
