import { AgentPermission, hasPermission } from "@/lib/agents/permissions";
import { withApiHandler } from "@/lib/api";
import { pool } from "@/lib/mysql";

/** Runs the query only if the agent has the permission, otherwise returns no rows. */
async function queryIf(allowed: boolean, sql: string): Promise<any[]> {
    if (!allowed) {
        return [];
    }
    const [rows] = await pool.execute(sql);
    return rows as any[];
}

// Every agent can open the dashboard, so each section only includes data the agent could see elsewhere
export default withApiHandler(async (req, res, session) => {
    const canViewDevices = hasPermission(session, AgentPermission.DEVICE_VIEW_TAB);
    const canViewSoftware = hasPermission(session, AgentPermission.SOFTWARE_VIEW_TAB);
    const canViewVulns = hasPermission(session, AgentPermission.VULN_VIEW_TAB);
    const canViewLogs = hasPermission(session, AgentPermission.BACKEND_LOGS_VIEW);

    const topDevices = await queryIf(canViewDevices, `
        SELECT 
            d.id,
            d.dns_name,
            d.os_platform,
            COUNT(*) AS critical_cve_count
        FROM device_vulnerabilities dv
        INNER JOIN vulnerabilities v ON v.id = dv.vulnerability_id
        INNER JOIN devices d ON d.id = dv.device_id
        WHERE v.severity = 'Critical'
        GROUP BY d.id
        ORDER BY critical_cve_count DESC
        LIMIT 5
    `);

    const topSoftware = await queryIf(canViewSoftware, `
        SELECT 
            s.id,
            COALESCE(s.formatted_name, s.name) AS name,
            COALESCE(s.formatted_vendor, s.vendor) AS vendor,
            COUNT(DISTINCT dv.vulnerability_id) AS cve_count,
            COUNT(DISTINCT CASE WHEN v.severity = 'Critical' THEN dv.vulnerability_id END) AS critical_count
        FROM device_vulnerabilities dv
        INNER JOIN software s ON s.id = dv.software_id
        INNER JOIN vulnerabilities v ON v.id = dv.vulnerability_id
        WHERE dv.status IN ('OPEN', 'RE_OPENED')
        GROUP BY s.id
        ORDER BY critical_count DESC, cve_count DESC
        LIMIT 5
    `);

    const cveBreakdown = await queryIf(canViewVulns, `
        SELECT
            COUNT(DISTINCT CASE WHEN v.severity = 'Critical' THEN v.id END) AS total_critical,
            COUNT(DISTINCT CASE WHEN v.severity = 'High' THEN v.id END) AS total_high,
            COUNT(DISTINCT CASE WHEN v.severity = 'Medium' THEN v.id END) AS total_medium,
            COUNT(DISTINCT CASE WHEN v.severity = 'Low' THEN v.id END) AS total_low,
            COUNT(DISTINCT v.id) AS total
        FROM vulnerabilities v
        INNER JOIN device_vulnerabilities dv ON dv.vulnerability_id = v.id
    `);

    const osBreakdown = await queryIf(canViewDevices, `
        SELECT 
            d.os_platform,
            COUNT(DISTINCT d.id) AS total_devices,
            COUNT(DISTINCT dv.device_id) AS vulnerable_devices
        FROM devices d
        LEFT JOIN device_vulnerabilities dv ON dv.device_id = d.id
        GROUP BY d.os_platform
        ORDER BY total_devices DESC
    `);

    const recentLogs = await queryIf(canViewLogs, "SELECT * FROM backend_logs WHERE level IN ('ERROR') ORDER BY created_at DESC LIMIT 20");

    res.status(200).json({
        cveBreakdown,
        osBreakdown,
        topDevices,
        topSoftware,
        recentLogs
    });

}, {
    methods: ["GET"],
    authRequired: true
});