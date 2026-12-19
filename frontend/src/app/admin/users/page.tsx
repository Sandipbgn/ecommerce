"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { format } from "date-fns";
import {
  AlertCircle,
  Eye,
  EyeOff,
  KeyRound,
  Search,
  UserCheck,
  User as UserIcon,
  Users,
  UserX,
} from "lucide-react";
import { toast } from "react-hot-toast";
import { useAuth } from "@/context/AuthContext";
import { userService } from "@/services/user.service";
import { getErrorMessage } from "@/lib/api-error";
import { formatPrice } from "@/lib/money";
import { AdminUserDetail, AdminUserListItem, Role } from "@/types/user";
import Badge, { StatusBadge } from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import DropdownMenu from "@/components/ui/DropdownMenu";
import EmptyState from "@/components/ui/EmptyState";
import Input from "@/components/ui/Input";
import Modal from "@/components/ui/Modal";
import PageHeader from "@/components/ui/PageHeader";
import Pagination from "@/components/ui/Pagination";
import Select, { SelectOption } from "@/components/ui/Select";
import Skeleton, { TableSkeleton } from "@/components/ui/Skeleton";
import Table, { TableColumn } from "@/components/ui/Table";
import Toolbar from "@/components/ui/Toolbar";

const PAGE_LIMIT = 10;

const ROLE_OPTIONS: SelectOption[] = [
  { value: "user", label: "User" },
  { value: "admin", label: "Admin" },
];

const ACTIVE_OPTIONS: SelectOption[] = [
  { value: "true", label: "Active" },
  { value: "false", label: "Inactive" },
];

function UserDetailSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-3">
      {Array.from({ length: 6 }, (_, i) => (
        <div
          key={i}
          className="flex items-center justify-between border-b border-line pb-2.5 last:border-b-0"
        >
          <Skeleton className="h-4 w-24" rounded="md" />
          <Skeleton className="h-4 w-36" rounded="md" />
        </div>
      ))}
    </div>
  );
}

export default function AdminUsersPage() {
  const { user: currentUser, loading: authLoading } = useAuth();
  const [users, setUsers] = useState<AdminUserListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<Role | "">("");
  const [activeFilter, setActiveFilter] = useState<"" | "true" | "false">("");

  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);

  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedDetail, setSelectedDetail] =
    useState<AdminUserDetail | null>(null);

  const [deactivateTarget, setDeactivateTarget] =
    useState<AdminUserListItem | null>(null);
  const [deactivating, setDeactivating] = useState(false);

  const [resetTarget, setResetTarget] = useState<AdminUserListItem | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [resetting, setResetting] = useState(false);

  const fetchUsers = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await userService.getAdminUsers({
        page,
        limit: PAGE_LIMIT,
        ...(appliedSearch.trim() ? { search: appliedSearch.trim() } : {}),
        ...(roleFilter ? { role: roleFilter } : {}),
        ...(activeFilter !== "" ? { isActive: activeFilter === "true" } : {}),
      });
      setUsers(res.data);
      setTotalPages(res.meta.pages || 1);
      setTotal(res.meta.total);
    } catch (err) {
      const msg = getErrorMessage(err, "Could not load users. Try again.");
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [page, appliedSearch, roleFilter, activeFilter]);

  useEffect(() => {
    if (currentUser?.role === "admin") {
      fetchUsers();
    }
  }, [currentUser, fetchUsers]);

  const hasFilters = Boolean(appliedSearch.trim() || roleFilter || activeFilter);

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    setAppliedSearch(searchInput);
    setPage(1);
  };

  const handleClearFilters = () => {
    setSearchInput("");
    setAppliedSearch("");
    setRoleFilter("");
    setActiveFilter("");
    setPage(1);
  };

  const handleRoleChange = async (targetUser: AdminUserListItem, role: Role) => {
    if (role === targetUser.role) return;
    try {
      setUpdatingUserId(targetUser.id);
      await userService.updateAdminUser(targetUser.id, { role });
      toast.success(`Role updated for ${targetUser.name}`);
      await fetchUsers();
    } catch (err) {
      toast.error(
        getErrorMessage(err, "Could not update user role. Try again.")
      );
    } finally {
      setUpdatingUserId(null);
    }
  };

  const handleActivateUser = async (targetUser: AdminUserListItem) => {
    try {
      setUpdatingUserId(targetUser.id);
      await userService.updateAdminUser(targetUser.id, { isActive: true });
      toast.success("User activated");
      await fetchUsers();
    } catch (err) {
      toast.error(
        getErrorMessage(err, "Could not activate user. Try again.")
      );
    } finally {
      setUpdatingUserId(null);
    }
  };

  const handleDeactivateConfirm = async () => {
    if (!deactivateTarget) return;
    try {
      setDeactivating(true);
      await userService.updateAdminUser(deactivateTarget.id, {
        isActive: false,
      });
      toast.success("User deactivated");
      setDeactivateTarget(null);
      await fetchUsers();
    } catch (err) {
      toast.error(
        getErrorMessage(err, "Could not deactivate user. Try again.")
      );
    } finally {
      setDeactivating(false);
    }
  };

  const openDetailModal = async (targetUser: AdminUserListItem) => {
    setDetailModalOpen(true);
    setSelectedDetail(null);
    try {
      setDetailLoading(true);
      const detail = await userService.getAdminUserById(targetUser.id);
      setSelectedDetail(detail);
    } catch (err) {
      toast.error(
        getErrorMessage(err, "Could not load user details. Try again.")
      );
      setDetailModalOpen(false);
    } finally {
      setDetailLoading(false);
    }
  };

  const openResetModal = (targetUser: AdminUserListItem) => {
    setResetTarget(targetUser);
    setNewPassword("");
    setConfirmPassword("");
    setShowNewPassword(false);
    setShowConfirmPassword(false);
  };

  const handleResetPasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    if (newPassword.length < 8) {
      toast.error("Password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("Passwords do not match.");
      return;
    }

    try {
      setResetting(true);
      await userService.resetAdminUserPassword(resetTarget.id, newPassword);
      toast.success("Password reset");
      setResetTarget(null);
    } catch (err) {
      toast.error(
        getErrorMessage(err, "Could not reset password. Try again.")
      );
    } finally {
      setResetting(false);
    }
  };

  const columns: TableColumn<AdminUserListItem>[] = [
    {
      key: "user",
      header: "User",
      render: (u) => (
        <div className="min-w-[180px]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-ink">{u.name}</span>
            {currentUser?.id === u.id && <Badge variant="info">You</Badge>}
          </div>
          <div className="text-xs text-ink-soft">{u.email}</div>
        </div>
      ),
    },
    {
      key: "role",
      header: "Role",
      render: (u) => (
        <Select
          aria-label={`Role for ${u.name}`}
          value={u.role}
          disabled={updatingUserId === u.id}
          onValueChange={(val) => handleRoleChange(u, val as Role)}
          options={ROLE_OPTIONS}
          wrapperClassName="mb-0 w-28"
        />
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (u) => (
        <StatusBadge status={u.isActive ? "active" : "inactive"} />
      ),
    },
    {
      key: "orders",
      header: "Orders",
      align: "right",
      render: (u) => (
        <span className="tabular-nums text-ink">
          {u.orderCount ?? u._count?.orders ?? 0}
        </span>
      ),
    },
    {
      key: "joined",
      header: "Joined",
      render: (u) => (
        <span className="text-xs tabular-nums text-ink-soft">
          {format(new Date(u.createdAt), "MMM d, yyyy")}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (u) => {
        const isUpdating = updatingUserId === u.id;
        return (
          <DropdownMenu
            ariaLabel={`Actions for ${u.name}`}
            items={[
              {
                id: "details",
                label: "View details",
                icon: <UserIcon className="h-4 w-4 text-ink-soft" />,
                onClick: () => openDetailModal(u),
              },
              {
                id: "reset",
                label: "Reset password",
                icon: <KeyRound className="h-4 w-4 text-ink-soft" />,
                onClick: () => openResetModal(u),
              },
              u.isActive
                ? {
                    id: "deactivate",
                    label: "Deactivate",
                    icon: <UserX className="h-4 w-4" />,
                    danger: true,
                    disabled: isUpdating,
                    onClick: () => setDeactivateTarget(u),
                  }
                : {
                    id: "activate",
                    label: "Activate",
                    icon: <UserCheck className="h-4 w-4 text-ink-soft" />,
                    disabled: isUpdating,
                    onClick: () => handleActivateUser(u),
                  },
            ]}
          />
        );
      },
    },
  ];

  if (authLoading) {
    return (
      <div className="space-y-5">
        <PageHeader title="Users" />
        <TableSkeleton rows={6} columns={6} compact />
      </div>
    );
  }

  if (!currentUser || currentUser.role !== "admin") {
    return null;
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Users"
        count={!loading && !error ? total : undefined}
        description="Manage customer accounts, admin roles, access status, and password resets."
      />

      <form onSubmit={handleSearchSubmit}>
        <Toolbar
          actions={
            <>
              <Button type="submit" variant="secondary">
                Search
              </Button>
              {hasFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={handleClearFilters}
                >
                  Clear filters
                </Button>
              )}
            </>
          }
        >
          <div className="w-full sm:w-64">
            <Input
              label="Search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Name or email"
              leftIcon={<Search className="h-4 w-4" />}
              wrapperClassName="mb-0"
            />
          </div>

          <div className="w-full sm:w-40">
            <Select
              label="Role"
              placeholder="All roles"
              value={roleFilter}
              onValueChange={(val) => {
                setRoleFilter(val as Role | "");
                setPage(1);
              }}
              options={ROLE_OPTIONS}
              wrapperClassName="mb-0"
            />
          </div>

          <div className="w-full sm:w-40">
            <Select
              label="Status"
              placeholder="All statuses"
              value={activeFilter}
              onValueChange={(val) => {
                setActiveFilter(val as "" | "true" | "false");
                setPage(1);
              }}
              options={ACTIVE_OPTIONS}
              wrapperClassName="mb-0"
            />
          </div>
        </Toolbar>
      </form>

      {loading ? (
        <TableSkeleton rows={6} columns={6} compact />
      ) : error ? (
        <EmptyState
          icon={<AlertCircle className="h-5 w-5 text-bad" aria-hidden="true" />}
          title="Could not load users"
          description={error}
          action={
            <Button type="button" variant="secondary" onClick={fetchUsers}>
              Try again
            </Button>
          }
        />
      ) : users.length === 0 ? (
        <EmptyState
          icon={<Users className="h-5 w-5" aria-hidden="true" />}
          title={hasFilters ? "No matching users" : "No users yet"}
          description={
            hasFilters
              ? "Clear the active filters or search with a different name or email."
              : "Registered accounts will appear here."
          }
          action={
            hasFilters ? (
              <Button
                type="button"
                variant="secondary"
                onClick={handleClearFilters}
              >
                Clear filters
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <Table
            columns={columns}
            data={users}
            keyExtractor={(u) => u.id}
            compact
          />
          <Pagination
            page={page}
            totalPages={totalPages}
            total={total}
            limit={PAGE_LIMIT}
            onPageChange={setPage}
          />
        </>
      )}

      {/* User Detail Modal */}
      <Modal
        open={detailModalOpen}
        onClose={() => setDetailModalOpen(false)}
        title="User details"
        footer={
          <>
            {selectedDetail && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  const detail = selectedDetail;
                  setDetailModalOpen(false);
                  openResetModal(detail);
                }}
              >
                Reset password
              </Button>
            )}
            <Button
              type="button"
              variant="primary"
              onClick={() => setDetailModalOpen(false)}
            >
              Close
            </Button>
          </>
        }
      >
        {detailLoading || !selectedDetail ? (
          <UserDetailSkeleton />
        ) : (
          <dl className="divide-y divide-line text-sm">
            <div className="flex items-center justify-between gap-4 py-2.5">
              <dt className="shrink-0 text-ink-soft">Name</dt>
              <dd className="min-w-0 break-words text-right font-medium text-ink">
                {selectedDetail.name}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-2.5">
              <dt className="shrink-0 text-ink-soft">Email</dt>
              <dd className="min-w-0 break-all text-right text-ink">
                {selectedDetail.email}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-2.5">
              <dt className="shrink-0 text-ink-soft">Phone</dt>
              <dd className="min-w-0 break-words text-right text-ink">
                {selectedDetail.phone || "—"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-2.5">
              <dt className="shrink-0 text-ink-soft">Role</dt>
              <dd className="capitalize text-ink">{selectedDetail.role}</dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-2.5">
              <dt className="shrink-0 text-ink-soft">Status</dt>
              <dd>
                <StatusBadge
                  status={selectedDetail.isActive ? "active" : "inactive"}
                />
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-2.5">
              <dt className="shrink-0 text-ink-soft">Joined</dt>
              <dd className="tabular-nums text-ink">
                {format(new Date(selectedDetail.createdAt), "MMM d, yyyy")}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-2.5">
              <dt className="shrink-0 text-ink-soft">Total orders</dt>
              <dd className="font-semibold tabular-nums text-ink">
                {selectedDetail.orderCount}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 pt-2.5">
              <dt className="shrink-0 text-ink-soft">Total spent</dt>
              <dd className="font-semibold tabular-nums text-ink">
                {formatPrice(selectedDetail.totalSpent)}
              </dd>
            </div>
          </dl>
        )}
      </Modal>

      {/* Reset Password Modal */}
      <Modal
        open={resetTarget !== null}
        onClose={() => !resetting && setResetTarget(null)}
        title={
          resetTarget
            ? `Reset password (${resetTarget.name})`
            : "Reset password"
        }
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setResetTarget(null)}
              disabled={resetting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="reset-password-form"
              variant="danger"
              loading={resetting}
            >
              Reset password
            </Button>
          </>
        }
      >
        <form
          id="reset-password-form"
          onSubmit={handleResetPasswordSubmit}
          className="space-y-4"
        >
          <p className="rounded-xl border border-line bg-paper p-3.5 text-sm text-ink-soft">
            Set a new password for{" "}
            <span className="font-medium text-ink">{resetTarget?.email}</span>.
            All active sessions for this user will be revoked.
          </p>

          <Input
            label="New password"
            type={showNewPassword ? "text" : "password"}
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            hint="Use at least 8 characters."
            wrapperClassName="mb-0"
            className="pr-11"
            rightElement={
              <button
                type="button"
                onClick={() => setShowNewPassword((prev) => !prev)}
                aria-label={showNewPassword ? "Hide password" : "Show password"}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-soft hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
              >
                {showNewPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            }
            required
          />

          <Input
            label="Confirm password"
            type={showConfirmPassword ? "text" : "password"}
            minLength={8}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            wrapperClassName="mb-0"
            className="pr-11"
            rightElement={
              <button
                type="button"
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                aria-label={
                  showConfirmPassword ? "Hide password" : "Show password"
                }
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-soft hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
              >
                {showConfirmPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            }
            required
          />
        </form>
      </Modal>

      <ConfirmDialog
        open={deactivateTarget !== null}
        onClose={() => !deactivating && setDeactivateTarget(null)}
        onConfirm={handleDeactivateConfirm}
        title="Deactivate user"
        message={
          deactivateTarget
            ? `Deactivate "${deactivateTarget.name}" (${deactivateTarget.email})? Active sessions will be revoked and login will be blocked.`
            : ""
        }
        confirmLabel="Deactivate"
        variant="danger"
        loading={deactivating}
      />
    </div>
  );
}
