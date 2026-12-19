import { api } from "@/lib/axios";
import {
  Address,
  CreateAddressInput,
  UpdateAddressInput,
} from "@/types/address";
import { ApiSuccess } from "@/types/common";

export const addressService = {
  async getAddresses(): Promise<Address[]> {
    const response = await api.get<ApiSuccess<Address[]>>("/addresses");
    return response.data.data;
  },

  async createAddress(input: CreateAddressInput): Promise<Address> {
    const response = await api.post<ApiSuccess<Address>>("/addresses", input);
    return response.data.data;
  },

  async updateAddress(
    id: string,
    input: UpdateAddressInput
  ): Promise<Address> {
    const response = await api.put<ApiSuccess<Address>>(
      `/addresses/${id}`,
      input
    );
    return response.data.data;
  },

  async deleteAddress(id: string): Promise<void> {
    await api.delete<ApiSuccess<null>>(`/addresses/${id}`);
  },

  async setDefaultAddress(id: string): Promise<Address> {
    const response = await api.put<ApiSuccess<Address>>(
      `/addresses/${id}/default`
    );
    return response.data.data;
  },
};
