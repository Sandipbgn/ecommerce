"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle } from "lucide-react";
import { toast } from "react-hot-toast";
import PasswordInput from "@/components/auth/PasswordInput";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import Skeleton from "@/components/ui/Skeleton";
import { useAuth } from "@/context/AuthContext";
import { getErrorMessage } from "@/lib/api-error";

interface LoginErrors {
  email?: string;
  password?: string;
}

function LoginSkeleton() {
  return (
    <div
      className="flex flex-col items-center justify-center bg-paper px-4 py-10 sm:py-16"
      aria-busy="true"
      aria-label="Loading sign in page"
    >
      <div className="w-full max-w-[420px]">
        <div className="mb-6 flex justify-center">
          <Skeleton className="h-7 w-24" rounded="lg" />
        </div>
        <div className="rounded-2xl border border-line bg-tile p-6 sm:p-8 space-y-5">
          <div className="space-y-2">
            <Skeleton className="h-7 w-28" rounded="lg" />
            <Skeleton className="h-4 w-56" rounded="md" />
          </div>
          <div className="space-y-4 pt-1">
            <Skeleton className="h-14 w-full" rounded="xl" />
            <Skeleton className="h-14 w-full" rounded="xl" />
            <Skeleton className="h-11 w-full" rounded="xl" />
          </div>
        </div>
      </div>
    </div>
  );
}

function LoginContent() {
  const [formData, setFormData] = useState({
    email: "",
    password: "",
  });
  const [errors, setErrors] = useState<LoginErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, login } = useAuth();

  const redirectUrl = searchParams.get("redirect") || "/";

  useEffect(() => {
    if (user) {
      router.push(redirectUrl);
    }
  }, [user, router, redirectUrl]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (name === "email" || name === "password") {
      setErrors((prev) => (prev[name] ? { ...prev, [name]: undefined } : prev));
    }
    if (formError) setFormError(null);
  };

  const validate = (): boolean => {
    const nextErrors: LoginErrors = {};
    const trimmedEmail = formData.email.trim();
    if (!trimmedEmail) {
      nextErrors.email = "Email address is required.";
    } else if (!/\S+@\S+\.\S+/.test(trimmedEmail)) {
      nextErrors.email = "Enter a valid email address.";
    }
    if (!formData.password) {
      nextErrors.password = "Password is required.";
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    try {
      setSubmitting(true);
      setFormError(null);
      await login(formData.email.trim(), formData.password);
      toast.success("Signed in");
      router.push(redirectUrl);
    } catch (err) {
      const message = getErrorMessage(err, "Invalid email or password");
      setFormError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col items-center justify-center bg-paper px-4 py-10 sm:py-16">
      <div className="w-full max-w-[420px]">
        <div className="mb-6 text-center">
          <Link
            href="/"
            className="inline-block rounded-lg px-2 py-1 font-display text-2xl font-bold tracking-tight text-ink hover:text-cobalt motion-safe:transition-colors"
          >
            E-Shop
          </Link>
        </div>

        <div className="rounded-2xl border border-line bg-tile p-6 sm:p-8">
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink">
            Sign in
          </h1>
          <p className="mt-1.5 text-sm text-ink-soft">
            Enter your email and password to continue.
          </p>

          {formError && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2.5 rounded-xl border border-bad/25 bg-bad-soft px-3.5 py-2.5 text-sm text-bad"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>{formError}</span>
            </div>
          )}

          <form
            noValidate
            onSubmit={handleSubmit}
            className="mt-6 space-y-4"
          >
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              label="Email address"
              placeholder="you@example.com"
              value={formData.email}
              onChange={handleChange}
              error={errors.email}
              required
              wrapperClassName="mb-0"
            />

            <PasswordInput
              id="password"
              name="password"
              autoComplete="current-password"
              label="Password"
              value={formData.password}
              onChange={handleChange}
              error={errors.password}
              required
              wrapperClassName="mb-0"
            />

            <Button
              type="submit"
              variant="primary"
              size="lg"
              fullWidth
              loading={submitting}
              className="mt-2"
            >
              Sign in
            </Button>
          </form>

          <p className="mt-6 border-t border-line pt-5 text-center text-sm text-ink-soft">
            New to E-Shop?{" "}
            <Link
              href="/register"
              className="font-medium text-cobalt hover:underline rounded-sm"
            >
              Create account
            </Link>
          </p>
        </div>

        <p className="mt-4 rounded-xl border border-line bg-tile/70 px-4 py-2.5 text-center text-xs text-ink-soft">
          Demo account:{" "}
          <span className="font-mono text-ink">john@example.com</span> /{" "}
          <span className="font-mono text-ink">password123</span>
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<LoginSkeleton />}>
      <LoginContent />
    </Suspense>
  );
}
