import mysql, { Pool } from "mysql2/promise";

if (!global.mysqlPool) {
    global.mysqlPool = mysql.createPool({
        host: process.env.MYSQL_HOST,
        user: process.env.MYSQL_USER,
        password: process.env.MYSQL_PASSWORD,
        database: process.env.MYSQL_DATABASE,
        port: Number(process.env.MYSQL_PORT)
    });
}

export const pool: Pool = global.mysqlPool;

if (!global.reportMysqlPool) {
    global.reportMysqlPool = mysql.createPool({
        host: process.env.MYSQL_HOST,
        user: process.env.MYSQL_REPORT_USER,
        password: process.env.MYSQL_REPORT_PASSWORD,
        database: process.env.MYSQL_DATABASE,
        port: Number(process.env.MYSQL_PORT)
    });
}

export const reportPool: Pool = global.reportMysqlPool;

/**
 * The longest a report query may run for, in milliseconds. Reports run SQL written by agents,
 * so without a limit one slow query could tie up MySQL for the web app and the Ingestor.
 */
export const REPORT_MAX_EXECUTION_MS = Math.max(1000, Number(process.env.MYSQL_REPORT_MAX_EXECUTION_MS) || 30000);

if (!global.reportMysqlPoolConfigured) {
    global.reportMysqlPoolConfigured = true;

    // MySQL aborts SELECT statements on this connection that run longer than the limit.
    // This runs before the connection is handed out, so it applies to every report query.
    global.reportMysqlPool.on("connection", (connection) => {
        connection.query(`SET SESSION max_execution_time = ${REPORT_MAX_EXECUTION_MS}`, (err) => {
            if (err) {
                console.error("Failed to set max_execution_time on the report connection:", err);
            }
        });
    });
}

/**
 * Runs a report query on the restricted report connection, with the execution time limit.
 * The client side timeout is a fallback in case the server side limit doesn't apply.
 */
export function executeReportQuery(sql: string) {
    return reportPool.execute({ sql, timeout: REPORT_MAX_EXECUTION_MS + 5000 });
}

export async function updateById<T extends object>(
    table: string,
    id: number,
    data: Partial<T>,
    idColumn: string = "id"
): Promise<number> {
    const fields: string[] = [];
    const values: any[] = [];

    Object.entries(data).forEach(([key, value]) => {
        if (value !== undefined) {
            fields.push(`${key} = ?`);
            values.push(value);
        }
    });

    if (!fields.length) return 0;

    values.push(id);

    const [result] = await pool.query(
        `UPDATE \`${table}\` SET ${fields.join(", ")} WHERE \`${idColumn}\` = ?`,
        values
    );

    return (result as any).affectedRows || 0;
}