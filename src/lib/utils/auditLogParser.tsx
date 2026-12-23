import { Heading, List } from "@chakra-ui/react";
import { ReactNode } from "react";
import { AuditAction, AuditLog } from "../entities/AuditLog";

interface ParsedAuditResponse {
    text: ReactNode;
    popover?: ReactNode
}

export function parseAuditLog(log: AuditLog): ParsedAuditResponse {
    const details = log.details as any;

    switch (log.action) {
        case AuditAction.CREATE_CUSTOMER: {
            return {
                text: <p>Customer: {details.name}</p>
            }
        }
        case AuditAction.ENABLE_CUSTOMER: {
            return {
                text: <p>Customer: {details.name}</p>
            }
        }
        case AuditAction.DISABLE_CUSTOMER: {
            return {
                text: <p>Customer: {details.name}<br/> Reason: {details.reason}</p>
            }
        }
        case AuditAction.CREATE_TICKET: {
            return {
                text: <p>Ticket ID: {details.external_ticket_id}<br/> Subject: {details.subject}</p>
            }
        }
        case AuditAction.UPDATE_CONFIG: {
            const s = details.keys.length === 1 ? "" : "s";
            return {
                text: <p>Updated {details.keys.length} option{s}: {details.keys.join(", ")}</p>
            }
        }
        case AuditAction.CREATE_AGENT: {
            return {
                text: <p>Email: {details.email}<br/> Display name: {details.display_name}<br/> Role: {details.role}</p>
            }
        }
        case AuditAction.ENABLE_AGENT: {
            return {
                text: <p>Email: {details.name}<br/> Display name: {details.display_name}</p>
            }
        }
        case AuditAction.REMOVE_AGENT_PASSWORD: {
            return {
                text: <p>Email: {details.email}<br/> Display name: {details.display_name}</p>
            }
        }
        case AuditAction.DISABLE_AGENT: {
            return {
                text: <p>Email: {details.name}<br/> Display name: {details.display_name}<br/> Reason: {details.reason}</p>
            }
        }
         case AuditAction.LOGIN: {
            return {
                text: <p>Method: {details.method}</p>
            }
        }
        case AuditAction.UPDATE_SOFTWARE_SETTINGS: {
            return {
                text: <p>Updated {details?.updates?.length} settings for {details?.name} (by {details?.vendor}) (hover to view)</p>,
                 popover: (
                    <>
                        <Heading size="xs">Updates:</Heading>
                        <List.Root>
                            {details?.updates?.map(update => (
                                <List.Item key={update.key}>
                                    {update.key} - {String(update.old_value)} {">"} {String(update.new_value)}
                                </List.Item>
                            ))}
                        </List.Root>
                    </>
                )
            }
        }
        case AuditAction.CREATE_REPORT:
        case AuditAction.DELETE_REPORT:
        case AuditAction.EXECUTE_REPORT: {
            return {
                text: (
                    <p>
                        Name: {details.name}<br/>
                        Description: {details.description || "N/A"}<br/>
                        Public?: {details.is_public ? "Yes" : "No"}
                        {details.category_name !== undefined && <><br/> Category: {details.category_name || "None"}</>}
                    </p>
                )
            }
        }
        case AuditAction.UPDATE_REPORT: {
            const changes = describeChanges(details.before, details.after, {
                name: "Name",
                description: "Description",
                is_public: "Public?",
                category_name: "Category"
            });

            return {
                text: <p>Report: {details.after?.name} ({changes.length} change{changes.length === 1 ? "" : "s"}, hover to view)</p>,
                popover: renderChanges(changes)
            }
        }
        case AuditAction.CREATE_REPORT_CATEGORY: {
            return {
                text: <p>Name: {details.name}<br/> Description: {details.description || "N/A"}</p>
            }
        }
        case AuditAction.UPDATE_REPORT_CATEGORY: {
            const changes = describeChanges(details.before, details.after, {
                name: "Name",
                description: "Description"
            });

            return {
                text: <p>Category: {details.after?.name} ({changes.length} change{changes.length === 1 ? "" : "s"}, hover to view)</p>,
                popover: renderChanges(changes)
            }
        }
        case AuditAction.DELETE_REPORT_CATEGORY: {
            return {
                text: <p>Name: {details.name}<br/> Description: {details.description || "N/A"}<br/> Reports uncategorised: {details.reports_affected}</p>
            }
        }
    }
    return {
        text: <p>{JSON.stringify(log.details)}</p>
    }
}

interface FieldChange {
    label: string;
    before: string;
    after: string;
}

function formatValue(value: unknown): string {
    if (value === null || value === undefined || value === "") {
        return "None";
    }
    if (typeof value === "boolean") {
        return value ? "Yes" : "No";
    }
    return String(value);
}

function describeChanges(before: any, after: any, labels: Record<string, string>): FieldChange[] {
    return Object.entries(labels)
        // Skip fields missing from both sides (e.g. entries logged before the field existed)
        .filter(([key]) => before?.[key] !== undefined || after?.[key] !== undefined)
        .map(([key, label]) => ({
            label,
            before: formatValue(before?.[key]),
            after: formatValue(after?.[key])
        }))
        .filter(change => change.before !== change.after);
}

function renderChanges(changes: FieldChange[]): ReactNode {
    return (
        <>
            <Heading size="xs">Changes:</Heading>
            {changes.length === 0 ? (
                <p>No fields changed</p>
            ) : (
                <List.Root>
                    {changes.map(change => (
                        <List.Item key={change.label}>
                            {change.label}: {change.before} {">"} {change.after}
                        </List.Item>
                    ))}
                </List.Root>
            )}
        </>
    );
}
