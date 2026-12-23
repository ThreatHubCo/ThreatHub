import { AgentPermission } from "@/lib/agents/permissions";
import { AuditAction } from "@/lib/entities/AuditLog";
import { RemoveAgentPasswordAuditDetailsV1 } from "@/lib/entities/AuditLogDetails";
import { getAgentById, updateAgent } from "@/lib/repositories/agents";
import { createAuditLog } from "@/lib/repositories/auditLogs";
import { sanitize } from "@/lib/utils/sanitize";
import { withApiHandler } from "../../../../../lib/api";

export default withApiHandler(async (req, res, session) => {
    const { id } = req.query;

    const agent = await getAgentById(Number(id));
    if (!agent) {
        return res.status(404).json({ error: "Agent not found" });
    }

    const updatedAgent = await updateAgent(Number(id), { password: null });

    await createAuditLog<RemoveAgentPasswordAuditDetailsV1>({
        agent_id: session.agent.id,
        action: AuditAction.REMOVE_AGENT_PASSWORD,
        row_id: agent.id,
        details_version: 1,
        details: {
            display_name: agent.display_name,
            email: agent.email
        }
    });

    res.status(200).json(sanitize(updatedAgent ?? agent, ["password"]));
}, {
    methods: ["PUT"],
    requiredPermissions: [AgentPermission.ADMIN_AGENTS_MODIFY]
});
