"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { Eye, EyeOff, LogOut } from "lucide-react";
import { toast } from "react-hot-toast";
import AccountErrorBanner from "@/components/account/AccountErrorBanner";
import AccountShell from "@/components/account/AccountShell";
import { ProfileSkeleton } from "@/components/account/AccountSkeletons";
import ProtectedRoute from "@/components/auth/ProtectedRoute";
import { Badge, Button, Input, PageHeader, Tabs } from "@/components/ui";
import type { TabItem } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { getErrorMessage } from "@/lib/api-error";
import { authService } from "@/services/auth.service";
import { userService } from "@/services/user.service";
import { User } from "@/types/user";

interface DetailsErrors {
  name?: string;
}

interface PasswordErrors {
  currentPassword?: string;
  newPassword?: string;
  confirmPassword?: string;
}

function PasswordVisibilityButton({
  visible,
  onToggle,
  fieldLabel,
}: {
  visible: boolean;
  onToggle: () => void;
  fieldLabel: string;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={visible ? `Hide ${fieldLabel}` : `Show ${fieldLabel}`}
      aria-pressed={visible}
      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-soft hover:bg-paper hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt cursor-pointer"
    >
      {visible ? (
        <EyeOff className="h-4 w-4" aria-hidden="true" />
      ) : (
        <Eye className="h-4 w-4" aria-hidden="true" />
      )}
    </button>
  );
}

function ProfileContent() {
  const { logout, refreshUser } = useAuth();
  const router = useRouter();

  const [profile, setProfile] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [detailsErrors, setDetailsErrors] = useState<DetailsErrors>({});
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordErrors, setPasswordErrors] = useState<PasswordErrors>({});
  const [savingPassword, setSavingPassword] = useState(false);

  const loadProfile = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const me = await userService.getMe();
      setProfile(me);
      setName(me.name);
      setPhone(me.phone ?? "");
    } catch (err) {
      const msg = getErrorMessage(err, "Could not load profile. Try again.");
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setDetailsErrors({ name: "Enter your full name." });
      return;
    }

    try {
      setSavingProfile(true);
      const updated = await userService.updateMe({
        name: name.trim(),
        phone: phone.trim() || null,
      });
      setProfile(updated);
      setDetailsErrors({});
      await refreshUser();
      toast.success("Changes saved");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not save changes."));
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors: PasswordErrors = {};

    if (!currentPassword) {
      errors.currentPassword = "Enter your current password.";
    }
    if (newPassword.length < 8) {
      errors.newPassword = "Enter a new password of at least 8 characters.";
    }
    if (newPassword !== confirmPassword) {
      errors.confirmPassword =
        "Passwords do not match. Re-enter your new password.";
    }

    if (Object.keys(errors).length > 0) {
      setPasswordErrors(errors);
      return;
    }

    try {
      setSavingPassword(true);
      await authService.changePassword({ currentPassword, newPassword });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordErrors({});
      toast.success("Password updated. Other sessions have been signed out.");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not update password."));
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    router.push("/login");
  };

  const tabItems: TabItem[] = [
    {
      id: "details",
      label: "Details",
      content: profile ? (
        <form
          onSubmit={handleProfileSubmit}
          noValidate
          className="max-w-lg pt-2"
        >
          <Input
            label="Email"
            type="email"
            value={profile.email}
            disabled
            hint="Email address is linked to your account and cannot be changed."
          />
          <Input
            label="Full name"
            type="text"
            autoComplete="name"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (detailsErrors.name) setDetailsErrors({});
            }}
            error={detailsErrors.name}
            required
          />
          <Input
            label="Phone"
            type="tel"
            autoComplete="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Optional"
            hint="Used for delivery updates when needed."
          />
          <div className="pt-2">
            <Button type="submit" variant="primary" loading={savingProfile}>
              Save changes
            </Button>
          </div>
        </form>
      ) : null,
    },
    {
      id: "password",
      label: "Password",
      content: (
        <form
          onSubmit={handlePasswordSubmit}
          noValidate
          className="max-w-lg pt-2"
        >
          <Input
            label="Current password"
            type={showCurrentPassword ? "text" : "password"}
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => {
              setCurrentPassword(e.target.value);
              if (passwordErrors.currentPassword) {
                setPasswordErrors((prev) => ({
                  ...prev,
                  currentPassword: undefined,
                }));
              }
            }}
            error={passwordErrors.currentPassword}
            rightElement={
              <PasswordVisibilityButton
                visible={showCurrentPassword}
                onToggle={() => setShowCurrentPassword((prev) => !prev)}
                fieldLabel="current password"
              />
            }
            required
          />
          <Input
            label="New password"
            type={showNewPassword ? "text" : "password"}
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => {
              setNewPassword(e.target.value);
              if (passwordErrors.newPassword) {
                setPasswordErrors((prev) => ({
                  ...prev,
                  newPassword: undefined,
                }));
              }
            }}
            hint="Use at least 8 characters."
            error={passwordErrors.newPassword}
            rightElement={
              <PasswordVisibilityButton
                visible={showNewPassword}
                onToggle={() => setShowNewPassword((prev) => !prev)}
                fieldLabel="new password"
              />
            }
            required
          />
          <Input
            label="Confirm new password"
            type={showConfirmPassword ? "text" : "password"}
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => {
              setConfirmPassword(e.target.value);
              if (passwordErrors.confirmPassword) {
                setPasswordErrors((prev) => ({
                  ...prev,
                  confirmPassword: undefined,
                }));
              }
            }}
            error={passwordErrors.confirmPassword}
            rightElement={
              <PasswordVisibilityButton
                visible={showConfirmPassword}
                onToggle={() => setShowConfirmPassword((prev) => !prev)}
                fieldLabel="confirm new password"
              />
            }
            required
          />
          <div className="pt-2">
            <Button type="submit" variant="primary" loading={savingPassword}>
              Update password
            </Button>
          </div>
        </form>
      ),
    },
  ];

  return (
    <AccountShell>
      <PageHeader
        breadcrumbs={[{ label: "Home", href: "/" }, { label: "Profile" }]}
        title="Profile"
        description="Manage your personal details and account password."
        actions={
          <Button
            type="button"
            variant="secondary"
            leftIcon={<LogOut className="h-4 w-4" aria-hidden="true" />}
            onClick={handleSignOut}
          >
            Sign out
          </Button>
        }
      />

      {loading ? (
        <ProfileSkeleton />
      ) : error || !profile ? (
        <AccountErrorBanner
          message={error ?? "Could not load profile. Try again."}
          onRetry={loadProfile}
        />
      ) : (
        <div className="space-y-6">
          {/* Account summary card */}
          <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-line bg-tile p-5 sm:p-6">
            <div
              aria-hidden="true"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-cobalt-soft font-display text-lg font-bold text-cobalt"
            >
              {profile.name.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-lg font-bold text-ink truncate">
                  {profile.name}
                </h2>
                <Badge variant={profile.role === "admin" ? "info" : "default"}>
                  {profile.role === "admin" ? "Admin" : "Member"}
                </Badge>
              </div>
              <p className="mt-0.5 truncate text-sm text-ink-soft">
                {profile.email}
              </p>
              <p className="mt-1 text-xs text-ink-soft">
                Member since {format(new Date(profile.createdAt), "MMMM d, yyyy")}
              </p>
            </div>
          </div>

          {/* Details / Password Tabs */}
          <div className="rounded-2xl border border-line bg-tile p-5 sm:p-6">
            <Tabs variant="underline" items={tabItems} />
          </div>
        </div>
      )}
    </AccountShell>
  );
}

export default function ProfilePage() {
  return (
    <ProtectedRoute>
      <ProfileContent />
    </ProtectedRoute>
  );
}
