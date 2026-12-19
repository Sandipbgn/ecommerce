import type { RequestHandler } from 'express';
import prisma from '../lib/prisma';
import { HttpError } from '../lib/http-error';
import { PUBLIC_USER_SELECT } from '../services/auth';
import type { UpdateMeInput } from '../schemas/user.schema';

export const getMe: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new HttpError(401, 'Not authorized');
  }

  const user = await prisma.user.findUnique({
    where: { id: req.user.id },
    select: PUBLIC_USER_SELECT,
  });

  if (!user) {
    throw new HttpError(401, 'Not authorized, user not found');
  }

  res.status(200).json({
    message: 'User profile',
    data: user,
  });
};

export const updateMe: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new HttpError(401, 'Not authorized');
  }

  const body = (req.valid?.body ?? {}) as UpdateMeInput;
  const user = await prisma.user.update({
    where: { id: req.user.id },
    data: {
      ...(body.name !== undefined ? { name: body.name } : {}),
      ...(body.phone !== undefined ? { phone: body.phone } : {}),
    },
    select: PUBLIC_USER_SELECT,
  });

  res.status(200).json({
    message: 'Profile updated successfully',
    data: user,
  });
};
