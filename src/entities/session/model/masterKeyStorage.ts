export interface MasterKeyStorage {
    load(): Promise<CryptoKey | null>;
    save(key: CryptoKey): Promise<void>;
    clear(): Promise<void>;
}

const memoryMasterKeyStorage: MasterKeyStorage = (() => {
    let key: CryptoKey | null = null;

    return {
        async load() {
            return key;
        },
        async save(nextKey) {
            key = nextKey;
        },
        async clear() {
            key = null;
        },
    };
})();

export const masterKeyStorage: MasterKeyStorage = memoryMasterKeyStorage;