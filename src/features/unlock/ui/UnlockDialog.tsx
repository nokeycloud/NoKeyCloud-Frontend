import {useEffect, useState} from "react";
import {useNavigate} from "react-router";
import {Lock, LogOut} from "lucide-react";
import {toast} from "sonner";
import {Button} from "@/shared/ui/button";
import {Input} from "@/shared/ui/input";
import {Label} from "@/shared/ui/label";
import {
    AlertDialog,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/shared/ui/alert-dialog";
import {
    getAuthState,
    refreshAuth,
    setGuest,
    setMasterKey,
    useAuth,
} from "@/entities/session";
import {fetchMasterKeyWrap, logoutUserApi} from "@/shared/api";
import type {MasterKeyWrapResponse} from "@/shared/api/vault";
import {decryptMasterKeyWithSecret,} from "@/shared/security";

export function UnlockDialog() {
    const auth = useAuth();
    const navigate = useNavigate();
    const isOpen = auth.status === "locked";

    const [secret, setSecret] = useState("");
    const [wrap, setWrap] = useState<MasterKeyWrapResponse | null>(null);
    const [isLoadingWrap, setIsLoadingWrap] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        if (!isOpen) {
            setSecret("");
            setWrap(null);
            setError("");
            setIsLoadingWrap(false);
            return;
        }

        const wrapType = auth.preferredWrapType;

        if (!wrapType) {
            setWrap(null);
            setIsLoadingWrap(false);
            setError("No vault unlock method is available. Please sign in again.");
            return;
        }

        let cancelled = false;
        setIsLoadingWrap(true);
        setError("");

        fetchMasterKeyWrap(wrapType)
            .then((result) => {
                if (!cancelled) setWrap(result);
            })
            .catch((err) => {
                if (cancelled) return;
                console.error("Failed to load vault wrap", err);
                setWrap(null);
                setError("Could not load your vault unlock method.");
            })
            .finally(() => {
                if (!cancelled) setIsLoadingWrap(false);
            });

        return () => {
            cancelled = true;
        };
    }, [isOpen, auth.preferredWrapType]);

    const needsSecret = wrap?.type === "OpaquePassword" || wrap?.type === "Passphrase";
    const secretLabel = wrap?.type === "Passphrase" ? "Vault Passphrase" : "Master Password";

    async function handleUnlock(e: React.SyntheticEvent) {
        e.preventDefault();
        if (!wrap || !needsSecret) return;

        setError("");
        setIsSubmitting(true);

        try {
            const masterKey = await decryptMasterKeyWithSecret(wrap, secret);
            setMasterKey(masterKey);
            await refreshAuth();

            const nextAuth = getAuthState();

            if (nextAuth.status === "locked") {
                throw new Error("Incorrect master password or passphrase.");
            }

            if (nextAuth.status !== "authenticated") {
                throw new Error("Your session has expired. Please sign in again.");
            }

            setSecret("");
            toast.success("Vault unlocked");
        } catch (err) {
            setError(
                err instanceof Error ? err.message : "Failed to unlock the vault."
            );
        } finally {
            setIsSubmitting(false);
        }
    }

    async function handleLogout() {
        try {
            await logoutUserApi();
            setGuest();
            navigate("/login", {replace: true});
        } catch (err) {
            console.error("Logout failed:", err);
            setError("Logout failed. Please try again.");
        }
    }

    return (
        <AlertDialog open={isOpen}>
            <AlertDialogContent className="sm:max-w-106.25">
                <form onSubmit={handleUnlock}>
                    <AlertDialogHeader>
                        <AlertDialogTitle className="flex items-center gap-2 text-2xl">
                            <Lock className="h-6 w-6 text-primary" />
                            Unlock Vault
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            Signed in as {auth.user?.username ?? "your account"}. Enter your secret to decrypt your vault.
                        </AlertDialogDescription>
                    </AlertDialogHeader>

                    <div className="grid gap-4 py-6">
                        {error && (
                            <div className="text-sm font-medium text-destructive bg-destructive/10 p-3 rounded-md">
                                {error}
                            </div>
                        )}

                        {isLoadingWrap ? (
                            <p className="text-sm text-muted-foreground">
                                Loading unlock method...
                            </p>
                        ) : needsSecret ? (
                            <div className="grid gap-2">
                                <Label htmlFor="unlock-secret">{secretLabel}</Label>
                                <Input
                                    id="unlock-secret"
                                    type="password"
                                    value={secret}
                                    onChange={(e) => setSecret(e.target.value)}
                                    required
                                    disabled={isSubmitting}
                                    autoComplete={wrap?.type === "Passphrase" ? "off" : "current-password"}
                                    autoFocus
                                />
                            </div>
                        ) : wrap ? (
                            <p className="text-sm text-muted-foreground">
                                This account uses {wrap.type} to unlock the vault. That unlock method is not implemented yet.
                            </p>
                        ) : null}
                    </div>

                    <AlertDialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={handleLogout}
                            disabled={isSubmitting}
                        >
                            <LogOut className="mr-2 h-4 w-4" />
                            Log out
                        </Button>
                        <Button
                            type="submit"
                            disabled={isSubmitting || isLoadingWrap || !needsSecret}
                        >
                            {isSubmitting ? "Unlocking..." : "Unlock"}
                        </Button>
                    </AlertDialogFooter>
                </form>
            </AlertDialogContent>
        </AlertDialog>
    );
}