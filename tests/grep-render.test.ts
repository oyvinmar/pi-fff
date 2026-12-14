import assert from "node:assert/strict";
import test from "node:test";
import type { Theme } from "@earendil-works/pi-coding-agent";
import { formatGrepSummary, renderGrepCall, renderGrepResult, summarizeGrepResult } from "../src/grep-render.ts";

const plainTheme = {
	fg: (_color: string, text: string) => text,
	bold: (text: string) => text,
} as unknown as Theme;

function render(component: { render(width: number): readonly string[] }): string {
	return component.render(200).map((line) => line.trimEnd()).join("\n");
}

const fffResult = {
	content: [{ type: "text", text: "src/a.ts:1: one\nsrc/a.ts:4: two\nsrc/b.ts:9: three" }],
	details: { matchCount: 3, fileCount: 2, nextCursor: null },
};

test("summarizeGrepResult uses FFF match and file counts", () => {
	assert.deepEqual(summarizeGrepResult(fffResult), { matches: 3, files: 2, more: false, error: null });
});

test("summarizeGrepResult counts match lines for built-in grep fallbacks", () => {
	const fallback = {
		content: [{ type: "text", text: "a.ts:1: one\na.ts-2- context\nb.ts:3: two" }],
		details: { matchLimitReached: 2 },
	};
	assert.deepEqual(summarizeGrepResult(fallback), { matches: 2, files: 2, more: true, error: null });
});

test("formatGrepSummary pluralizes and reports more results", () => {
	assert.equal(formatGrepSummary({ matches: 0, files: 0, more: false, error: null }), "No matches");
	assert.equal(formatGrepSummary({ matches: 1, files: 1, more: false, error: null }), "1 match in 1 file");
	assert.equal(formatGrepSummary({ matches: 5, files: 2, more: true, error: null }), "5 matches in 2 files, more available");
});

test("renderGrepCall shows pattern, scope and filters", () => {
	const text = render(renderGrepCall({ pattern: "foo", path: "src", glob: "*.ts", limit: 10 }, plainTheme));
	assert.equal(text, "grep /foo/ in src (*.ts) limit 10");
});

test("renderGrepResult collapses to a summary and expands to the full output", () => {
	const keyHint = (_id: string, description: string) => `ctrl+o ${description}`;
	const collapsed = render(renderGrepResult(fffResult, { expanded: false, isPartial: false }, plainTheme, { keyHint }));
	assert.equal(collapsed, "3 matches in 2 files (ctrl+o to expand)");

	const expanded = render(renderGrepResult(fffResult, { expanded: true, isPartial: false }, plainTheme, { keyHint }));
	assert.equal(expanded, "3 matches in 2 files\nsrc/a.ts:1: one\nsrc/a.ts:4: two\nsrc/b.ts:9: three");
});

test("renderGrepResult shows errors and progress", () => {
	const failed = { content: [{ type: "text", text: "grep failed: bad scope" }], details: { error: "Path not found: nope" } };
	assert.equal(render(renderGrepResult(failed, { expanded: false, isPartial: false }, plainTheme)), "Path not found: nope");
	assert.equal(render(renderGrepResult(fffResult, { expanded: false, isPartial: true }, plainTheme)), "searching…");
});
