import {argon2idAsync} from "@noble/hashes/argon2.js";

const IV_LENGTH = 12;
export const SALT_LENGTH = 16;
const DERIVED_KEY_LENGTH = 32;

export interface Argon2idParams {
    memorySizeKiB: number;
    iterations: number;
    parallelism: number;
}

export const ARGON2ID_LIMITS = {
    minMemorySizeKiB: 19_456,
    maxMemorySizeKiB: 262_144,
    minIterations: 2,
    maxIterations: 10,
    minParallelism: 1,
    maxParallelism: 16,
} as const;

export const DEFAULT_ARGON2ID_PARAMS: Argon2idParams = {
    memorySizeKiB: 65_536,
    iterations: 3,
    parallelism: 1,
};

export function validateArgon2idParams(params: Argon2idParams): void {
    if (!params) {
        throw new RangeError("Argon2id parameters are required.");
    }

    const {memorySizeKiB, iterations, parallelism} = params;

    if (
        !Number.isInteger(memorySizeKiB) ||
        memorySizeKiB < ARGON2ID_LIMITS.minMemorySizeKiB ||
        memorySizeKiB > ARGON2ID_LIMITS.maxMemorySizeKiB
    ) {
        throw new RangeError(
            `Argon2id memory must be between ${ARGON2ID_LIMITS.minMemorySizeKiB} and ${ARGON2ID_LIMITS.maxMemorySizeKiB} KiB.`
        );
    }

    if (
        !Number.isInteger(iterations) ||
        iterations < ARGON2ID_LIMITS.minIterations ||
        iterations > ARGON2ID_LIMITS.maxIterations
    ) {
        throw new RangeError(
            `Argon2id iterations must be between ${ARGON2ID_LIMITS.minIterations} and ${ARGON2ID_LIMITS.maxIterations}.`
        );
    }

    if (
        !Number.isInteger(parallelism) ||
        parallelism < ARGON2ID_LIMITS.minParallelism ||
        parallelism > ARGON2ID_LIMITS.maxParallelism
    ) {
        throw new RangeError(
            `Argon2id parallelism must be between ${ARGON2ID_LIMITS.minParallelism} and ${ARGON2ID_LIMITS.maxParallelism}.`
        );
    }

    if (memorySizeKiB < 8 * parallelism) {
        throw new RangeError(
            `Argon2id memory must be at least 8 * parallelism (${8 * parallelism} KiB).`
        );
    }
}

export function validateSalt(salt: Uint8Array): void {
    if (!(salt instanceof Uint8Array) || salt.length !== SALT_LENGTH) {
        throw new RangeError(`Salt must be exactly ${SALT_LENGTH} bytes.`);
    }
}

export function generateSalt(): Uint8Array {
    return crypto.getRandomValues(new Uint8Array(SALT_LENGTH));
}

export async function generateAesKey(): Promise<CryptoKey> {
    return await crypto.subtle.generateKey(
        { name: "AES-GCM", length: 256 },
        true,
        ["encrypt", "decrypt"]
    );
}

export async function deriveKeyMaterial(
    secret: string,
    salt: Uint8Array,
    params: Argon2idParams = DEFAULT_ARGON2ID_PARAMS,
): Promise<Uint8Array> {
    validateArgon2idParams(params);
    validateSalt(salt);

    return await argon2idAsync(secret, salt, {
        t: params.iterations,
        m: params.memorySizeKiB,
        p: params.parallelism,
        dkLen: DERIVED_KEY_LENGTH,
    });
}

export async function deriveKey(
    secret: string,
    salt: Uint8Array,
    params: Argon2idParams = DEFAULT_ARGON2ID_PARAMS,
): Promise<CryptoKey> {
    const rawKey = await deriveKeyMaterial(secret, salt, params);

    try {
        return await crypto.subtle.importKey(
            "raw",
            rawKey as unknown as BufferSource,
            { name: "AES-GCM" },
            false,
            ["encrypt", "decrypt"]
        );
    } finally {
        rawKey.fill(0);
    }
}

export async function exportKey(key: CryptoKey): Promise<Uint8Array> {
    const exported = await crypto.subtle.exportKey("raw", key);
    return new Uint8Array(exported);
}

export async function importKey(rawKey: Uint8Array): Promise<CryptoKey> {
    return await crypto.subtle.importKey(
        "raw",
        rawKey as unknown as BufferSource,
        { name: "AES-GCM" },
        false,
        ["encrypt", "decrypt"]
    );
}

export async function encryptBytes(key: CryptoKey, data: Uint8Array): Promise<Uint8Array> {
    const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH));
    const encryptedBuffer = await crypto.subtle.encrypt(
        { name: "AES-GCM", iv: iv },
        key,
        data as unknown as BufferSource
    );

    const encryptedBytes = new Uint8Array(encryptedBuffer);
    const combined = new Uint8Array(iv.length + encryptedBytes.length);
    combined.set(iv, 0);
    combined.set(encryptedBytes, iv.length);

    return combined;
}

export async function decryptBytes(key: CryptoKey, encryptedData: Uint8Array): Promise<Uint8Array> {
    const iv = encryptedData.slice(0, IV_LENGTH);
    const ciphertext = encryptedData.slice(IV_LENGTH);

    const decryptedBuffer = await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: iv },
        key,
        ciphertext
    );

    return new Uint8Array(decryptedBuffer);
}

export async function encryptString(key: CryptoKey, text: string): Promise<Uint8Array> {
    const encoder = new TextEncoder();
    return await encryptBytes(key, encoder.encode(text));
}

export async function decryptString(key: CryptoKey, encryptedData: Uint8Array): Promise<string> {
    const decryptedBytes = await decryptBytes(key, encryptedData);
    const decoder = new TextDecoder();
    return decoder.decode(decryptedBytes);
}
