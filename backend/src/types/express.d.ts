export interface ValidatedRequestData {
  body?: unknown;
  query?: unknown;
  params?: unknown;
}

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        name: string;
        email: string;
        role: 'user' | 'admin';
        createdAt?: Date;
      };
      valid?: ValidatedRequestData;
    }
  }
}

export {};
