import { AgentPermission } from "@/lib/agents/permissions";
import { withApiHandler } from "@/lib/api";
import { getAllReportCategories, getReportCategoriesPaged } from "@/lib/repositories/reportCategories";

interface GetReportCategoriesQuery {
    page?: string;
    pageSize?: string;
    sortBy?: string;
    sortDir?: "asc" | "desc";
    name?: string;
}

export default withApiHandler(async (req, res) => {
    const query = req.query as GetReportCategoriesQuery;

    // Without a page param, return the full list (used by the report category dropdown)
    if (query.page === undefined) {
        return res.json(await getAllReportCategories());
    }

    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 20));

    const data = await getReportCategoriesPaged(
        query.name,
        query.sortBy,
        query.sortDir,
        page,
        pageSize
    );

    return res.json({
        rows: data.categories,
        meta: {
            totalItems: data.totalItems,
            totalPages: data.totalPages
        }
    });
}, {
    methods: ["GET"],
    // Report creators/editors need the list to populate the category dropdown
    requiredPermissions: [
        AgentPermission.REPORT_CATEGORY_VIEW_TAB,
        AgentPermission.REPORT_CREATE,
        AgentPermission.REPORT_EDIT
    ]
});
