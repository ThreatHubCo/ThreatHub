import { log } from "@/lib/log";
import { SECRET_CONFIG_KEYS } from "@/lib/entities/Config";
import {
    CONFIG_ENCRYPTION_KEY_ENV,
    decryptConfigValue,
    encryptConfigValue,
    hasEncryptionKey,
    isEncrypted
} from "@/lib/crypto/configEncryption";
import type { Pool } from "mysql2/promise";

/**
 * Checks the encryption key is usable and encrypts any secret config values that are still
 * stored as plaintext (from before encryption was added). Returns false if startup should stop.
 */
export async function encryptSecrets(pool: Pool): Promise<boolean> {
    if (!hasEncryptionKey()) {
        log.error(`${CONFIG_ENCRYPTION_KEY_ENV} is not set. It's needed to encrypt secrets stored in the config.`);
        log.error(`Generate one with "openssl rand -base64 32", then set it in the .env file of both ThreatHub and the Ingestor.`);
        return false;
    }

    const [rows] = await pool.query<any[]>(
        "SELECT `key`, value FROM config WHERE `key` IN (?)",
        [SECRET_CONFIG_KEYS]
    );

    let migrated = 0;

    for (const row of rows) {
        if (!row.value) {
            continue;
        }

        try {
            if (isEncrypted(row.value)) {
                // Catches a wrong or changed key at startup instead of on the first login
                decryptConfigValue(row.key, row.value);
                continue;
            }

            await pool.query(
                "UPDATE config SET value = ? WHERE `key` = ? AND value = ?",
                [encryptConfigValue(row.key, row.value), row.key, row.value]
            );
            migrated++;
        } catch (e) {
            log.error(e.message);
            return false;
        }
    }

    if (migrated > 0) {
        log.info(`Encrypted ${migrated} secret config value(s) that were stored as plaintext`);
    }
    return true;
}
