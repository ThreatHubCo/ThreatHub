import { AgentPermission } from "@/lib/agents/permissions";
import { withApiHandler } from "@/lib/api";
import { ScanJob, ScanStatus, ScanTargetType, ScanType } from "@/lib/entities/ScanJob";
import { redisClient } from "@/lib/redis";
import Joi from "joi";
import { v4 as uuid } from "uuid";

const schema = Joi.object({
    type: Joi.string().valid(...Object.values(ScanType)).required().messages({
        "any.required": "Scan type required",
        "any.only": "Invalid scan type"
    }),
    targetType: Joi.string().valid(...Object.values(ScanTargetType)).allow(null).optional(),
    targetId: Joi.alternatives(Joi.number().integer(), Joi.string().max(255)).allow(null).optional()
});

export default withApiHandler(async (req, res, session) => {
    const { type, targetType, targetId } = req.body as {
        type: ScanType;
        targetType?: ScanJob["targetType"];
        targetId?: string | number;
    };

    const job: ScanJob = {
        id: uuid(),
        type,
        targetType,
        targetId: targetId == null ? undefined : String(targetId),
        requestedBy: String(session.agent.id),
        status: ScanStatus.PENDING,
        progress: 0,
        message: "Job created",
        createdAt: Date.now().toString(),
    };

    await redisClient.hSet("threathub:jobs:all", job.id, JSON.stringify(job));
    await redisClient.lPush("threathub:jobs:queue", job.id);

    return res.status(200).json({ jobId: job.id });
}, {
    methods: ["POST"],
    schema,
    requiredPermissions: [AgentPermission.CUSTOMER_RUN_SYNC]
});
