import { parseSelectFilter } from "../utils/selectFilter";
import { parseTextFilter, TextFilterOperator } from "../utils/textFilter";

type ComparisonOperator = "=" | ">" | "<";

/**
 * Escapes LIKE wildcards so `%` and `_` in a filter match themselves. `!` is used as the
 * escape character rather than a backslash, which MySQL's NO_BACKSLASH_ESCAPES mode would break.
 */
export function escapeLike(value: string): string {
    return value.replace(/[!%_]/g, (c) => `!${c}`);
}

/**
 * Builds the SQL for a select filter: one value or several (see utils/selectFilter). A row
 * matches if the column is any of them. Returns null when there's nothing to filter by.
 */
export function oneOfCondition(column: string, raw: unknown): { sql: string; params: string[] } | null {
    const values = parseSelectFilter(raw);

    if (values.length === 0) {
        return null;
    }
    if (values.length === 1) {
        return { sql: `${column} = ?`, params: values };
    }
    return { sql: `${column} IN (${values.map(() => "?").join(", ")})`, params: values };
}

/**
 * Builds the SQL for a text filter (see utils/textFilter for the format). With more than one
 * column, a positive filter matches if any column matches, and a negative one only if none do.
 * Negative filters keep rows where the column is NULL, since a missing value isn't equal to,
 * and doesn't contain, the text.
 *
 * Returns null when there's nothing to filter by.
 */
export function textCondition(
    columns: string | string[],
    raw: unknown,
    defaultOperator: TextFilterOperator = "contains"
): { sql: string; params: string[] } | null {
    const filter = parseTextFilter(raw, defaultOperator);
    if (!filter) {
        return null;
    }

    const list = Array.isArray(columns) ? columns : [columns];
    const escaped = escapeLike(filter.value);

    const [template, param, negative] = ({
        contains: ["{c} LIKE ? ESCAPE '!'", `%${escaped}%`, false],
        not_contains: ["({c} IS NULL OR {c} NOT LIKE ? ESCAPE '!')", `%${escaped}%`, true],
        equals: ["{c} = ?", filter.value, false],
        not_equals: ["({c} IS NULL OR {c} <> ?)", filter.value, true],
        starts_with: ["{c} LIKE ? ESCAPE '!'", `${escaped}%`, false],
        ends_with: ["{c} LIKE ? ESCAPE '!'", `%${escaped}`, false]
    } as const)[filter.operator];

    const parts = list.map((column) => template.replaceAll("{c}", column));
    const sql = parts.length === 1 ? parts[0] : `(${parts.join(negative ? " AND " : " OR ")})`;

    return { sql, params: list.map(() => param) };
}

/**
 * Normalise a sort direction to a fixed SQL keyword.
 *
 * Sort directions can't be bound as query parameters, so they get interpolated into
 * ORDER BY clauses. Always pass them through this so a raw request value can never
 * reach the SQL, whatever the caller's TypeScript type claims.
 */
export function sortDirection(dir: unknown): "ASC" | "DESC" {
    return typeof dir === "string" && dir.toLowerCase() === "asc" ? "ASC" : "DESC";
}

export class WhereBuilder {
    private conditions: string[] = [];
    private params: unknown[] = [];

    add(condition: string, ...params: unknown[]): this {
        this.conditions.push(condition);
        this.params.push(...params);

        return this;
    }

    addIf(condition: boolean, sql: string, ...params: unknown[]): this {
        if (condition) {
            this.add(sql, ...params);
        }
        return this;
    }

    /**
     * Adds a text filter: contains, equal to, starts with and so on (see textCondition).
     * Give several columns to match against any of them.
     */
    like(columns: string | string[], value?: unknown, defaultOperator?: TextFilterOperator): this {
        const condition = textCondition(columns, value, defaultOperator);
        if (condition) {
            this.add(condition.sql, ...condition.params);
        }
        return this;
    }

    /**
     * Adds a select filter, matching any of the chosen values (see oneOfCondition).
     */
    oneOf(column: string, value: unknown): this {
        const condition = oneOfCondition(column, value);
        if (condition) {
            this.add(condition.sql, ...condition.params);
        }
        return this;
    }

    equals(column: string, value: unknown): this {
        if (value) {
            this.add(`${column} = ?`, value);
        }
        return this;
    }

    numberFilter(column: string, value?: string): this {
        if (!value) {
            return this;
        }

        const operator = value[0] as ComparisonOperator;
        const number = Number(value.slice(1));

        if (!["=", ">", "<"].includes(operator) || Number.isNaN(number)) {
            return this;
        }

        this.add(`${column} ${operator} ?`, number);
        return this;
    }

    build(clause: "WHERE" | "HAVING" = "WHERE"): {
        sql: string;
        params: unknown[];
        conditions: string[];
    } {
        return {
            sql: this.conditions.length ? `${clause} ${this.conditions.join(" AND ")}` : "",
            params: [...this.params],
            conditions: [...this.conditions]
        };
    }
}