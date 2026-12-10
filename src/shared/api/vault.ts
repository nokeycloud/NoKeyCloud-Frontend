import { backendBaseUrl } from "@/shared/config";
import { customFetch } from "./customFetch";

export type MasterKeyWrapType = "OpaquePassword" | "WebAuthn" | "Passphrase";

export interface Argon2idParams {
    memorySizeKiB: number;
    iterations: number;
    parallelism: number;
}

export interface MasterKeyWrapResponse {
    id: string;
    type: MasterKeyWrapType;
    encryptedMasterKey: string;
    keySalt: string;
    argon2idParams: Argon2idParams | null;
}

export async function fetchMasterKeyWrap(type: MasterKeyWrapType): Promise<MasterKeyWrapResponse> {
    const response = await customFetch(`${backendBaseUrl}/api/vault/wrap/${type}`, {
        method: "GET",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
    });

    if (!response.ok) {
        throw new Error("Failed to retrieve master key wrap.");
    }

    return (await response.json()) as MasterKeyWrapResponse;
}