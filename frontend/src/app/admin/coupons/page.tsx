"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { format } from "date-fns";
import {
  AlertCircle,
  Edit3,
  Plus,
  Search,
  TicketPercent,
  Trash2,
} from "lucide-react";
import { toast } from "react-hot-toast";
import { useAuth } from "@/context/AuthContext";
import { couponService } from "@/services/coupon.service";
import { getErrorMessage } from "@/lib/api-error";
import { formatPrice } from "@/lib/money";
import {
  Coupon,
  CouponType,
  CreateCouponInput,
  UpdateCouponInput,
} from "@/types/coupon";
import { getCouponStatus, StatusBadge } from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import DropdownMenu from "@/components/ui/DropdownMenu";
import EmptyState from "@/components/ui/EmptyState";
import Input from "@/components/ui/Input";
import Modal from "@/components/ui/Modal";
import PageHeader from "@/components/ui/PageHeader";
import Pagination from "@/components/ui/Pagination";
import Select, { SelectOption } from "@/components/ui/Select";
import { TableSkeleton } from "@/components/ui/Skeleton";
import Table, { TableColumn } from "@/components/ui/Table";
import Toggle from "@/components/ui/Toggle";
import Toolbar from "@/components/ui/Toolbar";

const PAGE_LIMIT = 10;

interface CouponFormState {
  code: string;
  type: CouponType;
  value: string;
  minSubtotal: string;
  maxDiscount: string;
  startsAt: string;
  expiresAt: string;
  usageLimit: string;
  perUserLimit: string;
  isActive: boolean;
}

const EMPTY_FORM: CouponFormState = {
  code: "",
  type: "percent",
  value: "",
  minSubtotal: "",
  maxDiscount: "",
  startsAt: "",
  expiresAt: "",
  usageLimit: "",
  perUserLimit: "",
  isActive: true,
};

const TYPE_OPTIONS: SelectOption[] = [
  { value: "percent", label: "Percentage (%)" },
  { value: "fixed", label: "Fixed amount ($)" },
];

function toDatetimeLocal(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return format(date, "yyyy-MM-dd'T'HH:mm");
}

function formatWindow(
  startsAt: string | null,
  expiresAt: string | null
): string {
  if (!startsAt && !expiresAt) return "Always active";
  if (startsAt && expiresAt) {
    return `${format(new Date(startsAt), "MMM d, yyyy HH:mm")} to ${format(
      new Date(expiresAt),
      "MMM d, yyyy HH:mm"
    )}`;
  }
  if (startsAt) {
    return `Starts ${format(new Date(startsAt), "MMM d, yyyy HH:mm")}`;
  }
  return `Expires ${format(new Date(expiresAt!), "MMM d, yyyy HH:mm")}`;
}

export default function AdminCouponsPage() {
  const { user, loading: authLoading } = useAuth();
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState<"" | "true" | "false">("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<Coupon | null>(null);
  const [form, setForm] = useState<CouponFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [deactivatingCoupon, setDeactivatingCoupon] = useState<Coupon | null>(
    null
  );
  const [deactivating, setDeactivating] = useState(false);

  const fetchCoupons = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await couponService.getAdminCouponsPaginated({
        page,
        limit: PAGE_LIMIT,
        search: search || undefined,
        isActive:
          activeFilter === "" ? undefined : activeFilter === "true",
      });
      setCoupons(res.data);
      setTotalPages(res.meta.pages || 1);
      setTotal(res.meta.total);
    } catch (err) {
      const msg = getErrorMessage(err, "Could not load coupons. Try again.");
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [page, search, activeFilter]);

  useEffect(() => {
    if (user?.role === "admin") {
      fetchCoupons();
    }
  }, [user, fetchCoupons]);

  const hasFilters = Boolean(search || activeFilter);

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    setPage(1);
    setSearch(searchInput.trim().toUpperCase());
  };

  const handleResetFilters = () => {
    setSearchInput("");
    setSearch("");
    setActiveFilter("");
    setPage(1);
  };

  const openCreateModal = () => {
    setEditingCoupon(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEditModal = (coupon: Coupon) => {
    setEditingCoupon(coupon);
    setForm({
      code: coupon.code,
      type: coupon.type,
      value: String(coupon.value),
      minSubtotal: coupon.minSubtotal !== null ? String(coupon.minSubtotal) : "",
      maxDiscount: coupon.maxDiscount !== null ? String(coupon.maxDiscount) : "",
      startsAt: toDatetimeLocal(coupon.startsAt),
      expiresAt: toDatetimeLocal(coupon.expiresAt),
      usageLimit: coupon.usageLimit !== null ? String(coupon.usageLimit) : "",
      perUserLimit:
        coupon.perUserLimit !== null ? String(coupon.perUserLimit) : "",
      isActive: coupon.isActive,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedCode = form.code.trim().toUpperCase();
    if (!trimmedCode) {
      toast.error("Enter a coupon code.");
      return;
    }

    const numValue = Number(form.value);
    if (!Number.isFinite(numValue) || numValue <= 0) {
      toast.error("Discount value must be greater than 0.");
      return;
    }
    if (form.type === "percent" && numValue > 100) {
      toast.error("Percentage discount cannot exceed 100.");
      return;
    }

    const minSubtotal =
      form.minSubtotal.trim() === "" ? null : Number(form.minSubtotal);
    const maxDiscount =
      form.maxDiscount.trim() === "" ? null : Number(form.maxDiscount);
    const usageLimit =
      form.usageLimit.trim() === "" ? null : Number(form.usageLimit);
    const perUserLimit =
      form.perUserLimit.trim() === "" ? null : Number(form.perUserLimit);

    if (
      minSubtotal !== null &&
      (!Number.isFinite(minSubtotal) || minSubtotal < 0)
    ) {
      toast.error("Minimum subtotal must be 0 or greater.");
      return;
    }
    if (
      maxDiscount !== null &&
      (!Number.isFinite(maxDiscount) || maxDiscount <= 0)
    ) {
      toast.error("Maximum discount must be greater than 0.");
      return;
    }
    if (
      usageLimit !== null &&
      (!Number.isInteger(usageLimit) || usageLimit < 1)
    ) {
      toast.error("Usage limit must be a positive whole number.");
      return;
    }
    if (
      perUserLimit !== null &&
      (!Number.isInteger(perUserLimit) || perUserLimit < 1)
    ) {
      toast.error("Per-user limit must be a positive whole number.");
      return;
    }

    const startsAtIso = form.startsAt
      ? new Date(form.startsAt).toISOString()
      : null;
    const expiresAtIso = form.expiresAt
      ? new Date(form.expiresAt).toISOString()
      : null;

    if (
      startsAtIso &&
      expiresAtIso &&
      new Date(startsAtIso) >= new Date(expiresAtIso)
    ) {
      toast.error("Expiry date must be after the start date.");
      return;
    }

    try {
      setSaving(true);
      if (editingCoupon) {
        const payload: UpdateCouponInput = {
          code: trimmedCode,
          type: form.type,
          value: numValue,
          minSubtotal,
          maxDiscount,
          startsAt: startsAtIso,
          expiresAt: expiresAtIso,
          usageLimit,
          perUserLimit,
          isActive: form.isActive,
        };
        await couponService.updateCoupon(editingCoupon.id, payload);
        toast.success("Changes saved");
      } else {
        const payload: CreateCouponInput = {
          code: trimmedCode,
          type: form.type,
          value: numValue,
          ...(minSubtotal !== null ? { minSubtotal } : {}),
          ...(maxDiscount !== null ? { maxDiscount } : {}),
          ...(startsAtIso ? { startsAt: startsAtIso } : {}),
          ...(expiresAtIso ? { expiresAt: expiresAtIso } : {}),
          ...(usageLimit !== null ? { usageLimit } : {}),
          ...(perUserLimit !== null ? { perUserLimit } : {}),
          isActive: form.isActive,
        };
        await couponService.createCoupon(payload);
        toast.success("Coupon created");
      }
      setModalOpen(false);
      await fetchCoupons();
    } catch (err) {
      toast.error(
        getErrorMessage(
          err,
          "Could not save coupon. Check your entries and try again."
        )
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeactivate = async () => {
    if (!deactivatingCoupon) return;
    try {
      setDeactivating(true);
      await couponService.deleteCoupon(deactivatingCoupon.id);
      toast.success("Coupon deactivated");
      setDeactivatingCoupon(null);
      await fetchCoupons();
    } catch (err) {
      toast.error(
        getErrorMessage(err, "Could not deactivate coupon. Try again.")
      );
    } finally {
      setDeactivating(false);
    }
  };

  const columns: TableColumn<Coupon>[] = [
    {
      key: "code",
      header: "Code",
      render: (c) => (
        <span className="font-mono font-semibold text-ink">{c.code}</span>
      ),
    },
    {
      key: "discount",
      header: "Discount",
      render: (c) => (
        <div>
          <div className="font-medium text-ink tabular-nums">
            {c.type === "percent" ? `${c.value}%` : formatPrice(c.value)}
            {c.maxDiscount !== null && (
              <span className="ml-1.5 text-xs font-normal text-ink-soft">
                (max {formatPrice(c.maxDiscount)})
              </span>
            )}
          </div>
          {c.minSubtotal !== null && (
            <div className="text-xs text-ink-soft tabular-nums">
              Min subtotal {formatPrice(c.minSubtotal)}
            </div>
          )}
        </div>
      ),
    },
    {
      key: "usage",
      header: "Usage",
      render: (c) => (
        <div className="tabular-nums">
          <span className="text-ink">
            {c.usedCount} / {c.usageLimit ?? "Unlimited"}
          </span>
          {c.perUserLimit !== null && (
            <div className="text-xs text-ink-soft">
              {c.perUserLimit} per user
            </div>
          )}
        </div>
      ),
    },
    {
      key: "window",
      header: "Active window",
      render: (c) => (
        <span className="text-xs text-ink-soft">
          {formatWindow(c.startsAt, c.expiresAt)}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (c) => <StatusBadge status={getCouponStatus(c)} />,
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (c) => (
        <DropdownMenu
          ariaLabel={`Actions for coupon ${c.code}`}
          items={[
            {
              id: "edit",
              label: "Edit coupon",
              icon: <Edit3 className="h-4 w-4 text-ink-soft" />,
              onClick: () => openEditModal(c),
            },
            ...(c.isActive
              ? [
                  {
                    id: "deactivate",
                    label: "Deactivate",
                    icon: <Trash2 className="h-4 w-4" />,
                    danger: true,
                    onClick: () => setDeactivatingCoupon(c),
                  },
                ]
              : []),
          ]}
        />
      ),
    },
  ];

  if (authLoading) {
    return (
      <div className="space-y-5">
        <PageHeader title="Coupons" />
        <TableSkeleton rows={5} columns={6} compact />
      </div>
    );
  }

  if (!user || user.role !== "admin") {
    return null;
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Coupons"
        count={!loading && !error ? total : undefined}
        description="Create percentage or fixed-amount discount codes with usage limits and active windows."
        actions={
          <Button
            type="button"
            variant="primary"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={openCreateModal}
          >
            Create coupon
          </Button>
        }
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
                  onClick={handleResetFilters}
                >
                  Clear filters
                </Button>
              )}
            </>
          }
        >
          <div className="w-full sm:w-64">
            <Input
              label="Search code"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="e.g. SAVE20"
              leftIcon={<Search className="h-4 w-4" />}
              wrapperClassName="mb-0"
            />
          </div>

          <div className="w-full sm:w-44">
            <Select
              label="Status"
              value={activeFilter}
              onValueChange={(val) => {
                setActiveFilter(val as "" | "true" | "false");
                setPage(1);
              }}
              options={[
                { value: "", label: "All statuses" },
                { value: "true", label: "Active" },
                { value: "false", label: "Inactive" },
              ]}
              wrapperClassName="mb-0"
            />
          </div>
        </Toolbar>
      </form>

      {loading ? (
        <TableSkeleton rows={5} columns={6} compact />
      ) : error ? (
        <EmptyState
          icon={<AlertCircle className="h-5 w-5 text-bad" aria-hidden="true" />}
          title="Could not load coupons"
          description={error}
          action={
            <Button type="button" variant="secondary" onClick={fetchCoupons}>
              Try again
            </Button>
          }
        />
      ) : coupons.length === 0 ? (
        <EmptyState
          icon={<TicketPercent className="h-5 w-5" aria-hidden="true" />}
          title={hasFilters ? "No matching coupons" : "No coupons yet"}
          description={
            hasFilters
              ? "Clear the active filters or search for a different code."
              : "Create a discount coupon for shoppers to apply at checkout."
          }
          action={
            hasFilters ? (
              <Button
                type="button"
                variant="secondary"
                onClick={handleResetFilters}
              >
                Clear filters
              </Button>
            ) : (
              <Button
                type="button"
                variant="primary"
                leftIcon={<Plus className="h-4 w-4" />}
                onClick={openCreateModal}
              >
                Create coupon
              </Button>
            )
          }
        />
      ) : (
        <>
          <Table
            columns={columns}
            data={coupons}
            keyExtractor={(c) => c.id}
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

      {/* Create / Edit Coupon Modal */}
      <Modal
        open={modalOpen}
        onClose={() => !saving && setModalOpen(false)}
        title={
          editingCoupon
            ? `Edit coupon (${editingCoupon.code})`
            : "Create coupon"
        }
        maxWidthClass="max-w-xl"
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setModalOpen(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" form="coupon-form" loading={saving}>
              {editingCoupon ? "Save changes" : "Create coupon"}
            </Button>
          </>
        }
      >
        <form id="coupon-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Code"
              value={form.code}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  code: e.target.value.toUpperCase(),
                }))
              }
              placeholder="SAVE20"
              wrapperClassName="mb-0"
              required
            />
            <Select
              label="Discount type"
              value={form.type}
              onValueChange={(val) =>
                setForm((prev) => ({
                  ...prev,
                  type: val as CouponType,
                }))
              }
              options={TYPE_OPTIONS}
              wrapperClassName="mb-0"
              required
            />
            <Input
              label={form.type === "percent" ? "Value (%)" : "Value ($)"}
              type="number"
              step="0.01"
              min="0.01"
              max={form.type === "percent" ? "100" : undefined}
              value={form.value}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, value: e.target.value }))
              }
              wrapperClassName="mb-0"
              required
            />
            <Input
              label="Minimum subtotal ($)"
              type="number"
              step="0.01"
              min="0"
              value={form.minSubtotal}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, minSubtotal: e.target.value }))
              }
              placeholder="Optional"
              wrapperClassName="mb-0"
            />
            <Input
              label="Maximum discount ($)"
              type="number"
              step="0.01"
              min="0.01"
              value={form.maxDiscount}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, maxDiscount: e.target.value }))
              }
              placeholder="Optional cap"
              hint="Caps percentage discounts."
              wrapperClassName="mb-0"
            />
            <Input
              label="Total usage limit"
              type="number"
              step="1"
              min="1"
              value={form.usageLimit}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, usageLimit: e.target.value }))
              }
              placeholder="Unlimited"
              wrapperClassName="mb-0"
            />
            <Input
              label="Per-user limit"
              type="number"
              step="1"
              min="1"
              value={form.perUserLimit}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, perUserLimit: e.target.value }))
              }
              placeholder="Unlimited"
              wrapperClassName="mb-0"
            />
            <div className="flex items-end">
              <div className="w-full rounded-xl border border-line bg-paper px-3.5 py-2">
                <Toggle
                  label="Active"
                  checked={form.isActive}
                  onChange={(checked) =>
                    setForm((prev) => ({ ...prev, isActive: checked }))
                  }
                />
              </div>
            </div>
            <Input
              label="Starts at"
              type="datetime-local"
              value={form.startsAt}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, startsAt: e.target.value }))
              }
              wrapperClassName="mb-0"
            />
            <Input
              label="Expires at"
              type="datetime-local"
              value={form.expiresAt}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, expiresAt: e.target.value }))
              }
              wrapperClassName="mb-0"
            />
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={deactivatingCoupon !== null}
        onClose={() => !deactivating && setDeactivatingCoupon(null)}
        onConfirm={handleDeactivate}
        title="Deactivate coupon"
        message={
          deactivatingCoupon
            ? `Deactivate coupon "${deactivatingCoupon.code}"? Customers will no longer be able to apply it at checkout.`
            : ""
        }
        confirmLabel="Deactivate"
        variant="danger"
        loading={deactivating}
      />
    </div>
  );
}
