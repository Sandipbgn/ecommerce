import { execSync } from 'node:child_process';
import path from 'node:path';

const DEFAULT_TEST_DATABASE_URL =
  'postgresql://postgres:postgres@localhost:54321/ecommerce_test?schema=public';

export function getTestDatabaseUrl(): string {
  const url = process.env.TEST_DATABASE_URL || DEFAULT_TEST_DATABASE_URL;
  const parsed = new URL(url);
  const dbName = parsed.pathname.replace(/^\//, '');
  if (!dbName.startsWith('ecommerce_test')) {
    throw new Error(
      `Refusing to run tests against database "${dbName}"; database name must start with "ecommerce_test".`,
    );
  }
  return url;
}

export function applyTestEnv(): string {
  const testDbUrl = getTestDatabaseUrl();

  process.env.NODE_ENV = 'test';
  process.env.PORT = process.env.PORT || '3030';
  process.env.DATABASE_URL = testDbUrl;
  process.env.TEST_DATABASE_URL = testDbUrl;
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-at-least-32-chars-long';
  process.env.ACCESS_TOKEN_TTL = process.env.ACCESS_TOKEN_TTL || '15m';
  process.env.REFRESH_TOKEN_TTL_DAYS = process.env.REFRESH_TOKEN_TTL_DAYS || '30';
  process.env.FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:3000';
  process.env.PAYPAL_CLIENT_ID = process.env.PAYPAL_CLIENT_ID || 'test-paypal-client-id';
  process.env.PAYPAL_CLIENT_SECRET = process.env.PAYPAL_CLIENT_SECRET || 'test-paypal-client-secret';
  process.env.PAYPAL_WEBHOOK_ID = process.env.PAYPAL_WEBHOOK_ID || 'test-paypal-webhook-id';
  process.env.PENDING_ORDER_TTL_MINUTES = process.env.PENDING_ORDER_TTL_MINUTES || '1440';
  process.env.LOG_LEVEL = process.env.LOG_LEVEL || 'silent';

  return testDbUrl;
}

export async function setup(): Promise<void> {
  const testDbUrl = applyTestEnv();

  execSync('npx prisma migrate reset --force --skip-seed --skip-generate', {
    cwd: path.resolve(__dirname, '..'),
    stdio: 'inherit',
    env: {
      ...process.env,
      DATABASE_URL: testDbUrl,
    },
  });
}

export default setup;
