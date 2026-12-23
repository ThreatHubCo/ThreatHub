import { createCipheriv, createDecipheriv, randomBytes } from "crypto";

/**
 * Encryption for secret config values stored in the `config` table.
 *
 * Format: `enc:v1:` + base64(iv (12 bytes) || ciphertext || GCM auth tag (16 bytes)), using
 * AES-256-GCM with the config key's name as additional authenticated data, so a ciphertext
 * can't be copied from one config key to another.
 *
 * NOTE: This must stay compatible with ConfigEncryption in the ThreatHub Ingestor, which
 * decrypts the same values.
 */

export const CONFIG_ENCRYPTION_KEY_ENV = "CONFIG_ENCRYPTION_KEY";
export const ENCRYPTED_PREFIX = "enc:v1:";

const IV_LENGTH = 12;
const TAG_LENGTH = 16;

export class ConfigEncryptionError extends Error {}

function getKey(): Buffer {
    const raw = process.env[CONFIG_ENCRYPTION_KEY_ENV];

    if (!raw) {
        throw new ConfigEncryptionError(
            `${CONFIG_ENCRYPTION_KEY_ENV} is not set. Generate one with "openssl rand -base64 32" and set it in the .env file of both ThreatHub and the Ingestor.`
        );
    }

    const key = Buffer.from(raw, "base64");

    if (key.length !== 32) {
        throw new ConfigEncryptionError(`${CONFIG_ENCRYPTION_KEY_ENV} must be 32 bytes, base64 encoded (got ${key.length} bytes)`);
    }
    return key;
}

export function hasEncryptionKey(): boolean {
    return !!process.env[CONFIG_ENCRYPTION_KEY_ENV];
}

export function isEncrypted(value: unknown): boolean {
    return typeof value === "string" && value.startsWith(ENCRYPTED_PREFIX);
}

export function encryptConfigValue(configKey: string, plaintext: string): string {
    const iv = randomBytes(IV_LENGTH);
    const cipher = createCipheriv("aes-256-gcm", getKey(), iv, { authTagLength: TAG_LENGTH });

    cipher.setAAD(Buffer.from(configKey, "utf8"));

    const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
    const tag = cipher.getAuthTag();

    return ENCRYPTED_PREFIX + Buffer.concat([iv, ciphertext, tag]).toString("base64");
}

/**
 * Decrypts a stored value. Values without the encrypted prefix are returned unchanged, so
 * plaintext values written before encryption was added keep working until they're migrated.
 */
export function decryptConfigValue(configKey: string, stored: string): string {
    if (!isEncrypted(stored)) {
        return stored;
    }

    const data = Buffer.from(stored.slice(ENCRYPTED_PREFIX.length), "base64");

    if (data.length < IV_LENGTH + TAG_LENGTH) {
        throw new ConfigEncryptionError(`Encrypted config value for ${configKey} is malformed`);
    }

    const iv = data.subarray(0, IV_LENGTH);
    const tag = data.subarray(data.length - TAG_LENGTH);
    const ciphertext = data.subarray(IV_LENGTH, data.length - TAG_LENGTH);

    try {
        const decipher = createDecipheriv("aes-256-gcm", getKey(), iv, { authTagLength: TAG_LENGTH });
        decipher.setAAD(Buffer.from(configKey, "utf8"));
        decipher.setAuthTag(tag);

        return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
    } catch (e) {
        if (e instanceof ConfigEncryptionError) {
            throw e;
        }
        throw new ConfigEncryptionError(`Failed to decrypt config value for ${configKey}. Is ${CONFIG_ENCRYPTION_KEY_ENV} the key it was encrypted with?`);
    }
}
