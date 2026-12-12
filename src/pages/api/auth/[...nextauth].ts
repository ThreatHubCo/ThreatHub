import { AuditAction } from "@/lib/entities/AuditLog";
import { AgentLoginAuditDetailsV1 } from "@/lib/entities/AuditLogDetails";
import { getAgentByEmail } from "@/lib/repositories/agents";
import { createAuditLog } from "@/lib/repositories/auditLogs";
import { getAllConfig } from "@/lib/repositories/config";
import { getAgentPermissions } from "@/lib/repositories/roles";
import { sanitize } from "@/lib/utils/sanitize";
import { clearLoginFailures, getClientIp, isLoginLocked, recordLoginFailure } from "@/lib/auth/loginRateLimit";
import { compare, hash } from "bcrypt";
import { randomBytes } from "crypto";
import NextAuth, { SessionStrategy } from "next-auth";
import MicrosoftEntraProvider from "next-auth/providers/azure-ad";
import CredentialsProvider from "next-auth/providers/credentials";

const INVALID_CREDENTIALS = "Invalid email address or password";

let dummyHash: Promise<string> | null = null;

/** A bcrypt hash of a random value, compared against when there is no real hash, to keep timing constant. */
function getDummyHash() {
    dummyHash ??= hash(randomBytes(32).toString("hex"), 10);
    return dummyHash;
}

/**
 * @param clientIp The caller's IP, used to rate limit password logins. Only the NextAuth route handler
 *                 below needs to pass it, since it's the only place credentials are checked.
 */
export async function getAuthOptions(clientIp: string | null = null) {
    const config = await getAllConfig();

    return {
        providers: [
            CredentialsProvider({
                name: "Credentials",
                credentials: {
                    email: { label: "Email", type: "email" },
                    password: { label: "Password", type: "password" }
                },
                async authorize(credentials): Promise<any> {
                    if (!config.ENABLE_PASSWORD_AUTH) {
                        throw new Error("Email & password authentication is disabled in the config");
                    }
                    if (!credentials?.email || !credentials?.password) {
                        throw new Error(INVALID_CREDENTIALS);
                    }

                    if (await isLoginLocked(credentials.email, clientIp)) {
                        throw new Error("Too many failed login attempts. Try again later.");
                    }

                    const agent = await getAgentByEmail(credentials.email);

                    // Always run a bcrypt compare, so the response time doesn't reveal whether the account exists.
                    // A missing account, one without a password and a wrong password all get the same error.
                    const validPassword = await compare(credentials.password, agent?.password || await getDummyHash());

                    if (!agent?.password || !validPassword) {
                        await recordLoginFailure(credentials.email, clientIp);
                        throw new Error(INVALID_CREDENTIALS);
                    }

                    // Only reachable with the correct password, so this doesn't leak anything
                    if (agent.deleted_at) {
                        throw new Error("Account is disabled");
                    }

                    await clearLoginFailures(credentials.email);

                    return sanitize(agent, ["password"]);
                }
            }),
            MicrosoftEntraProvider({
                clientId: config.ENTRA_AUTH_CLIENT_ID,
                clientSecret: config.ENTRA_AUTH_CLIENT_SECRET,
                tenantId: config.HOME_TENANT_ID
            })
        ],
        callbacks: {
            async signIn({ user, account, profile }) {
                if (account.provider === "azure-ad") {
                    if (!config.ENABLE_MICROSOFT_AUTH) {
                        throw new Error("Microsoft authentication is disabled");
                    }
                    if (profile.tid !== config.HOME_TENANT_ID) {
                        throw new Error("Invalid tenant");
                    }
                    // Object ID - profile.oid
                }

                const agent = await getAgentByEmail(user.email);

                if (!agent) {
                    throw new Error("Account doesn't exist");
                }

                if (agent.deleted_at) {
                    throw new Error("Account is disabled");
                }

                await createAuditLog<AgentLoginAuditDetailsV1>({
                    agent_id: agent.id,
                    action: AuditAction.LOGIN,
                    row_id: agent.id,
                    details_version: 1,
                    details: {
                        display_name: agent.display_name,
                        email: agent.email,
                        method: account.provider === "azure-ad" ? "microsoft": "credentials"
                    }
                });

                return true;
            },
            async session({ session, token, user }) {
                const agent = await getAgentByEmail(session.user.email);

                if (!agent || agent.deleted_at) {
                    return null;
                }
                
                const permissions = await getAgentPermissions(agent.id);

                session.agent = {
                    ...sanitize(agent, ["password"]),
                    permissions
                }
                return session;
            },
            async jwt({ token, user }) {
                if (user) {
                    const agent = await getAgentByEmail(user.email);
                    if (agent) {
                        token.id = agent.id;
                    }
                }
                return token;
            }
        },
        session: {
            strategy: "jwt" as SessionStrategy
        },
        pages: {
            signIn: "/login",
            error: "/login"
        }
    }
}

export default async function auth(req, res) {
    return NextAuth(req, res, await getAuthOptions(getClientIp(req)));
}