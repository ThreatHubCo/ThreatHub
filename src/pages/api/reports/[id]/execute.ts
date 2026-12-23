import { AgentPermission, hasPermission } from "@/lib/agents/permissions";
import { withApiHandler } from "@/lib/api";
import { AuditAction } from "@/lib/entities/AuditLog";
import { ExecuteReportAuditDetailsV1 } from "@/lib/entities/AuditLogDetails";
import { executeReportQuery, pool } from "@/lib/mysql";
import { createAuditLog } from "@/lib/repositories/auditLogs";

export default withApiHandler(async (req, res, session) => {
    const id = Number(req.query.id);

    const [rows]: any[] = await pool.execute("SELECT name, description, is_public, sql_query FROM reports WHERE id = ?", [Number(id)]);

    if (!rows || rows.length === 0) {
        return res.status(404).json({ error: "Report not found" });
    }

    if (!rows[0].is_public && !hasPermission(session, AgentPermission.REPORT_VIEW_HIDDEN)) {
        return res.status(403).json({ error: "You do not have permission to run this report" });
    }
    try {
        const [reportRows] = await executeReportQuery(rows[0].sql_query);

        await createAuditLog<ExecuteReportAuditDetailsV1>({
            agent_id: session.agent.id,
            action: AuditAction.EXECUTE_REPORT,
            row_id: Number(id),
            details_version: 1,
            details: {
                name: rows[0].name,
                description: rows[0].description || "",
                is_public: rows[0].is_public
            }
        });

        res.status(200).json({ rows: reportRows });
    } catch (e: any) {
        console.error(`Failed to execute report ${id}:`, e);
        res.status(500).json({ error: "Failed to run report" });
    }
}, {
    methods: ["POST"],
    requiredPermissions: [AgentPermission.REPORT_VIEW_TAB]
});