import { type ActionFunctionArgs, redirect, useActionData, useNavigation, useNavigate } from "react-router";
import { loginWithOpaque, unlockMasterKeyWithSecret } from "@/shared/security";
import { LoginForm } from "@/widgets/login-form";
import { useEffect } from "react";
import {getAuthState, refreshAuth, setMasterKey, setPreferredWrapType, useAuth} from "@/entities/session";

export async function loginAction({ request }: ActionFunctionArgs) {
    const formData = await request.formData();
    const identifier = formData.get("identifier") as string;
    const password = formData.get("password") as string;

    if (!identifier || !password) {
        return { error: { errors: { body: ["Username or email and password are required"] } } };
    }

    try {
        await loginWithOpaque(identifier, password);
        setPreferredWrapType("OpaquePassword");

        const masterKey = await unlockMasterKeyWithSecret("OpaquePassword", password);
        setMasterKey(masterKey);
        await refreshAuth();

        const auth = getAuthState();

        if (auth.status === "locked") {
            return redirect("/");
        }

        if (auth.status !== "authenticated" || !auth.rootFolderId) {
            throw new Error("Failed to resolve user root directory.");
        }

        return redirect(`/folder/${auth.rootFolderId}`);
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : "Failed to sign in. Please verify your credentials.";
        return { error: { errors: { body: [errorMessage] } } };
    }
}

export function LoginPage() {
    const actionData = useActionData<typeof loginAction>();
    const navigation = useNavigation();
    const navigate = useNavigate();
    const isSubmitting = navigation.state === "submitting";
    const auth = useAuth();

    const errorMessage = actionData?.error?.errors?.body?.[0];

    useEffect(() => {
        document.title = "Login - noKeyCloud";
    }, []);

    useEffect(() => {
        if (auth.status === "authenticated") {
            const target = auth.rootFolderId ? `/folder/${auth.rootFolderId}` : "/";
            navigate(target, { replace: true });
        } else if (auth.status === "locked") {
            navigate("/", { replace: true });
        }
    }, [auth.status, auth.rootFolderId, navigate]);

    return (
        <div className="flex flex-1 w-full items-center justify-center p-6 md:p-10">
            <div className="w-full max-w-sm">
                <LoginForm error={errorMessage} isSubmitting={isSubmitting} />
            </div>
        </div>
    );
}