import {
    DEFAULT_ARGON2ID_PARAMS,
    type Argon2idParams,
    generateSalt,
    generateAesKey,
    deriveKey,
    exportKey,
    encryptBytes,
    validateArgon2idParams,
} from "./crypto";
import {bytesToBase64} from "@/shared/lib";

export interface RegistrationPayload {
    keySaltBase64: string;
    recoverySaltBase64: string;
    encryptedMasterKeyBase64: string;
    recoveryEncryptedMasterKeyBase64: string;
    recoveryPasswordPlaintext: string;
    rootFolderEncryptedKeyBase64: string;
    argon2idParams: Argon2idParams;
    recoveryArgon2idParams: Argon2idParams;
    trashFolderEncryptedKeyBase64: string;
}

export async function prepareRegistration(
    password: string,
    argon2idParams: Argon2idParams = DEFAULT_ARGON2ID_PARAMS,
): Promise<RegistrationPayload> {
    validateArgon2idParams(argon2idParams);

    const masterKey = await generateAesKey();
    const exportedMasterKey = await exportKey(masterKey);

    const keySalt = generateSalt();
    const kek = await deriveKey(password, keySalt, argon2idParams);
    const encryptedMasterKey = await encryptBytes(kek, exportedMasterKey);

    const recoveryBytes = crypto.getRandomValues(new Uint8Array(32));
    const recoveryPasswordPlaintext = bytesToBase64(recoveryBytes);

    const recoverySalt = generateSalt();
    const recoveryArgon2idParams = {...argon2idParams};
    const recoveryKek = await deriveKey(
        recoveryPasswordPlaintext,
        recoverySalt,
        recoveryArgon2idParams,
    );
    const recoveryEncryptedMasterKey = await encryptBytes(recoveryKek, exportedMasterKey);

    const rootFolderKey = await generateAesKey();
    const exportedRootKey = await exportKey(rootFolderKey);
    const rootFolderEncryptedKey = await encryptBytes(masterKey, exportedRootKey);

    const trashFolderKey = await generateAesKey();
    const exportedTrashKey = await exportKey(trashFolderKey);
    const trashFolderEncryptedKey = await encryptBytes(masterKey, exportedTrashKey);

    return {
        keySaltBase64: bytesToBase64(keySalt),
        recoverySaltBase64: bytesToBase64(recoverySalt),
        encryptedMasterKeyBase64: bytesToBase64(encryptedMasterKey),
        recoveryEncryptedMasterKeyBase64: bytesToBase64(recoveryEncryptedMasterKey),
        recoveryPasswordPlaintext,
        rootFolderEncryptedKeyBase64: bytesToBase64(rootFolderEncryptedKey),
        argon2idParams,
        recoveryArgon2idParams,
        trashFolderEncryptedKeyBase64: bytesToBase64(trashFolderEncryptedKey)
    };
}