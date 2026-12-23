/**
 * Select filters can have several values, sent to the API comma-separated: `High,Critical`.
 * One value on its own works as it always has. Option values must not contain commas; all of
 * them are fixed names (severities, statuses, log levels, audit actions and the like).
 *
 * Shared by the filter popover and the SQL builder, so it must not import server code.
 */
export function parseSelectFilter(raw: unknown): string[] {
    const parts = Array.isArray(raw) ? raw : [raw];

    const values = parts
        .filter((part): part is string => typeof part === "string")
        .flatMap((part) => part.split(","))
        .map((value) => value.trim())
        .filter((value) => value !== "");

    return [...new Set(values)];
}

export function encodeSelectFilter(values: string[]): string {
    return parseSelectFilter(values).join(",");
}
