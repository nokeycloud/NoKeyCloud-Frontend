import {fetchMasterKeyWrap} from "@/shared/api";
import type {MasterKeyWrapResponse, MasterKeyWrapType} from "@/shared/api/vault";
import {base64ToBytes} from "@/shared/lib";
import {
    decryptBytes,
    deriveKey,
    importKey,
    validateArgon2idParams,
    validateSalt,
} from "./crypto";

export class InvalidMasterPasswordError extends Error {
    constructor() {
        super("Incorrect master password or passphrase.");
        this.name = "InvalidMasterPasswordError";
    }
}

export class InvalidMasterKeyWrapError extends Error {
    constructor() {
        super("Vault wrap metadata is invalid.");
        this.name = "InvalidMasterKeyWrapError";
    }
}

function decodeBase64(value: string): Uint8Array {
    try {
        return base64ToBytes(value);
    } catch {
        throw new InvalidMasterKeyWrapError();
    }
}

export async function decryptMasterKeyWithSecret(
    wrap: MasterKeyWrapResponse,
    secret: string,
): Promise<CryptoKey> {
    if (!wrap.argon2idParams) {
        throw new InvalidMasterKeyWrapError();
    }

    const keySalt = decodeBase64(wrap.keySalt);

    try {
        validateSalt(keySalt);
        validateArgon2idParams(wrap.argon2idParams);
    } catch {
        throw new InvalidMasterKeyWrapError();
    }

    let kek: CryptoKey;
    try {
        kek = await deriveKey(secret, keySalt, wrap.argon2idParams);
    } catch {
        throw new InvalidMasterKeyWrapError();
    }

    const encryptedMasterKey = decodeBase64(wrap.encryptedMasterKey);

    try {
        const rawMasterKey = await decryptBytes(kek, encryptedMasterKey);
        try {
            return await importKey(rawMasterKey);
        } finally {
            rawMasterKey.fill(0);
        }
    } catch {
        throw new InvalidMasterPasswordError();
    }
}

export async function unlockMasterKeyWithSecret(
    wrapType: MasterKeyWrapType,
    secret: string,
): Promise<CryptoKey> {
    const wrap = await fetchMasterKeyWrap(wrapType);
    return decryptMasterKeyWithSecret(wrap, secret);
}