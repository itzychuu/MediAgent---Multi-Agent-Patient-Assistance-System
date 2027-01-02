import { redirectIfAuthenticated } from "@/lib/auth/authorization";
import LoginForm from "@/components/auth/LoginForm";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  await redirectIfAuthenticated();

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight text-[var(--ink)]">
          Sign in
        </h1>
        <p className="text-sm text-[var(--ink-secondary)]">
          Enter your email and password to continue.
        </p>
      </div>
      <LoginForm />
    </div>
  );
}
