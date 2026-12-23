/**
 * Text filters are sent to the API as `operator:value`, for example `starts_with:win`.
 *
 * A value without a known operator (such as a link or bookmark made before operators existed)
 * uses the filter's default, which is "contains" for nearly every filter. Only the first
 * `operator:` is read, so a value can itself contain colons.
 *
 * Shared by the filter popover and the SQL builder, so it must not import server code.
 */
export const TEXT_FILTER_OPERATORS = [
    { value: "contains", label: "Contains" },
    { value: "not_contains", label: "Doesn't contain" },
    { value: "equals", label: "Equal to" },
    { value: "not_equals", label: "Not equal to" },
    { value: "starts_with", label: "Starts with" },
    { value: "ends_with", label: "Ends with" }
] as const;

export type TextFilterOperator = typeof TEXT_FILTER_OPERATORS[number]["value"];

export interface TextFilter {
    operator: TextFilterOperator;
    value: string;
}

const OPERATORS = new Set<string>(TEXT_FILTER_OPERATORS.map((o) => o.value));

export function isTextFilterOperator(value: unknown): value is TextFilterOperator {
    return typeof value === "string" && OPERATORS.has(value);
}

/**
 * Reads a filter value from a request or the table state. Returns null when there's nothing
 * to filter by.
 */
export function parseTextFilter(raw: unknown, defaultOperator: TextFilterOperator = "contains"): TextFilter | null {
    if (typeof raw !== "string" || raw === "") {
        return null;
    }

    const separator = raw.indexOf(":");
    const prefix = separator > 0 ? raw.slice(0, separator) : "";

    if (isTextFilterOperator(prefix)) {
        const value = raw.slice(separator + 1);
        return value === "" ? null : { operator: prefix, value };
    }
    return { operator: defaultOperator, value: raw }
}

/**
 * Turns an operator and value into the string sent to the API. An empty value clears the filter.
 */
export function encodeTextFilter(operator: TextFilterOperator, value: string): string {
    return value === "" ? "" : `${operator}:${value}`;
}

/**
 * How a filter reads on its button, for example `starts with "win"`.
 */
export function describeTextFilter(raw: unknown): string {
    const filter = parseTextFilter(raw);
    if (!filter) {
        return "";
    }
    const label = TEXT_FILTER_OPERATORS.find((o) => o.value === filter.operator)!.label.toLowerCase();
    return `${label} "${filter.value}"`;
}
