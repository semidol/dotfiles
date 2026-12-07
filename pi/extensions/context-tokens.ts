/**
 * Context usage in tokens instead of percent.
 *
 * Pi's built-in footer hardcodes context as "3.5%/500k", and no setting changes
 * it, so this extension replaces the footer with a close copy that shows
 * "18k/500k". Everything else mirrors the built-in footer: cwd with git branch
 * and session name, session input/output token totals and cost, the model and
 * thinking level on the right, and statuses set via ctx.ui.setStatus() below.
 * Cache statistics (R/W/CH) are intentionally left out. Context color still
 * follows the percentage (warning above 70%, error above 90%).
 *
 * The built-in footer lives in dist/modes/interactive/components/footer.js in
 * the pi package; keep this port in sync when a new Pi version adds features
 * there (for example routed virtual models).
 */
import type { ExtensionAPI, ExtensionContext, SessionEntry } from "@earendil-works/pi-coding-agent";
import { truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";
import { isAbsolute, relative, resolve, sep } from "node:path";

type TokenUsage = {
	input: number;
	output: number;
	cost: { total: number };
};

type Totals = {
	input: number;
	output: number;
	cost: number;
};

/** Same compact units as Pi, but without a pointless ".0" (7k, not 7.0k). */
function formatTokens(count: number): string {
	const trim = (value: string) => value.replace(/\.0$/, "");
	if (count < 1000) return count.toString();
	if (count < 10_000) return `${trim((count / 1000).toFixed(1))}k`;
	if (count < 1_000_000) return `${Math.round(count / 1000)}k`;
	if (count < 10_000_000) return `${trim((count / 1_000_000).toFixed(1))}M`;
	return `${Math.round(count / 1_000_000)}M`;
}

function formatCwd(cwd: string): string {
	const home = process.env.HOME || process.env.USERPROFILE;
	if (!home) return cwd;
	const relativeToHome = relative(resolve(home), resolve(cwd));
	const isInsideHome =
		relativeToHome === "" ||
		(relativeToHome !== ".." && !relativeToHome.startsWith(`..${sep}`) && !isAbsolute(relativeToHome));
	if (!isInsideHome) return cwd;
	return relativeToHome === "" ? "~" : `~${sep}${relativeToHome}`;
}

function sanitizeStatusText(text: string): string {
	return text.replace(/[\r\n\t]/g, " ").replace(/ +/g, " ").trim();
}

function collectTotals(entries: readonly SessionEntry[]): Totals {
	const totals: Totals = { input: 0, output: 0, cost: 0 };
	const add = (usage: TokenUsage) => {
		totals.input += usage.input;
		totals.output += usage.output;
		totals.cost += usage.cost.total;
	};

	for (const entry of entries) {
		if (entry.type === "usage") {
			add(entry.usage);
		} else if (entry.type === "message" && entry.message.role === "assistant") {
			add(entry.message.usage);
		} else if (entry.type === "message" && entry.message.role === "toolResult" && entry.message.usage) {
			add(entry.message.usage);
		} else if ((entry.type === "branch_summary" || entry.type === "compaction") && entry.usage) {
			add(entry.usage);
		}
	}

	return totals;
}

export default function contextTokensFooter(pi: ExtensionAPI) {
	// The factory is created once per session; keep the newest context so the
	// footer sees the current model and thinking level after they change.
	let current: ExtensionContext | undefined;

	const install = (ctx: ExtensionContext) => {
		current = ctx;
		if (ctx.mode !== "tui") return;

		ctx.ui.setFooter((tui, theme, footerData) => {
			const unsubscribe = footerData.onBranchChange(() => tui.requestRender());
			let cachedKey = "";
			let cachedTotals: Totals | undefined;

			// Usage totals and context usage scan the whole session, and render()
			// runs on every frame. Entries are append-only, so the length plus the
			// leaf and session ids identify an unchanged scan.
			const getTotals = (ctx: ExtensionContext): Totals => {
				const entries = ctx.sessionManager.getEntries();
				const key = `${ctx.sessionManager.getSessionId()}|${ctx.sessionManager.getLeafId()}|${entries.length}`;
				if (cachedTotals && key === cachedKey) return cachedTotals;
				cachedTotals = collectTotals(entries);
				cachedKey = key;
				return cachedTotals;
			};

			return {
				dispose: unsubscribe,
				invalidate() {},
				render(width: number): string[] {
					const ctx = current;
					if (!ctx) return [];

					const totals = getTotals(ctx);
					const contextUsage = ctx.getContextUsage();
					const contextWindow = contextUsage?.contextWindow ?? ctx.model?.contextWindow ?? 0;

					let pwd = formatCwd(ctx.sessionManager.getCwd());
					const branch = footerData.getGitBranch();
					if (branch) pwd = `${pwd} (${branch})`;
					const sessionName = ctx.sessionManager.getSessionName();
					if (sessionName) pwd = `${pwd} • ${sessionName}`;

					const stats: string[] = [];
					if (totals.input) stats.push(`↑${formatTokens(totals.input)}`);
					if (totals.output) stats.push(`↓${formatTokens(totals.output)}`);

					const usingSubscription = ctx.model?.provider === "kimi-coding";
					if (totals.cost || usingSubscription) {
						stats.push(`$${totals.cost.toFixed(3)}${usingSubscription ? " (sub)" : ""}`);
					}

					// The whole point of the extension: tokens, not percent.
					const tokens = contextUsage?.tokens;
					const contextDisplay = `${
						tokens === null || tokens === undefined ? "?" : formatTokens(tokens)
					}/${formatTokens(contextWindow)}`;
					const percent = contextUsage?.percent;
					stats.push(
						percent !== null && percent !== undefined && percent > 90
							? theme.fg("error", contextDisplay)
							: percent !== null && percent !== undefined && percent > 70
								? theme.fg("warning", contextDisplay)
								: contextDisplay,
					);

					let statsLeft = stats.join(" ");
					let statsLeftWidth = visibleWidth(statsLeft);
					if (statsLeftWidth > width) {
						statsLeft = truncateToWidth(statsLeft, width, "...");
						statsLeftWidth = visibleWidth(statsLeft);
					}

					const minPadding = 2;
					let rightSide = ctx.model?.id || "no-model";
					if (ctx.model?.reasoning) {
						const thinkingLevel = ctx.thinkingLevel || "off";
						rightSide =
							thinkingLevel === "off"
								? `${rightSide} • thinking off`
								: `${rightSide} • ${thinkingLevel}`;
					}
					if (footerData.getAvailableProviderCount() > 1 && ctx.model) {
						const withProvider = `(${ctx.model.provider}) ${rightSide}`;
						if (statsLeftWidth + minPadding + visibleWidth(withProvider) <= width) {
							rightSide = withProvider;
						}
					}

					const rightSideWidth = visibleWidth(rightSide);
					let statsLine: string;
					if (statsLeftWidth + minPadding + rightSideWidth <= width) {
						const padding = " ".repeat(width - statsLeftWidth - rightSideWidth);
						statsLine = statsLeft + padding + rightSide;
					} else {
						const availableForRight = width - statsLeftWidth - minPadding;
						if (availableForRight > 0) {
							const truncatedRight = truncateToWidth(rightSide, availableForRight, "");
							const padding = " ".repeat(
								Math.max(0, width - statsLeftWidth - visibleWidth(truncatedRight)),
							);
							statsLine = statsLeft + padding + truncatedRight;
						} else {
							statsLine = statsLeft;
						}
					}

					const lines = [
						truncateToWidth(theme.fg("dim", pwd), width, theme.fg("dim", "...")),
						theme.fg("dim", statsLeft) + theme.fg("dim", statsLine.slice(statsLeft.length)),
					];

					const statuses = footerData.getExtensionStatuses();
					if (statuses.size > 0) {
						const statusLine = Array.from(statuses.entries())
							.sort(([a], [b]) => a.localeCompare(b))
							.map(([, text]) => sanitizeStatusText(text))
							.join(" ");
						lines.push(truncateToWidth(statusLine, width, theme.fg("dim", "...")));
					}
					return lines;
				},
			};
		});
	};

	pi.on("session_start", (_event, ctx) => install(ctx));
	// Reinstall to pick up the fresh context snapshot and force a redraw.
	pi.on("model_select", (_event, ctx) => install(ctx));
	pi.on("thinking_level_select", (_event, ctx) => install(ctx));
	pi.on("session_compact", (_event, ctx) => install(ctx));
}
