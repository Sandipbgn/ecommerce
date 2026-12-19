"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle } from "lucide-react";
import { toast } from "react-hot-toast";
import PasswordInput from "@/components/auth/PasswordInput";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import { useAuth } from "@/context/AuthContext";
import { getErrorMessage } from "@/lib/api-error";

interface RegisterErrors {
  name?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
}

export default function RegisterPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [errors, setErrors] = useState<RegisterErrors>({});

  const { user, register } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (user) {
      router.push("/");
    }
  }, [user, router]);

  const clearFieldError = (field: keyof RegisterErrors) => {
    setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
    if (formError) setFormError(null);
  };

  const validateForm = (): boolean => {
    const newErrors: RegisterErrors = {};

    if (!name.trim()) {
      newErrors.name = "Full name is required.";
    }

    if (!email.trim()) {
      newErrors.email = "Email address is required.";
    } else if (!/\S+@\S+\.\S+/.test(email.trim())) {
      newErrors.email = "Enter a valid email address.";
    }

    if (!password) {
      newErrors.password = "Password is required.";
    } else if (password.length < 8) {
      newErrors.password = "Password must be at least 8 characters.";
    }

    if (!confirmPassword) {
      newErrors.confirmPassword = "Confirm your password.";
    } else if (password !== confirmPassword) {
      newErrors.confirmPassword = "Passwords do not match.";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;

    try {
      setSubmitting(true);
      setFormError(null);
      await register(name.trim(), email.trim(), password);
      toast.success("Account created");
      router.push("/");
    } catch (error) {
      const message = getErrorMessage(error, "Could not create account");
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
            Create account
          </h1>
          <p className="mt-1.5 text-sm text-ink-soft">
            Enter your details to set up your account.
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
              id="name"
              name="name"
              type="text"
              autoComplete="name"
              required
              label="Full name"
              placeholder="Alex Morgan"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                clearFieldError("name");
              }}
              error={errors.name}
              wrapperClassName="mb-0"
            />

            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              label="Email address"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                clearFieldError("email");
              }}
              error={errors.email}
              wrapperClassName="mb-0"
            />

            <PasswordInput
              id="password"
              name="password"
              autoComplete="new-password"
              required
              label="Password"
              hint="Use at least 8 characters."
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                clearFieldError("password");
              }}
              error={errors.password}
              wrapperClassName="mb-0"
            />

            <PasswordInput
              id="confirm-password"
              name="confirmPassword"
              autoComplete="new-password"
              required
              label="Confirm password"
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                clearFieldError("confirmPassword");
              }}
              error={errors.confirmPassword}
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
              Create account
            </Button>
          </form>

          <p className="mt-6 border-t border-line pt-5 text-center text-sm text-ink-soft">
            Already have an account?{" "}
            <Link
              href="/login"
              className="font-medium text-cobalt hover:underline rounded-sm"
            >
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
