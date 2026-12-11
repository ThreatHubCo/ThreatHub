import { pool } from "../mysql";
import { WhereBuilder } from "../mysql/filters";

export const REPORT_CATEGORY_SORTABLE_COLUMNS = new Set([
    "id",
    "created_at",
    "updated_at",
    "name"
]);

const SELECT_COLUMNS = `
    id,
    created_at,
    updated_at,
    name,
    description
`;

export async function getAllReportCategories(): Promise<any[]> {
    const [rows] = await pool.query<any[]>(`
        SELECT ${SELECT_COLUMNS}
        FROM report_categories
        ORDER BY name ASC
    `);

    return rows;
}

export async function getReportCategoriesPaged(
    name?: string,
    sortBy = "name",
    sortDir: "asc" | "desc" = "asc",
    page = 1,
    pageSize = 20
): Promise<{
    categories: any[];
    totalPages: number;
    totalItems: number;
}> {
    const where = new WhereBuilder().like("report_categories.name", name);
    const { sql: whereClause, params } = where.build();

    const column = REPORT_CATEGORY_SORTABLE_COLUMNS.has(sortBy) ? sortBy : "name";
    const direction = sortDir === "desc" ? "DESC" : "ASC";
    const offset = (page - 1) * pageSize;

    const [rows] = await pool.query<any[]>(`
        SELECT ${SELECT_COLUMNS}
        FROM report_categories
        ${whereClause}
        ORDER BY report_categories.${column} ${direction}, report_categories.id ASC
        LIMIT ? OFFSET ?
    `, [...params, pageSize, offset]);

    const [[{ total }]] = await pool.query<any[]>(
        `SELECT COUNT(*) AS total FROM report_categories ${whereClause}`,
        params
    );

    return {
        categories: rows,
        totalItems: total,
        totalPages: Math.ceil(total / pageSize)
    };
}
