import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { Category } from '@prisma/client';
import { prisma, Prisma, resetDb, createUser, createProduct } from './helpers';

export { prisma, Prisma, resetDb, createUser, createProduct };

export const uploadsDir = path.resolve(__dirname, '../storage/uploads');

export const SEED_UPLOAD_FILES = new Set([
  'backpack.jpeg',
  'bluetooth-speaker.jpeg',
  'chair.jpeg',
  'coffee-maker.jpeg',
  'desk-lamp.jpeg',
  'earbuds.jpeg',
  'smart-watch.jpeg',
  'wallet.jpeg',
  'water-bottle.jpeg',
  'yoga-mat.jpeg',
]);

/**
 * Minimal valid 1x1 PNG buffer for multipart upload tests.
 */
export const TINY_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

export function uploadFilePathFromUrl(url: string): string {
  const marker = '/storage/uploads/';
  const idx = url.indexOf(marker);
  if (idx === -1) {
    throw new Error(`Unexpected upload URL format: ${url}`);
  }
  const filename = url.slice(idx + marker.length).split(/[?#]/)[0];
  return path.join(uploadsDir, filename);
}

export async function cleanupNonSeedUploads(): Promise<void> {
  if (!fs.existsSync(uploadsDir)) return;
  const entries = await fs.promises.readdir(uploadsDir);
  await Promise.all(
    entries
      .filter((name) => !SEED_UPLOAD_FILES.has(name))
      .map((name) => fs.promises.unlink(path.join(uploadsDir, name)).catch(() => undefined)),
  );
}

export async function createCategory(
  overrides: {
    name?: string;
    slug?: string;
    parentId?: string | null;
    imageUrl?: string | null;
    isActive?: boolean;
  } = {},
): Promise<Category> {
  const suffix = crypto.randomUUID().slice(0, 8);
  const name = overrides.name ?? `Category ${suffix}`;
  const slugBase = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const slug = overrides.slug ?? `${slugBase || 'category'}-${suffix}`;

  return prisma.category.create({
    data: {
      name,
      slug,
      parentId: overrides.parentId ?? null,
      imageUrl: overrides.imageUrl ?? null,
      isActive: overrides.isActive ?? true,
    },
  });
}
