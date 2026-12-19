import type { CookieOptions, Request, RequestHandler, Response } from 'express';
import { env } from '../config/env';
import { HttpError } from '../lib/http-error';
import * as authService from '../services/auth';
import type {
  ChangePasswordInput,
  LoginInput,
  RegisterInput,
} from '../schemas/auth.schema';

const REFRESH_COOKIE_NAME = 'rt';
const MS_PER_DAY = 24 * 60 * 60 * 1000;

function getRefreshCookieBaseOptions(): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production' && env.FRONTEND_URL.startsWith('https'), // plain-http deploys (local docker) must not set Secure or Safari drops the cookie
    path: '/api/auth',
  };
}

function setRefreshCookie(res: Response, refreshToken: string): void {
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
    ...getRefreshCookieBaseOptions(),
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * MS_PER_DAY,
  });
}

function clearRefreshCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE_NAME, getRefreshCookieBaseOptions());
}

function readRefreshCookie(req: Request): string | undefined {
  const cookies = req.cookies as Record<string, unknown> | undefined;
  const raw = cookies?.[REFRESH_COOKIE_NAME];
  return typeof raw === 'string' && raw.length > 0 ? raw : undefined;
}

export const register: RequestHandler = async (req, res) => {
  const body = req.valid?.body as RegisterInput;
  const session = await authService.register(body, req.get('user-agent'));

  setRefreshCookie(res, session.refreshToken);
  res.status(201).json({
    message: 'User registered successfully',
    data: {
      user: session.user,
      accessToken: session.accessToken,
    },
  });
};

export const login: RequestHandler = async (req, res) => {
  const body = req.valid?.body as LoginInput;
  const session = await authService.login(body.email, body.password, req.get('user-agent'));

  setRefreshCookie(res, session.refreshToken);
  res.status(200).json({
    message: 'User logged in successfully',
    data: {
      user: session.user,
      accessToken: session.accessToken,
    },
  });
};

export const refresh: RequestHandler = async (req, res) => {
  const rawToken = readRefreshCookie(req);
  if (!rawToken) {
    throw new HttpError(401, 'Refresh token missing');
  }

  const session = await authService.refresh(rawToken, req.get('user-agent'));

  setRefreshCookie(res, session.refreshToken);
  res.status(200).json({
    message: 'Token refreshed successfully',
    data: {
      user: session.user,
      accessToken: session.accessToken,
    },
  });
};

export const logout: RequestHandler = async (req, res) => {
  const rawToken = readRefreshCookie(req);
  await authService.logout(rawToken);

  clearRefreshCookie(res);
  res.status(200).json({
    message: 'Logged out successfully',
    data: null,
  });
};

export const changePassword: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new HttpError(401, 'Not authorized');
  }

  const body = req.valid?.body as ChangePasswordInput;
  await authService.changePassword(req.user.id, body.currentPassword, body.newPassword);

  res.status(200).json({
    message: 'Password changed successfully',
    data: null,
  });
};
