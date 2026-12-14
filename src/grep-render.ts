// Compact renderer for the FFF-backed grep tool.
//
// Collapsed: the call line plus a one-line summary ("12 matches in 3 files").
// Expanded: the summary plus the full grep output.
import type { Theme, ToolRenderResultOptions } from "@earendil-works/pi-coding-agent";
import { Text } from "@earendil-works/pi-tui";

export type GrepRenderArgs = {
	pattern?: string;
	path?: string;
	glob?: string;
	constraints?: string;
	mode?: string;
	outputMode?: string;
	limit?: number;
};

// The parts of pi's ToolRenderContext this renderer reads.
type GrepRenderContext = {
	isError?: boolean;
	keyHint?(keybinding: string, description: string): string;
};

type GrepRenderResult = {
	content?: Array<{ type: string; text?: string }>;
	details?: unknown;
};

export type GrepSummary = {
	matches: number;
	files: number;
	more: boolean;
	error: string | null;
};

// `path:12: text`, the match line format of both FFF grep and pi's built-in grep.
const MATCH_LINE = /^(.+?):(\d+): /;

function asRecord(value: unknown): Record<string, unknown> {
	return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function resultText(result: GrepRenderResult): string {
	return (result.content ?? [])
		.filter((part) => part.type === "text" && typeof part.text === "string")
		.map((part) => part.text)
		.join("\n")
		.trimEnd();
}

export function summarizeGrepResult(result: GrepRenderResult): GrepSummary {
	const details = asRecord(result.details);
	const error = typeof details.error === "string" ? details.error : null;
	const more = typeof details.nextCursor === "string" || typeof details.matchLimitReached === "number";

	// FFF results carry counts. Built-in grep fallbacks don't, so count match lines.
	if (typeof details.matchCount === "number" && typeof details.fileCount === "number") {
		return { matches: details.matchCount, files: details.fileCount, more, error };
	}

	const files = new Set<string>();
	let matches = 0;
	for (const line of resultText(result).split("\n")) {
		const match = MATCH_LINE.exec(line);
		if (!match) continue;
		matches += 1;
		files.add(match[1]!);
	}
	return { matches, files: files.size, more, error };
}

function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
	return `${count} ${count === 1 ? singular : pluralForm}`;
}

export function formatGrepSummary(summary: GrepSummary): string {
	if (summary.matches === 0) return "No matches";
	const text = `${plural(summary.matches, "match", "matches")} in ${plural(summary.files, "file")}`;
	return summary.more ? `${text}, more available` : text;
}

export function renderGrepCall(args: GrepRenderArgs, theme: Theme): Text {
	let text = theme.fg("toolTitle", theme.bold("grep "));
	text += theme.fg("accent", `/${args.pattern ?? ""}/`);
	text += theme.fg("muted", ` in ${args.path || "."}`);
	if (args.glob) text += theme.fg("dim", ` (${args.glob})`);
	if (args.constraints) text += theme.fg("dim", ` [${args.constraints}]`);
	if (args.mode) text += theme.fg("dim", ` ${args.mode}`);
	if (args.outputMode && args.outputMode !== "content") text += theme.fg("dim", ` → ${args.outputMode}`);
	if (args.limit !== undefined) text += theme.fg("dim", ` limit ${args.limit}`);
	return new Text(text, 0, 0);
}

export function renderGrepResult(
	result: GrepRenderResult,
	options: ToolRenderResultOptions,
	theme: Theme,
	context?: GrepRenderContext,
): Text {
	if (options.isPartial) {
		return new Text(theme.fg("muted", "searching…"), 0, 0);
	}

	const output = resultText(result);
	const summary = summarizeGrepResult(result);
	if (context?.isError || summary.error) {
		return new Text(theme.fg("error", summary.error ?? output.split("\n")[0] ?? "grep failed"), 0, 0);
	}

	let text = theme.fg(summary.matches === 0 ? "muted" : "success", formatGrepSummary(summary));
	if (!options.expanded) {
		if (summary.matches > 0 && context?.keyHint) {
			text += theme.fg("dim", ` (${context.keyHint("app.tools.expand", "to expand")})`);
		}
		return new Text(text, 0, 0);
	}

	if (output) {
		text += `\n${output.split("\n").map((line) => theme.fg("toolOutput", line)).join("\n")}`;
	}
	return new Text(text, 0, 0);
}
