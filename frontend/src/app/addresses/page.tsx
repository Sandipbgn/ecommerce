"use client";

import { useCallback, useEffect, useState } from "react";
import clsx from "clsx";
import { MapPin, Pencil, Phone, Plus, Trash2 } from "lucide-react";
import { toast } from "react-hot-toast";
import AccountErrorBanner from "@/components/account/AccountErrorBanner";
import AccountShell from "@/components/account/AccountShell";
import { AddressGridSkeleton } from "@/components/account/AccountSkeletons";
import ProtectedRoute from "@/components/auth/ProtectedRoute";
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  Input,
  Modal,
  PageHeader,
  Toggle,
} from "@/components/ui";
import { getErrorMessage } from "@/lib/api-error";
import { addressService } from "@/services/address.service";
import { Address, CreateAddressInput } from "@/types/address";

interface AddressFormState {
  fullName: string;
  phone: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  isDefault: boolean;
}

const EMPTY_FORM: AddressFormState = {
  fullName: "",
  phone: "",
  line1: "",
  line2: "",
  city: "",
  state: "",
  postalCode: "",
  country: "",
  isDefault: false,
};

type FormErrors = Partial<Record<keyof AddressFormState, string>>;

function AddressesContent() {
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingAddress, setEditingAddress] = useState<Address | null>(null);
  const [form, setForm] = useState<AddressFormState>(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState<FormErrors>({});
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Address | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [settingDefaultId, setSettingDefaultId] = useState<string | null>(null);

  const fetchAddresses = useCallback(async (options?: { silent?: boolean }) => {
    const silent = Boolean(options?.silent);
    try {
      if (!silent) {
        setLoading(true);
      }
      setError(null);
      const data = await addressService.getAddresses();
      setAddresses(data);
    } catch (err) {
      const msg = getErrorMessage(err, "Could not load addresses. Try again.");
      if (!silent) {
        setError(msg);
      }
      toast.error(msg);
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    fetchAddresses();
  }, [fetchAddresses]);

  const openCreateModal = () => {
    setEditingAddress(null);
    setForm({
      ...EMPTY_FORM,
      isDefault: addresses.length === 0,
    });
    setFormErrors({});
    setModalOpen(true);
  };

  const openEditModal = (address: Address) => {
    setEditingAddress(address);
    setForm({
      fullName: address.fullName,
      phone: address.phone,
      line1: address.line1,
      line2: address.line2 ?? "",
      city: address.city,
      state: address.state,
      postalCode: address.postalCode,
      country: address.country,
      isDefault: address.isDefault,
    });
    setFormErrors({});
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    setModalOpen(false);
    setEditingAddress(null);
    setFormErrors({});
  };

  const updateField = <K extends keyof AddressFormState>(
    field: K,
    value: AddressFormState[K]
  ) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (formErrors[field]) {
      setFormErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  const validateForm = (): boolean => {
    const errors: FormErrors = {};
    if (!form.fullName.trim()) errors.fullName = "Enter a full name.";
    if (!form.phone.trim()) errors.phone = "Enter a phone number.";
    if (!form.line1.trim()) errors.line1 = "Enter a street address.";
    if (!form.city.trim()) errors.city = "Enter a city.";
    if (!form.state.trim()) errors.state = "Enter a state or province.";
    if (!form.postalCode.trim()) errors.postalCode = "Enter a postal code.";
    if (!form.country.trim()) errors.country = "Enter a country.";
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;

    const payload: CreateAddressInput = {
      fullName: form.fullName.trim(),
      phone: form.phone.trim(),
      line1: form.line1.trim(),
      line2: form.line2.trim() || undefined,
      city: form.city.trim(),
      state: form.state.trim(),
      postalCode: form.postalCode.trim(),
      country: form.country.trim(),
      isDefault: form.isDefault,
    };

    try {
      setSaving(true);
      if (editingAddress) {
        await addressService.updateAddress(editingAddress.id, payload);
        toast.success("Changes saved");
      } else {
        await addressService.createAddress(payload);
        toast.success("Address added");
      }
      setModalOpen(false);
      setEditingAddress(null);
      await fetchAddresses({ silent: true });
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not save address."));
    } finally {
      setSaving(false);
    }
  };

  const handleSetDefault = async (address: Address) => {
    try {
      setSettingDefaultId(address.id);
      await addressService.setDefaultAddress(address.id);
      toast.success("Default address updated");
      await fetchAddresses({ silent: true });
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not update default address."));
    } finally {
      setSettingDefaultId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      await addressService.deleteAddress(deleteTarget.id);
      setDeleteTarget(null);
      toast.success("Address deleted");
      await fetchAddresses({ silent: true });
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not delete address."));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AccountShell>
      <PageHeader
        breadcrumbs={[{ label: "Home", href: "/" }, { label: "Addresses" }]}
        title="Addresses"
        count={!loading && !error ? addresses.length : undefined}
        description="Manage shipping addresses for faster checkout."
        actions={
          <Button
            type="button"
            variant="primary"
            leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
            onClick={openCreateModal}
          >
            Add address
          </Button>
        }
      />

      {loading ? (
        <AddressGridSkeleton />
      ) : error ? (
        <AccountErrorBanner message={error} onRetry={() => fetchAddresses()} />
      ) : addresses.length === 0 ? (
        <EmptyState
          icon={<MapPin className="h-5 w-5" aria-hidden="true" />}
          title="No saved addresses"
          description="Add a shipping address to use during checkout."
          action={
            <Button
              type="button"
              variant="primary"
              leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
              onClick={openCreateModal}
            >
              Add address
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {addresses.map((address) => (
            <article
              key={address.id}
              className={clsx(
                "flex flex-col justify-between rounded-2xl border bg-tile p-5",
                address.isDefault
                  ? "border-cobalt bg-cobalt-soft/15"
                  : "border-line"
              )}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-display text-base font-semibold text-ink">
                    {address.fullName}
                  </h2>
                  {address.isDefault && <Badge variant="info">Default</Badge>}
                </div>

                <address className="mt-3 space-y-1 text-sm not-italic text-ink-soft">
                  <p className="text-ink">{address.line1}</p>
                  {address.line2 && <p>{address.line2}</p>}
                  <p>
                    {address.city}, {address.state} {address.postalCode}
                  </p>
                  <p>{address.country}</p>
                  <p className="flex items-center gap-1.5 pt-1.5 text-ink-soft">
                    <Phone
                      className="h-3.5 w-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{address.phone}</span>
                  </p>
                </address>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4">
                {!address.isDefault && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    loading={settingDefaultId === address.id}
                    disabled={settingDefaultId !== null}
                    onClick={() => handleSetDefault(address)}
                  >
                    Set as default
                  </Button>
                )}
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  leftIcon={<Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={() => openEditModal(address)}
                >
                  Edit
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  leftIcon={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
                  className="text-bad hover:bg-bad-soft/60 sm:ml-auto"
                  onClick={() => setDeleteTarget(address)}
                >
                  Delete
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={closeModal}
        title={editingAddress ? "Edit address" : "Add address"}
        description={
          editingAddress
            ? "Update your saved shipping details."
            : "Enter shipping details to save this address."
        }
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={closeModal}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="address-form"
              variant="primary"
              loading={saving}
            >
              {editingAddress ? "Save changes" : "Add address"}
            </Button>
          </>
        }
      >
        <form id="address-form" onSubmit={handleSubmit} noValidate>
          <Input
            label="Full name"
            autoComplete="name"
            value={form.fullName}
            onChange={(e) => updateField("fullName", e.target.value)}
            error={formErrors.fullName}
            placeholder="John Appleseed"
            required
          />
          <Input
            label="Phone"
            type="tel"
            autoComplete="tel"
            value={form.phone}
            onChange={(e) => updateField("phone", e.target.value)}
            error={formErrors.phone}
            placeholder="+1 555 123 4567"
            required
          />
          <Input
            label="Address line 1"
            autoComplete="address-line1"
            value={form.line1}
            onChange={(e) => updateField("line1", e.target.value)}
            error={formErrors.line1}
            placeholder="123 Main St"
            required
          />
          <Input
            label="Address line 2"
            autoComplete="address-line2"
            value={form.line2}
            onChange={(e) => updateField("line2", e.target.value)}
            placeholder="Apt 4B"
            hint="Optional — apartment, suite, or floor"
          />
          <div className="grid grid-cols-1 gap-x-3 sm:grid-cols-2">
            <Input
              label="City"
              autoComplete="address-level2"
              value={form.city}
              onChange={(e) => updateField("city", e.target.value)}
              error={formErrors.city}
              required
            />
            <Input
              label="State or province"
              autoComplete="address-level1"
              value={form.state}
              onChange={(e) => updateField("state", e.target.value)}
              error={formErrors.state}
              required
            />
          </div>
          <div className="grid grid-cols-1 gap-x-3 sm:grid-cols-2">
            <Input
              label="Postal code"
              autoComplete="postal-code"
              value={form.postalCode}
              onChange={(e) => updateField("postalCode", e.target.value)}
              error={formErrors.postalCode}
              required
            />
            <Input
              label="Country"
              autoComplete="country-name"
              value={form.country}
              onChange={(e) => updateField("country", e.target.value)}
              error={formErrors.country}
              required
            />
          </div>

          <div className="rounded-xl border border-line bg-paper p-3.5">
            <Toggle
              label="Set as default shipping address"
              description="Pre-selected automatically during checkout."
              checked={form.isDefault}
              onChange={(checked) => updateField("isDefault", checked)}
            />
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        onConfirm={handleDelete}
        title="Delete address"
        message={
          deleteTarget
            ? `Delete the address for ${deleteTarget.fullName} (${deleteTarget.line1})?`
            : ""
        }
        confirmLabel="Delete address"
        cancelLabel="Cancel"
        variant="danger"
        loading={deleting}
      />
    </AccountShell>
  );
}

export default function AddressesPage() {
  return (
    <ProtectedRoute>
      <AddressesContent />
    </ProtectedRoute>
  );
}
