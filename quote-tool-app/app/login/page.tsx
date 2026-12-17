"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useAuth } from "@/app/components/auth-shell";
import { ProductLogo } from "@/app/components/product-logo";
import { RAPIDQUOTE_DEPLOYMENT_BRANDING, getDeploymentEmailPlaceholder } from "@/app/lib/app-environment";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const nextParam = searchParams.get("next");
  const nextRoute = nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//") && !["/login", "/signup", "/forgot-password", "/reset-password"].includes(nextParam)
    ? nextParam
    : "/";

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    setError(null);

    const result = await signIn(email, password);
    if (!result.ok) {
      setError(result.error ?? "Unable to sign in.");
      setIsSubmitting(false);
      return;
    }

    router.replace(nextRoute);
    router.refresh();
  };

  return (
    <section className="auth-form-panel">
      <div className="auth-form-header">
        <div className="auth-brand-header auth-brand-header-compact">
          <div className="flex items-center gap-5">
            <Image src={RAPIDQUOTE_DEPLOYMENT_BRANDING.logoSrc} alt={RAPIDQUOTE_DEPLOYMENT_BRANDING.logoAlt} width={88} height={88} className="h-18 w-18 object-contain" priority />
            <ProductLogo width={188} height={54} className="h-auto w-auto object-contain" priority />
          </div>
        </div>
        <h2 className="auth-form-title">Sign in to RapidQuote</h2>
        <p className="auth-form-copy">
          Use your approved internal {RAPIDQUOTE_DEPLOYMENT_BRANDING.shortName} account to get back into the proposal workspace, pick up where your last quote left off, and keep approvals, access,
          and output in one steady flow.
        </p>
      </div>

      <form className="auth-form" onSubmit={handleSubmit}>
        <label className="auth-field">
          <span>Work email</span>
          <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder={getDeploymentEmailPlaceholder()} required autoComplete="email" />
        </label>

        <label className="auth-field">
          <span>Password</span>
          <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password" required autoComplete="current-password" />
        </label>

        {error ? <div className="auth-inline-message auth-inline-message-warn">{error}</div> : null}

        <button type="submit" className="workspace-primary-button auth-submit-button" disabled={isSubmitting}>
          {isSubmitting ? "Signing in…" : "Sign in"}
        </button>
      </form>

      <div className="auth-footer-note">
        Need access? <Link href="/signup">Request access</Link>. Need to reset your password? <Link href="/forgot-password">Reset it here</Link>.
      </div>
    </section>
  );
}

export default function LoginPage() {
  return (
    <main className="auth-shell">
      <div className="auth-layout auth-layout-single-column">
        <Suspense fallback={<section className="auth-form-panel auth-form-panel-single">Loading sign-in…</section>}>
          <LoginForm />
        </Suspense>
      </div>
    </main>
  );
}
