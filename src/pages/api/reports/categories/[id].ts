import { AgentPermission } from "@/lib/agents/permissions";
import { withApiHandler } from "@/lib/api";
import { AuditAction } from "@/lib/entities/AuditLog";
import { DeleteReportCategoryAuditDetailsV1, UpdateReportCategoryAuditDetailsV1 } from "@/lib/entities/AuditLogDetails";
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
    description: Joi.string().allow("").optional()
});

export default withApiHandler(async (req, res, session) => {
    const id = Number(req.query.id);

    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: "Invalid category ID" });
    }

    if (req.method === "PUT") {
        const { error, value } = schema.validate(req.body);

        if (error) {
            return res.status(400).json({ error: error.details[0].message });
        }

        const { name, description } = value;

        const [existing]: any = await pool.execute("SELECT name, description FROM report_categories WHERE id = ?", [id]);

        if (!existing || existing.length === 0) {
            return res.status(404).json({ error: "Report category not found" });
        }

        try {
            await pool.execute(`
                UPDATE report_categories SET name = ?, description = ? WHERE id = ?`,
                [name, description || null, id]
            );
        } catch (e: any) {
            if (e.code === "ER_DUP_ENTRY") {
                return res.status(409).json({ error: "A category with that name already exists" });
            }
            throw e;
        }

        await createAuditLog<UpdateReportCategoryAuditDetailsV1>({
            agent_id: session.agent.id,
            action: AuditAction.UPDATE_REPORT_CATEGORY,
            row_id: id,
            details_version: 1,
            details: {
                before: {
                    name: existing[0].name,
                    description: existing[0].description || ""
                },
                after: {
                    name,
                    description: description || ""
                }
            }
        });

        return res.status(200).json({ success: true });
    }

    if (req.method === "DELETE") {
        const [existing]: any = await pool.execute("SELECT name, description FROM report_categories WHERE id = ?", [id]);

        if (!existing || existing.length === 0) {
            return res.status(404).json({ error: "Report category not found" });
        }

        const [[{ reportCount }]]: any = await pool.execute("SELECT COUNT(*) AS reportCount FROM reports WHERE category_id = ?", [id]);

        await pool.execute("DELETE FROM report_categories WHERE id = ?", [id]);

        await createAuditLog<DeleteReportCategoryAuditDetailsV1>({
            agent_id: session.agent.id,
            action: AuditAction.DELETE_REPORT_CATEGORY,
            row_id: id,
            details_version: 1,
            details: {
                name: existing[0].name,
                description: existing[0].description || "",
                reports_affected: Number(reportCount)
            }
        });

        return res.status(200).json({ success: true });
    }
}, {
    methods: ["PUT", "DELETE"],
    requiredPermissions: {
        "PUT": [AgentPermission.REPORT_CATEGORY_EDIT],
        "DELETE": [AgentPermission.REPORT_CATEGORY_DELETE]
    }
});