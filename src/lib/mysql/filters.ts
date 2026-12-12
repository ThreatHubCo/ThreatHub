type ComparisonOperator = "=" | ">" | "<";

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

    like(column: string, value?: string): this {
        if (value) {
            this.add(`${column} LIKE ?`, `%${value}%`);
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