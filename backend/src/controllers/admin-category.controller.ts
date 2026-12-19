import type { RequestHandler } from 'express';
import prisma, { Prisma } from '../lib/prisma';
import { audit } from '../lib/audit';
import { HttpError } from '../lib/http-error';
import { resolveUniqueSlug, slugify } from '../lib/slug';
import type { CreateCategoryInput, UpdateCategoryInput } from '../schemas/admin-category.schema';
import { categoryAndDescendantIds, formatCategoryItem } from './category.controller';

async function findMatchingCategorySlugs(base: string): Promise<string[]> {
  const rows = await prisma.category.findMany({
    where: {
      OR: [{ slug: base }, { slug: { startsWith: `${base}-` } }],
    },
    select: { slug: true },
  });
  return rows.map((r) => r.slug);
}

async function resolveCategorySlug(
  name: string,
  requestedSlug?: string,
  excludeId?: string,
): Promise<string> {
  if (requestedSlug !== undefined) {
    const normalized = slugify(requestedSlug);
    if (!normalized) {
      throw new HttpError(400, 'Invalid category slug');
    }
    const existing = await prisma.category.findFirst({
      where: {
        slug: normalized,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true },
    });
    if (existing) {
      throw new HttpError(409, 'Category slug already exists');
    }
    return normalized;
  }

  return resolveUniqueSlug(name, 'category', findMatchingCategorySlugs);
}

function handleCategoryPrismaError(err: unknown): never {
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      throw new HttpError(409, 'Category with this name or slug already exists');
    }
    if (err.code === 'P2003') {
      throw new HttpError(409, 'Cannot delete category with existing products or subcategories');
    }
  }
  throw err;
}

export const getAdminCategories: RequestHandler = async (_req, res) => {
  const categories = await prisma.category.findMany({
    orderBy: { name: 'asc' },
    include: {
      _count: {
        select: {
          products: true,
        },
      },
    },
  });

  res.status(200).json({
    message: 'Admin categories fetched successfully',
    data: categories.map(formatCategoryItem),
  });
};

export const createAdminCategory: RequestHandler = async (req, res) => {
  const { name, slug, parentId, imageUrl, isActive } = req.valid!.body as CreateCategoryInput;

  const existingByName = await prisma.category.findUnique({
    where: { name },
    select: { id: true },
  });
  if (existingByName) {
    throw new HttpError(409, 'Category name already exists');
  }

  if (parentId) {
    const parent = await prisma.category.findUnique({
      where: { id: parentId },
      select: { id: true },
    });
    if (!parent) {
      throw new HttpError(404, 'Parent category not found');
    }
  }

  const resolvedSlug = await resolveCategorySlug(name, slug);

  try {
    const created = await prisma.$transaction(async (tx) => {
      const category = await tx.category.create({
        data: {
          name,
          slug: resolvedSlug,
          parentId: parentId ?? null,
          imageUrl: imageUrl ?? null,
          isActive,
        },
      });

      await audit(
        req,
        'create',
        'category',
        category.id,
        {
          name: category.name,
          slug: category.slug,
          parentId: category.parentId,
          isActive: category.isActive,
        },
        tx,
      );

      return category;
    });

    res.status(201).json({
      message: 'Category created successfully',
      data: created,
    });
  } catch (err) {
    handleCategoryPrismaError(err);
  }
};

export const updateAdminCategory: RequestHandler = async (req, res) => {
  const { id } = req.valid!.params as { id: string };
  const body = req.valid!.body as UpdateCategoryInput;

  const existing = await prisma.category.findUnique({ where: { id } });
  if (!existing) {
    throw new HttpError(404, 'Category not found');
  }

  if (body.name !== undefined && body.name !== existing.name) {
    const dupName = await prisma.category.findFirst({
      where: { name: body.name, id: { not: id } },
      select: { id: true },
    });
    if (dupName) {
      throw new HttpError(409, 'Category name already exists');
    }
  }

  let resolvedSlug: string | undefined;
  if (body.slug !== undefined) {
    resolvedSlug = await resolveCategorySlug(body.name ?? existing.name, body.slug, id);
  }

  if (body.parentId !== undefined && body.parentId !== null) {
    if (body.parentId === id) {
      throw new HttpError(400, 'Category cannot be its own parent');
    }
    const parent = await prisma.category.findUnique({
      where: { id: body.parentId },
      select: { id: true },
    });
    if (!parent) {
      throw new HttpError(404, 'Parent category not found');
    }
    const descendants = await categoryAndDescendantIds(id);
    if (descendants.includes(body.parentId)) {
      throw new HttpError(400, 'Category cannot have a descendant as its parent');
    }
  }

  try {
    const updated = await prisma.$transaction(async (tx) => {
      const category = await tx.category.update({
        where: { id },
        data: {
          name: body.name,
          slug: resolvedSlug,
          parentId: body.parentId,
          imageUrl: body.imageUrl,
          isActive: body.isActive,
        },
      });

      await audit(
        req,
        'update',
        'category',
        category.id,
        {
          name: category.name,
          slug: category.slug,
          parentId: category.parentId,
          isActive: category.isActive,
        },
        tx,
      );

      return category;
    });

    res.status(200).json({
      message: 'Category updated successfully',
      data: updated,
    });
  } catch (err) {
    handleCategoryPrismaError(err);
  }
};

export const deleteAdminCategory: RequestHandler = async (req, res) => {
  const { id } = req.valid!.params as { id: string };

  const existing = await prisma.category.findUnique({ where: { id } });
  if (!existing) {
    throw new HttpError(404, 'Category not found');
  }

  try {
    await prisma.$transaction(async (tx) => {
      const [productCount, childCount] = await Promise.all([
        tx.product.count({ where: { categoryId: id } }),
        tx.category.count({ where: { parentId: id } }),
      ]);

      if (productCount > 0 || childCount > 0) {
        throw new HttpError(
          409,
          'Cannot delete category with existing products or subcategories',
        );
      }

      await tx.category.delete({ where: { id } });

      await audit(
        req,
        'delete',
        'category',
        id,
        { name: existing.name, slug: existing.slug },
        tx,
      );
    });

    res.status(200).json({
      message: 'Category deleted successfully',
      data: null,
    });
  } catch (err) {
    handleCategoryPrismaError(err);
  }
};
