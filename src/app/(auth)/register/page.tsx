import { redirectIfAuthenticated } from "@/lib/auth/authorization";
import { getSignupHospitalsAction } from "@/lib/hospital/attendance-actions";
import RegisterForm from "@/components/auth/RegisterForm";

export const dynamic = "force-dynamic";

export default async function RegisterPage() {
  await redirectIfAuthenticated();
  const hospitals = await getSignupHospitalsAction();

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight text-[var(--ink)]">
          Create account
        </h1>
        <p className="text-sm text-[var(--ink-secondary)]">
          Choose your role to get started.
        </p>
      </div>
      <RegisterForm hospitals={hospitals} />
    </div>
  );
}
