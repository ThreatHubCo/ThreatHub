import { AgentPermission } from "@/lib/agents/permissions";
import { withApiHandler } from "@/lib/api";
import { executeReportQuery } from "@/lib/mysql";
import { basicSqlQueryValidation } from "@/lib/utils/utils";

export default withApiHandler(async (req, res) => {
    const { sql } = req.body;

    if (!sql || typeof sql !== "string") {
        return res.status(400).json({ error: "SQL query is required" });
    }

    try {
        basicSqlQueryValidation(sql);
    } catch (e) {
        return res.status(400).json({ error: e.message });
    }

    try {
        const [rows] = await executeReportQuery(sql.trim());

        res.status(200).json({ rows });
    } catch (e: any) {
        // Report authors need MySQL's message to fix their query, and it only describes SQL they wrote
        // themselves on the restricted report connection. Anything that isn't a MySQL query error
        // (connection failures etc.) gets a generic message.
        console.error("Report preview failed:", e);

        const isQueryError = typeof e?.sqlMessage === "string" && e.code !== "ECONNREFUSED" && !e.fatal;

        res.status(400).json({ error: isQueryError ? e.sqlMessage : "Failed to run query" });
    }
}, {
    methods: ["POST"],
    authRequired: true,
    requiredPermissions: [AgentPermission.REPORT_CREATE]
});