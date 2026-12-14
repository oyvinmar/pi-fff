// Opt-in to pi-tool-display rendering without depending on it.
//
// Mirrors pi-tool-display's tool-display-api-consumer.js. Both sides talk through
// globalThis symbols, so this works whether or not pi-tool-display is installed and
// regardless of which extension loads first. Without pi-tool-display the calls are
// no-ops and tools keep their own renderers.

const TOOL_DISPLAY_API_KEY = Symbol.for("pi-tool-display.api.v1");
const TOOL_DISPLAY_PENDING_DECORATIONS_KEY = Symbol.for("pi-tool-display.pendingDecorations.v1");
const TOOL_DISPLAY_EXTERNAL_OWNERS_KEY = Symbol.for("pi-tool-display.externalToolOwners.v1");

export const TOOL_DISPLAY_OWNER = "pi-fff";

export type ToolDisplayAdapter = {
	kind?: "read" | "edit" | "mcp" | "search" | "generic";
	overrideExistingRenderers?: boolean;
	searchUnit?: string;
	searchUnitPlural?: string;
};

type ToolDisplayApi = {
	version: 1;
	decorateTool<T extends object>(tool: T, adapter?: ToolDisplayAdapter): T;
};

type ToolDisplayGlobals = {
	[TOOL_DISPLAY_API_KEY]?: ToolDisplayApi;
	[TOOL_DISPLAY_PENDING_DECORATIONS_KEY]?: Array<{ tool: object; adapter?: ToolDisplayAdapter }>;
	[TOOL_DISPLAY_EXTERNAL_OWNERS_KEY]?: Map<string, string>;
};

const globals = globalThis as typeof globalThis & ToolDisplayGlobals;

/**
 * Tell pi-tool-display that pi-fff registers the built-in tool `toolName` itself, so
 * pi-tool-display skips its own override instead of conflicting. Only takes effect
 * when pi-fff loads before pi-tool-display.
 */
export function claimBuiltInToolDisplay(toolName: string): void {
	const existing = globals[TOOL_DISPLAY_EXTERNAL_OWNERS_KEY];
	const owners = existing instanceof Map ? existing : new Map<string, string>();
	owners.set(toolName, TOOL_DISPLAY_OWNER);
	globals[TOOL_DISPLAY_EXTERNAL_OWNERS_KEY] = owners;
}

/**
 * Apply pi-tool-display's renderers to `tool`. If pi-tool-display hasn't loaded yet,
 * queue the tool; pi-tool-display decorates it in place when it loads.
 */
export function decorateToolForDisplay<T extends object>(tool: T, adapter: ToolDisplayAdapter): T {
	const api = globals[TOOL_DISPLAY_API_KEY];
	if (api?.version === 1 && typeof api.decorateTool === "function") {
		try {
			return api.decorateTool(tool, adapter);
		} catch {
			return tool;
		}
	}

	const existing = globals[TOOL_DISPLAY_PENDING_DECORATIONS_KEY];
	const queue = Array.isArray(existing) ? existing : [];
	queue.push({ tool, adapter });
	globals[TOOL_DISPLAY_PENDING_DECORATIONS_KEY] = queue;
	return tool;
}
