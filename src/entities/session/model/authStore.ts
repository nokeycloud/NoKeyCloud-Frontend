import {fetchCurrentUser, type UserProfileResponse} from "@/shared/api";
import {decryptBytes, importKey} from "@/shared/security/crypto";
import {base64ToBytes} from "@/shared/lib";
import {vaultKeys} from "@/entities/folder";
import type {MasterKeyWrapType} from "@/shared/api/vault";
import {masterKeyStorage} from "./masterKeyStorage";

export type AuthStatus = "loading" | "locked" | "authenticated" | "guest";

export type AuthState = {
    status: AuthStatus;
    user: UserProfileResponse | null;
    rootFolderId: string | null;
    masterKey: CryptoKey | null;
    preferredWrapType: MasterKeyWrapType | null;
};

const PREFERRED_WRAP_STORAGE_KEY = "preferredWrapType";
const MASTER_KEY_WRAP_TYPES: MasterKeyWrapType[] = [
    "OpaquePassword",
    "WebAuthn",
    "Passphrase",
];

function loadPreferredWrapType(): MasterKeyWrapType | null {
    try {
        const value = localStorage.getItem(PREFERRED_WRAP_STORAGE_KEY) as MasterKeyWrapType | null;
        return value && MASTER_KEY_WRAP_TYPES.includes(value) ? value : null;
    } catch {
        return null;
    }
}

let state: AuthState = {
    status: "loading",
    user: null,
    rootFolderId: null,
    masterKey: null,
    preferredWrapType: loadPreferredWrapType(),
};

const listeners = new Set<() => void>();
let initPromise: Promise<void> | null = null;

function setState(patch: Partial<AuthState>) {
    state = {...state, ...patch};
    listeners.forEach((listener) => listener());
}

export function getAuthState() {
    return state;
}

export function subscribeAuth(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

export function setPreferredWrapType(type: MasterKeyWrapType | null) {
    try {
        if (type) {
            localStorage.setItem(PREFERRED_WRAP_STORAGE_KEY, type);
        } else {
            localStorage.removeItem(PREFERRED_WRAP_STORAGE_KEY);
        }
    } catch (error) {
        console.error("Failed to persist preferred wrap type", error);
    }

    setState({preferredWrapType: type});
}

export function setMasterKey(key: CryptoKey | null) {
    setState({masterKey: key});

    if (key) {
        void masterKeyStorage.save(key).catch((error) =>
            console.error("Failed to persist master key", error)
        );
    } else {
        vaultKeys.clear();
        void masterKeyStorage.clear().catch((error) =>
            console.error("Failed to clear master key storage", error)
        );
    }
}

export function lockVault() {
    setState({
        status: state.user ? "locked" : "guest",
        masterKey: null,
    });
    vaultKeys.clear();
    void masterKeyStorage.clear().catch((error) =>
        console.error("Failed to clear master key storage", error)
    );
}

export function setGuest() {
    setState({
        status: "guest",
        user: null,
        rootFolderId: null,
        masterKey: null,
        preferredWrapType: null,
    });
    vaultKeys.clear();

    try {
        localStorage.removeItem(PREFERRED_WRAP_STORAGE_KEY);
    } catch (error) {
        console.error("Failed to clear preferred wrap type", error);
    }

    void masterKeyStorage.clear().catch((error) =>
        console.error("Failed to clear master key storage", error)
    );
}

export async function refreshAuth() {
    let currentMasterKey = state.masterKey;

    if (!currentMasterKey) {
        try {
            currentMasterKey = await masterKeyStorage.load();
        } catch (error) {
            console.error("Failed to load master key", error);
            currentMasterKey = null;
        }
    }

    setState({
        status: "loading",
        masterKey: currentMasterKey,
    });

    const me = await fetchCurrentUser();

    if (!me) {
        setGuest();
        return;
    }

    if (!currentMasterKey) {
        setState({
            status: "locked",
            user: me,
            rootFolderId: me.rootFolderId ?? null,
            masterKey: null,
        });
        return;
    }

    try {
        if (!me.rootFolderId || !me.rootFolderKey) {
            throw new Error("Root folder key is missing.");
        }

        const rootFolderKey = await importKey(
            await decryptBytes(currentMasterKey, base64ToBytes(me.rootFolderKey))
        );
        vaultKeys.setKey(me.rootFolderId, rootFolderKey);

        setState({
            status: "authenticated",
            user: me,
            rootFolderId: me.rootFolderId,
            masterKey: currentMasterKey,
        });
    } catch (cryptoError) {
        console.error("Failed to decrypt root folder key", cryptoError);

        await masterKeyStorage.clear().catch((error) =>
            console.error("Failed to clear master key storage", error)
        );
        setState({
            status: "locked",
            user: me,
            rootFolderId: me.rootFolderId ?? null,
            masterKey: null,
        });
        vaultKeys.clear();
    }
}

export async function initializeAuth() {
    if (initPromise) return initPromise;

    initPromise = refreshAuth().finally(() => {
        initPromise = null;
    });

    return initPromise;
}