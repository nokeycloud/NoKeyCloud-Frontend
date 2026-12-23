import {fetchMasterKeyWrap} from "@/shared/api";
import type {MasterKeyWrapResponse, MasterKeyWrapType} from "@/shared/api/vault";
import {base64ToBytes} from "@/shared/lib";
import {decryptBytes, deriveKey, importKey} from "./crypto";

export class InvalidMasterPasswordError extends Error {
    constructor() {
        super("Incorrect master password or passphrase.");
        this.name = "InvalidMasterPasswordError";
    }
}

export async function decryptMasterKeyWithSecret(
    wrap: MasterKeyWrapResponse,
    secret: string,
): Promise<CryptoKey> {
    const kek = await deriveKey(secret, base64ToBytes(wrap.keySalt));

    try {
        const rawMasterKey = await decryptBytes(kek, base64ToBytes(wrap.encryptedMasterKey));
        return await importKey(rawMasterKey);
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