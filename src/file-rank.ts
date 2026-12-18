import type { FffFileCandidate } from "./fff-types.ts";

/**
 * Client-side re-ranking on top of fff's native fuzzy file search.
 *
 * fff scores substring matches inside camelCase names ("ardoqLink.ts") at least
 * as high as a file whose name *is* the query ("Link.tsx"), and leaves large
 * groups of equal scores in arbitrary order. For bare file-name queries we pull
 * a wider candidate window, add exact-name files via a case-insensitive glob
 * (so they are found even when fuzzy ranking buries them), and sort by name tier.
 */

/** How many fuzzy candidates to pull from fff before re-ranking. */
export const RERANK_WINDOW = 500;
/** Cap on extra exact-name candidates added via glob. */
export const NAME_GLOB_LIMIT = 100;

const FILE_NAME_QUERY = /^[A-Za-z0-9_.\-@$+]+$/;

/**
 * Returns the lower-cased query when it looks like a bare file name
 * (no path separators, whitespace, or `:line` suffix), otherwise null.
 * A trailing dot (`Link.`) is ignored.
 */
export function fileNameQuery(query: string): string | null {
	const trimmed = query.trim().replace(/\.+$/, "");
	if (trimmed.length < 2 || !FILE_NAME_QUERY.test(trimmed)) return null;
	return trimmed.toLowerCase();
}

/** `link` -> `** /[lL][iI][nN][kK]{,.*}` (without the space): exact name, with or without extensions. */
export function caseInsensitiveNameGlob(nameQuery: string): string {
	let pattern = "";
	for (const char of nameQuery) {
		const lower = char.toLowerCase();
		const upper = char.toUpperCase();
		pattern += lower !== upper ? `[${lower}${upper}]` : char;
	}
	return `**/${pattern}{,.*}`;
}

/** 0 = name or stem equals query (or learned pick), 1 = name starts with `query.`, 2 = everything else. */
export function nameTier(candidate: FffFileCandidate, nameQuery: string): number {
	if ((candidate.score?.comboMatchBoost ?? 0) > 0) return 0;
	const fileName = (candidate.item.fileName || candidate.item.relativePath.split("/").pop() || "").toLowerCase();
	const stem = fileName.replace(/\.[^.]+$/, "");
	if (fileName === nameQuery || stem === nameQuery) return 0;
	if (fileName.startsWith(`${nameQuery}.`)) return 1;
	return 2;
}

/** Appends `extra` candidates whose path is not already present. */
export function mergeCandidates(primary: FffFileCandidate[], extra: FffFileCandidate[]): FffFileCandidate[] {
	if (extra.length === 0) return primary;
	const seen = new Set(primary.map((candidate) => candidate.item.relativePath));
	const merged = [...primary];
	for (const candidate of extra) {
		if (seen.has(candidate.item.relativePath)) continue;
		seen.add(candidate.item.relativePath);
		merged.push(candidate);
	}
	return merged;
}

/**
 * Stable sort: name tier (bare file-name queries only), then fff score,
 * then shorter path, then fff's original order.
 */
export function rankCandidates(candidates: FffFileCandidate[], query: string): FffFileCandidate[] {
	const nameQuery = fileNameQuery(query);
	return candidates
		.map((candidate, index) => ({
			candidate,
			index,
			tier: nameQuery ? nameTier(candidate, nameQuery) : 0,
			total: candidate.score?.total ?? Number.NEGATIVE_INFINITY,
		}))
		.sort((a, b) =>
			a.tier - b.tier
			|| b.total - a.total
			|| a.candidate.item.relativePath.length - b.candidate.item.relativePath.length
			|| a.index - b.index)
		.map((entry) => entry.candidate);
}
