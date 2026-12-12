import { log } from "@/lib/log";
import { redisClient } from "@/lib/redis";
import { IncomingMessage } from "http";

/** Failed password attempts allowed per account before it is locked out of password login. */
const MAX_FAILURES_PER_ACCOUNT = 5;

/** Failed password attempts allowed per client IP, to slow down spraying across many accounts. */
const MAX_FAILURES_PER_IP = 20;

/** How long failures are remembered, and so how long a lockout lasts after the last failure. */
const WINDOW_SECONDS = 15 * 60;

const KEY_PREFIX = "threathub:login-failures";

function accountKey(email: string) {
    return `${KEY_PREFIX}:account:${email.trim().toLowerCase()}`;
}

function ipKey(ip: string) {
    return `${KEY_PREFIX}:ip:${ip}`;
}

/**
 * Work out the client's IP for rate limiting.
 *
 * Proxy headers are only trusted when TRUST_PROXY_HEADERS=true, because without a reverse proxy
 * in front of the app anyone can send them and dodge the per-IP limit. The per-account limit
 * does not depend on this.
 */
export function getClientIp(req: IncomingMessage): string | null {
    if (process.env.TRUST_PROXY_HEADERS === "true") {
        const forwarded = req.headers["x-forwarded-for"];
        const first = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(",")[0]?.trim();

        if (first) {
            return first;
        }

        const realIp = req.headers["x-real-ip"];

        if (typeof realIp === "string" && realIp) {
            return realIp;
        }
    }
    return req.socket?.remoteAddress ?? null;
}

/** True when this account or IP has too many recent failures to try a password. */
export async function isLoginLocked(email: string, ip: string | null): Promise<boolean> {
    try {
        const [accountFailures, ipFailures] = await Promise.all([
            redisClient.get(accountKey(email)),
            ip ? redisClient.get(ipKey(ip)) : null
        ]);

        return Number(accountFailures ?? 0) >= MAX_FAILURES_PER_ACCOUNT
            || Number(ipFailures ?? 0) >= MAX_FAILURES_PER_IP;
    } catch (e) {
        // Fail open: Redis being down shouldn't block every login, but it must be visible
        log.error("Login rate limit check failed, allowing attempt", e);
        return false;
    }
}

async function increment(key: string) {
    const count = await redisClient.incr(key);

    // Fixed window per key: it starts at the first failure, so the lockout lasts at most WINDOW_SECONDS
    if (count === 1) {
        await redisClient.expire(key, WINDOW_SECONDS);
    }
}

export async function recordLoginFailure(email: string, ip: string | null) {
    try {
        await Promise.all([
            increment(accountKey(email)),
            ip ? increment(ipKey(ip)) : null
        ]);
    } catch (e) {
        log.error("Failed to record failed login attempt", e);
    }
}

/** Clears the account's failure count after a successful login. The IP count is left to expire. */
export async function clearLoginFailures(email: string) {
    try {
        await redisClient.del(accountKey(email));
    } catch (e) {
        log.error("Failed to clear failed login attempts", e);
    }
}
