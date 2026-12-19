import type { Request, RequestHandler } from 'express';
import prisma from '../lib/prisma';
import { HttpError } from '../lib/http-error';
import type {
  AddressIdParams,
  CreateAddressBody,
  UpdateAddressBody,
} from '../schemas/address.schema';

function requireUserId(req: Request): string {
  if (!req.user) {
    throw new HttpError(401, 'Not authorized');
  }
  return req.user.id;
}

export const getAddresses: RequestHandler = async (req, res) => {
  const userId = requireUserId(req);

  const addresses = await prisma.address.findMany({
    where: { userId },
    orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
  });

  res.status(200).json({
    message: 'Addresses fetched successfully',
    data: addresses,
  });
};

export const getAddressById: RequestHandler = async (req, res) => {
  const userId = requireUserId(req);
  const { id } = req.valid?.params as AddressIdParams;

  const address = await prisma.address.findFirst({
    where: { id, userId },
  });

  if (!address) {
    throw new HttpError(404, 'Address not found');
  }

  res.status(200).json({
    message: 'Address fetched successfully',
    data: address,
  });
};

export const createAddress: RequestHandler = async (req, res) => {
  const userId = requireUserId(req);
  const body = req.valid?.body as CreateAddressBody;

  const address = await prisma.$transaction(async (tx) => {
    const existingCount = await tx.address.count({ where: { userId } });
    const isDefault = existingCount === 0 ? true : Boolean(body.isDefault);

    if (isDefault && existingCount > 0) {
      await tx.address.updateMany({
        where: { userId, isDefault: true },
        data: { isDefault: false },
      });
    }

    return tx.address.create({
      data: {
        userId,
        fullName: body.fullName,
        phone: body.phone,
        line1: body.line1,
        line2: body.line2 ?? null,
        city: body.city,
        state: body.state,
        postalCode: body.postalCode,
        country: body.country,
        isDefault,
      },
    });
  });

  res.status(201).json({
    message: 'Address created successfully',
    data: address,
  });
};

export const updateAddress: RequestHandler = async (req, res) => {
  const userId = requireUserId(req);
  const { id } = req.valid?.params as AddressIdParams;
  const body = req.valid?.body as UpdateAddressBody;

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.address.findFirst({
      where: { id, userId },
    });

    if (!existing) {
      throw new HttpError(404, 'Address not found');
    }

    if (body.isDefault === true) {
      await tx.address.updateMany({
        where: { userId, isDefault: true, id: { not: id } },
        data: { isDefault: false },
      });
    }

    return tx.address.update({
      where: { id },
      data: {
        ...(body.fullName !== undefined ? { fullName: body.fullName } : {}),
        ...(body.phone !== undefined ? { phone: body.phone } : {}),
        ...(body.line1 !== undefined ? { line1: body.line1 } : {}),
        ...(body.line2 !== undefined ? { line2: body.line2 } : {}),
        ...(body.city !== undefined ? { city: body.city } : {}),
        ...(body.state !== undefined ? { state: body.state } : {}),
        ...(body.postalCode !== undefined ? { postalCode: body.postalCode } : {}),
        ...(body.country !== undefined ? { country: body.country } : {}),
        ...(body.isDefault !== undefined ? { isDefault: body.isDefault } : {}),
      },
    });
  });

  res.status(200).json({
    message: 'Address updated successfully',
    data: updated,
  });
};

export const setDefaultAddress: RequestHandler = async (req, res) => {
  const userId = requireUserId(req);
  const { id } = req.valid?.params as AddressIdParams;

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.address.findFirst({
      where: { id, userId },
    });

    if (!existing) {
      throw new HttpError(404, 'Address not found');
    }

    await tx.address.updateMany({
      where: { userId, isDefault: true, id: { not: id } },
      data: { isDefault: false },
    });

    return tx.address.update({
      where: { id },
      data: { isDefault: true },
    });
  });

  res.status(200).json({
    message: 'Default address updated successfully',
    data: updated,
  });
};

export const deleteAddress: RequestHandler = async (req, res) => {
  const userId = requireUserId(req);
  const { id } = req.valid?.params as AddressIdParams;

  await prisma.$transaction(async (tx) => {
    const existing = await tx.address.findFirst({
      where: { id, userId },
    });

    if (!existing) {
      throw new HttpError(404, 'Address not found');
    }

    await tx.address.delete({ where: { id } });

    if (existing.isDefault) {
      const newest = await tx.address.findFirst({
        where: { userId },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      });

      if (newest) {
        await tx.address.update({
          where: { id: newest.id },
          data: { isDefault: true },
        });
      }
    }
  });

  res.status(200).json({
    message: 'Address deleted successfully',
    data: null,
  });
};
