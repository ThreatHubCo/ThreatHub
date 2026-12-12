import type { NextConfig } from "next";
import { execSync } from "child_process";
import packageJson from "./package.json";

function getGitCommit() {
    try {
        return execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
    } catch {
        return "unknown";
    }
}

const isDev = process.env.NODE_ENV !== "production";

// The report SQL editor (@monaco-editor/react) loads Monaco from this CDN by default
const MONACO_CDN = "https://cdn.jsdelivr.net";

const contentSecurityPolicy = [
    "default-src 'self'",
    `script-src 'self' ${MONACO_CDN}${isDev ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' 'unsafe-inline' ${MONACO_CDN}`,
    `font-src 'self' data: ${MONACO_CDN}`,
    "img-src 'self' data: blob:",
    "connect-src 'self'",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'"
].join("; ");

const securityHeaders = [
    { key: "Content-Security-Policy", value: contentSecurityPolicy },
    { key: "Strict-Transport-Security", value: "max-age=31536000" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" }
];

const nextConfig: NextConfig = {
    reactStrictMode: true,
    poweredByHeader: false,
    productionBrowserSourceMaps: false,
    async headers() {
        return [
            {
                source: "/:path*",
                headers: securityHeaders
            }
        ];
    },
    env: {
        NEXT_PUBLIC_VERSION: packageJson.version,
        NEXT_PUBLIC_AUTHOR: packageJson.author,
        NEXT_PUBLIC_GIT_COMMIT: getGitCommit()
    }
}

export default nextConfig;
