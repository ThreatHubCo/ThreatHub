import { AgentPermission } from "@/lib/agents/permissions";
import { withApiHandler } from "@/lib/api";
import { AuditAction } from "@/lib/entities/AuditLog";
import { CreateReportCategoryAuditDetailsV1 } from "@/lib/entities/AuditLogDetails";
import { pool } from "@/lib/mysql";
import { createAuditLog } from "@/lib/repositories/auditLogs";
import Joi from "joi";

const schema = Joi.object({
    name: Joi.string().trim().min(2).max(100).required().messages({
        "any.required": "Category name is required",
        "string.empty": "Category name is required",
        "string.min": "Category name must be at least 2 characters",
        "string.max": "Category name must be at most 100 characters"
    }),
    description: Joi.string().allow("", null).optional()
});

export default withApiHandler(async (req, res, session) => {
    const { value } = schema.validate(req.body);

    let categoryId: number;

    try {
        const [result]: any = await pool.execute(`INSERT INTO report_categories (name, description) VALUES (?, ?)`, [
            value.name,
            value.description || null
        ]);
        categoryId = result.insertId;
    } catch (e: any) {
        if (e.code === "ER_DUP_ENTRY") {
            return res.status(409).json({ error: "A category with that name already exists" });
        }
        throw e;
    }

    await createAuditLog<CreateReportCategoryAuditDetailsV1>({
        agent_id: session.agent.id,
        action: AuditAction.CREATE_REPORT_CATEGORY,
        row_id: categoryId,
        details_version: 1,
        details: {
            name: value.name,
            description: value.description || ""
        }
    });

    return res.status(201).json({ id: categoryId });
}, {
    schema,
    methods: ["POST"],
    requiredPermissions: [AgentPermission.REPORT_CATEGORY_CREATE]
});
