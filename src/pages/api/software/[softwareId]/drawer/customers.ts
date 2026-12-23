import { AgentPermission } from "@/lib/agents/permissions";
import { withApiHandler } from "@/lib/api";
import { pool } from "@/lib/mysql";

export default withApiHandler(async (req, res, session) => {
    const { softwareId } = req.query;

    if (!softwareId) {
        return res.status(400).json({ error: "Missing software identifier" });
    }

    const sql = `
        SELECT 
            c.id, 
            c.name, 
            c.tenant_id, 
            c.supports_csp,
            COUNT(DISTINCT dv.device_id) AS affected_devices
        FROM customers c
        INNER JOIN device_vulnerabilities dv ON dv.customer_id = c.id
        WHERE dv.software_id = ? 
        AND dv.status IN ('OPEN', 'RE_OPENED')
        AND c.deleted_at IS NULL
        GROUP BY c.id
        ORDER BY c.name
    `;

    const [rows] = await pool.query(sql, [Number(softwareId)]);
    // COUNT comes back from MySQL as a string
    const result = (rows as any[]).map(row => ({ ...row, affected_devices: Number(row.affected_devices) }));

    return res.status(200).json(result);
}, {
    methods: ["GET"],
    authRequired: true,
    requiredPermissions: [AgentPermission.SOFTWARE_VIEW_TAB]
});