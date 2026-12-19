"use client";

import React from "react";
import { Radio, RadioGroup } from "@headlessui/react";
import clsx from "clsx";
import { ArrowRight, MapPin, Plus } from "lucide-react";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import Toggle from "@/components/ui/Toggle";
import { Address, CreateAddressInput } from "@/types/address";

export type AddressFormErrors = Partial<
  Record<keyof CreateAddressInput, string>
>;

export interface AddressStepProps {
  addresses: Address[];
  selectedAddressId: string;
  onSelectAddress: (id: string) => void;
  showNewAddressForm: boolean;
  onToggleNewAddressForm: (show: boolean) => void;
  addressForm: CreateAddressInput;
  onAddressFormChange: (
    updater: (prev: CreateAddressInput) => CreateAddressInput
  ) => void;
  addressErrors: AddressFormErrors;
  onClearAddressError: (field: keyof CreateAddressInput) => void;
  savingAddress: boolean;
  onSaveNewAddress: (e: React.FormEvent) => void;
  onContinueToReview: () => void;
  hasUnavailableItems: boolean;
}

export default function AddressStep({
  addresses,
  selectedAddressId,
  onSelectAddress,
  showNewAddressForm,
  onToggleNewAddressForm,
  addressForm,
  onAddressFormChange,
  addressErrors,
  onClearAddressError,
  savingAddress,
  onSaveNewAddress,
  onContinueToReview,
  hasUnavailableItems,
}: AddressStepProps) {
  const canContinue =
    Boolean(selectedAddressId) && !showNewAddressForm && !hasUnavailableItems;

  const updateField = <K extends keyof CreateAddressInput>(
    field: K,
    value: CreateAddressInput[K]
  ) => {
    onAddressFormChange((prev) => ({ ...prev, [field]: value }));
    onClearAddressError(field);
  };

  return (
    <section
      aria-labelledby="checkout-address-heading"
      className="rounded-2xl border border-line bg-tile p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <MapPin className="h-5 w-5 text-ink-soft" aria-hidden="true" />
          <h2
            id="checkout-address-heading"
            className="font-display text-xl font-semibold text-ink"
          >
            Shipping address
          </h2>
        </div>

        {addresses.length > 0 && (
          <Button
            type="button"
            variant={showNewAddressForm ? "ghost" : "secondary"}
            size="sm"
            onClick={() => onToggleNewAddressForm(!showNewAddressForm)}
            leftIcon={
              showNewAddressForm ? undefined : (
                <Plus className="h-4 w-4" aria-hidden="true" />
              )
            }
          >
            {showNewAddressForm ? "Cancel" : "Add a new address"}
          </Button>
        )}
      </div>

      {addresses.length > 0 && (
        <RadioGroup
          value={selectedAddressId}
          onChange={onSelectAddress}
          aria-label="Saved shipping addresses"
          className="mt-5 space-y-3"
        >
          {addresses.map((address) => (
            <Radio
              key={address.id}
              value={address.id}
              className={clsx(
                "group flex cursor-pointer items-start gap-3.5 rounded-2xl border p-4 motion-safe:transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt focus-visible:ring-offset-2",
                "border-line bg-tile hover:border-ink-soft/40 data-[checked]:border-cobalt data-[checked]:bg-cobalt-soft/35"
              )}
            >
              <span
                aria-hidden="true"
                className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-line bg-tile motion-safe:transition-colors group-data-[checked]:border-cobalt group-data-[checked]:bg-cobalt"
              >
                <span className="h-2 w-2 rounded-full bg-white opacity-0 group-data-[checked]:opacity-100" />
              </span>

              <div className="min-w-0 flex-1 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-ink">
                    {address.fullName}
                  </span>
                  {address.isDefault && <Badge variant="info">Default</Badge>}
                </div>
                <p className="mt-1 text-ink-soft">{address.line1}</p>
                {address.line2 && (
                  <p className="text-ink-soft">{address.line2}</p>
                )}
                <p className="text-ink-soft">
                  {address.city}, {address.state} {address.postalCode}
                </p>
                <p className="text-ink-soft">{address.country}</p>
                <p className="mt-1 text-xs text-ink-soft">
                  Phone {address.phone}
                </p>
              </div>
            </Radio>
          ))}
        </RadioGroup>
      )}

      {showNewAddressForm && (
        <form
          onSubmit={onSaveNewAddress}
          noValidate
          className={clsx(
            addresses.length > 0 && "mt-6 border-t border-line pt-6",
            addresses.length === 0 && "mt-5"
          )}
        >
          <h3 className="font-display text-base font-semibold text-ink">
            {addresses.length === 0
              ? "Enter your shipping address"
              : "Add a new address"}
          </h3>
          <p className="mt-1 mb-4 text-sm text-ink-soft">
            Save this address to continue to order review.
          </p>

          <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
            <Input
              label="Full name"
              type="text"
              autoComplete="name"
              value={addressForm.fullName}
              onChange={(e) => updateField("fullName", e.target.value)}
              error={addressErrors.fullName}
              required
            />
            <Input
              label="Phone"
              type="tel"
              autoComplete="tel"
              value={addressForm.phone}
              onChange={(e) => updateField("phone", e.target.value)}
              error={addressErrors.phone}
              required
            />
          </div>

          <Input
            label="Address line 1"
            type="text"
            autoComplete="address-line1"
            value={addressForm.line1}
            onChange={(e) => updateField("line1", e.target.value)}
            error={addressErrors.line1}
            required
          />

          <Input
            label="Address line 2 (optional)"
            type="text"
            autoComplete="address-line2"
            value={addressForm.line2 ?? ""}
            onChange={(e) => updateField("line2", e.target.value)}
            error={addressErrors.line2}
          />

          <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
            <Input
              label="City"
              type="text"
              autoComplete="address-level2"
              value={addressForm.city}
              onChange={(e) => updateField("city", e.target.value)}
              error={addressErrors.city}
              required
            />
            <Input
              label="State or province"
              type="text"
              autoComplete="address-level1"
              value={addressForm.state}
              onChange={(e) => updateField("state", e.target.value)}
              error={addressErrors.state}
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
            <Input
              label="Postal code"
              type="text"
              autoComplete="postal-code"
              value={addressForm.postalCode}
              onChange={(e) => updateField("postalCode", e.target.value)}
              error={addressErrors.postalCode}
              required
            />
            <Input
              label="Country"
              type="text"
              autoComplete="country-name"
              value={addressForm.country}
              onChange={(e) => updateField("country", e.target.value)}
              error={addressErrors.country}
              required
            />
          </div>

          <div className="mb-5 rounded-xl border border-line bg-paper px-3.5 py-2.5">
            <Toggle
              label="Set as default address"
              description="Use this address automatically on future orders"
              checked={Boolean(addressForm.isDefault)}
              onChange={(checked) => updateField("isDefault", checked)}
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" variant="primary" loading={savingAddress}>
              Save address
            </Button>
            {addresses.length > 0 && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => onToggleNewAddressForm(false)}
                disabled={savingAddress}
              >
                Cancel
              </Button>
            )}
          </div>
        </form>
      )}

      <div className="mt-6 border-t border-line pt-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-xs text-ink-soft">
            {showNewAddressForm
              ? "Save or cancel the new address form to continue."
              : !selectedAddressId
                ? "Select or save a shipping address to continue."
                : "Next step: review items and confirm totals."}
          </div>
          <Button
            type="button"
            variant="primary"
            size="lg"
            disabled={!canContinue}
            onClick={onContinueToReview}
            rightIcon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}
          >
            Continue to review
          </Button>
        </div>
      </div>
    </section>
  );
}
