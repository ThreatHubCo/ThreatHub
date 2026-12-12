export interface ConfigItem {
    id: number;
    key: string;
    value: any;
    type: "string" | "boolean" | "number" | "json";
}

// NOTE: This should match EXACTLY to the ConfigKey class in the ThreatHub Ingestor program
export enum ConfigKey {
    ENABLE_PASSWORD_AUTH = "ENABLE_PASSWORD_AUTH",
    ENABLE_MICROSOFT_AUTH = "ENABLE_MICROSOFT_AUTH",
    ENABLE_TICKETING = "ENABLE_TICKETING",

    TICKET_SYSTEM_TYPE = "TICKET_SYSTEM_TYPE",
    TICKET_SYSTEM_URL = "TICKET_SYSTEM_URL",
    TICKET_SYSTEM_CLIENT_ID = "TICKET_SYSTEM_CLIENT_ID",
    TICKET_SYSTEM_CLIENT_SECRET = "TICKET_SYSTEM_CLIENT_SECRET",

    // TODO: Do we want to keep these? Things are controlled by scripts now
    MIN_CVE_SEVERITY_FOR_ESCALATION = "MIN_CVE_SEVERITY_FOR_ESCALATION",
    ESCALATE_PUBLIC_EXPLOIT_IMMEDIATELY = "ESCALATE_PUBLIC_EXPLOIT_IMMEDIATELY",

    HOME_TENANT_ID = "HOME_TENANT_ID",
    SITE_URL = "SITE_URL",

    ENTRA_AUTH_CLIENT_ID = "ENTRA_AUTH_CLIENT_ID",
    ENTRA_AUTH_CLIENT_SECRET = "ENTRA_AUTH_CLIENT_SECRET",
    ENTRA_BACKEND_CLIENT_ID = "ENTRA_BACKEND_CLIENT_ID",
    ENTRA_BACKEND_CLIENT_SECRET = "ENTRA_BACKEND_CLIENT_SECRET",

    INSTANCE_ID = "INSTANCE_ID",
    SEND_EXTERNAL_HEARTBEAT = "SEND_EXTERNAL_HEARTBEAT",

    SKIP_NON_ENTRA_JOINED_DEVICES = "SKIP_NON_ENTRA_JOINED_DEVICES",
    DELETE_DEVICES_OLDER_THAN = "DELETE_DEVICES_OLDER_THAN",
    DELETE_DEVICES_NOT_IN_DEFENDER = "DELETE_DEVICES_NOT_IN_DEFENDER"
}

/**
 * Config values that must never be sent back to a client, even to admins.
 * The admin config API returns SECRET_CONFIG_MASK in place of any that are set.
 */
export const SECRET_CONFIG_KEYS: ConfigKey[] = [
    ConfigKey.TICKET_SYSTEM_CLIENT_SECRET,
    ConfigKey.ENTRA_AUTH_CLIENT_SECRET,
    ConfigKey.ENTRA_BACKEND_CLIENT_SECRET
];

/** Placeholder sent instead of a stored secret. Saving it back leaves the secret unchanged. */
export const SECRET_CONFIG_MASK = "••••••••••••";

export enum TicketSystemType {
    NONE = "NONE",
    HALO_PSA = "HALO_PSA"
}