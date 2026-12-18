import assert from "node:assert/strict";
import test from "node:test";
import { caseInsensitiveNameGlob, fileNameQuery, mergeCandidates, nameTier, rankCandidates } from "../src/file-rank.ts";
import type { FffFileCandidate } from "../src/fff-types.ts";

function candidate(relativePath: string, total?: number, comboMatchBoost = 0): FffFileCandidate {
	return {
		item: { relativePath, fileName: relativePath.split("/").pop() ?? relativePath } as FffFileCandidate["item"],
		score: total === undefined ? undefined : {
			total, baseScore: total, filenameBonus: 0, specialFilenameBonus: 0, frecencyBoost: 0,
			distancePenalty: 0, currentFilePenalty: 0, comboMatchBoost, exactMatch: false, matchType: "fuzzy",
		} as FffFileCandidate["score"],
	};
}

const paths = (list: FffFileCandidate[]) => list.map((c) => c.item.relativePath);

test("fileNameQuery accepts bare names only", () => {
	assert.equal(fileNameQuery("Link"), "link");
	assert.equal(fileNameQuery("Link."), "link");
	assert.equal(fileNameQuery("Link.tsx"), "link.tsx");
	assert.equal(fileNameQuery("use-thing_2"), "use-thing_2");
	assert.equal(fileNameQuery("link/Link"), null);
	assert.equal(fileNameQuery("Link.tsx:42"), null);
	assert.equal(fileNameQuery("src Link"), null);
	assert.equal(fileNameQuery("a"), null);
	assert.equal(fileNameQuery("*.ts"), null);
});

test("caseInsensitiveNameGlob builds per-letter classes", () => {
	assert.equal(caseInsensitiveNameGlob("link"), "**/[lL][iI][nN][kK]{,.*}");
	assert.equal(caseInsensitiveNameGlob("a-1.ts"), "**/[aA]-1.[tT][sS]{,.*}");
});

test("nameTier", () => {
	assert.equal(nameTier(candidate("a/Link.tsx"), "link"), 0);
	assert.equal(nameTier(candidate("a/link"), "link"), 0);
	assert.equal(nameTier(candidate("a/Link.tsx"), "link.tsx"), 0);
	assert.equal(nameTier(candidate("a/Link.test.tsx"), "link"), 1);
	assert.equal(nameTier(candidate("a/Link.test.tsx"), "link.test"), 0);
	assert.equal(nameTier(candidate("a/ardoqLink.ts"), "link"), 2);
	assert.equal(nameTier(candidate("a/ardoqLink.ts", 10, 300), "link"), 0, "learned picks stay on top");
});

test("rankCandidates orders by tier, score, path length, original order", () => {
	const ranked = rankCandidates([
		candidate("x/ardoqLink.ts", 84),
		candidate("x/Link.test.tsx", 80),
		candidate("very/long/path/Link.tsx", 79),
		candidate("short/Link.tsx", 79),
		candidate("glob/only/link.ts"),
	], "Link");
	assert.deepEqual(paths(ranked), ["short/Link.tsx", "very/long/path/Link.tsx", "glob/only/link.ts", "x/Link.test.tsx", "x/ardoqLink.ts"]);
});

test("rankCandidates only breaks ties for non-name queries", () => {
	const ranked = rankCandidates([candidate("aaaa/b.ts", 50), candidate("a/b.ts", 50), candidate("z/Link.tsx", 40)], "src/b");
	assert.deepEqual(paths(ranked), ["a/b.ts", "aaaa/b.ts", "z/Link.tsx"]);
});

test("mergeCandidates dedupes by path and keeps primary entries", () => {
	const primary = [candidate("a.ts", 10)];
	const merged = mergeCandidates(primary, [candidate("a.ts", 0), candidate("b.ts", 0)]);
	assert.deepEqual(paths(merged), ["a.ts", "b.ts"]);
	assert.equal(merged[0]?.score?.total, 10);
});
