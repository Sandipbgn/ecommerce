import type { Request, RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import prisma, { Prisma } from '../lib/prisma';
import { audit } from '../lib/audit';
import { HttpError } from '../lib/http-error';
import { pageMeta, parsePagination } from '../lib/pagination';
import { resolveUniqueSlug, slugify } from '../lib/slug';
import { removeUpload } from '../middleware/upload';
import type {
  CreateProductInput,
  CreateVariantInput,
  ProductListQuery,
  ReorderImagesInput,
  UpdateProductInput,
  UpdateVariantInput,
} from '../schemas/product.schema';
import { categoryAndDescendantIds } from './category.controller';

export interface ProductListOptions {
  includeInactive: boolean;
  searchSku: boolean;
}

const PRODUCT_INCLUDE = {
  category: { select: { id: true, name: true, slug: true } },
  images: { orderBy: { position: 'asc' as const } },
  variants: {
    where: { isActive: true },
    orderBy: { name: 'asc' as const },
  },
};

function buildUploadedImageUrl(req: Request, filename: string): string {
  const host = req.get('host');
  if (host) {
    return `${req.protocol}://${host}/storage/uploads/${filename}`;
  }
  return `/storage/uploads/${filename}`;
}

function getUploadedFiles(req: Request): Express.Multer.File[] {
  return Array.isArray(req.files) ? req.files : [];
}

async function isActiveAdminRequest(req: Request): Promise<boolean> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return false;
  const token = header.slice(7).trim();
  if (!token) return false;

  try {
    const decoded = jwt.verify(token, env.JWT_SECRET);
    if (typeof decoded !== 'object' || decoded === null || typeof decoded.id !== 'string') {
      return false;
    }
    const user = await prisma.user.findUnique({
      where: { id: decoded.id },
      select: { role: true, isActive: true },
    });
    return Boolean(user && user.isActive && user.role === 'admin');
  } catch {
    return false;
  }
}

async function findMatchingProductSlugs(base: string): Promise<string[]> {
  const rows = await prisma.product.findMany({
    where: {
      OR: [{ slug: base }, { slug: { startsWith: `${base}-` } }],
    },
    select: { slug: true },
  });
  return rows.map((r) => r.slug);
}

async function resolveProductSlug(
  name: string,
  requestedSlug?: string,
  excludeId?: string,
): Promise<string> {
  if (requestedSlug !== undefined) {
    const normalized = slugify(requestedSlug);
    if (!normalized) {
      throw new HttpError(400, 'Invalid product slug');
    }
    const existing = await prisma.product.findFirst({
      where: {
        slug: normalized,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true },
    });
    if (existing) {
      throw new HttpError(409, 'Product slug already exists');
    }
    return normalized;
  }

  return resolveUniqueSlug(name, 'product', findMatchingProductSlugs);
}

/**
 * Temporary local helper to record initial StockMovement rows inside the active transaction.
 * Replaced by services/inventory.ts once Task B7 lands.
 */
async function recordInitialStock(
  tx: Prisma.TransactionClient,
  params: {
    productId: string;
    variantId?: string | null;
    stock: number;
    actorId?: string;
    note: string;
  },
): Promise<void> {
  if (params.stock <= 0) return;
  await tx.stockMovement.create({
    data: {
      productId: params.productId,
      variantId: params.variantId ?? null,
      delta: params.stock,
      reason: 'initial',
      actorId: params.actorId ?? null,
      note: params.note,
    },
  });
}

function handleCatalogPrismaError(err: unknown, conflictMessage: string): never {
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
    throw new HttpError(409, conflictMessage);
  }
  throw err;
}

/**
 * Shared product search, filtering, sorting, and pagination query used by both
 * public GET /api/products and admin GET /api/admin/products.
 */
export async function queryProductsList(
  query: ProductListQuery & { isActive?: boolean },
  options: ProductListOptions,
) {
  const { page, limit, skip, take } = parsePagination(query);

  const where: Prisma.ProductWhereInput = {};
  const andConditions: Prisma.ProductWhereInput[] = [];

  if (!options.includeInactive) {
    where.isActive = true;
    where.category = { isActive: true };
  } else if (query.isActive !== undefined) {
    where.isActive = query.isActive;
  }

  if (query.category) {
    const matchedCategory = await prisma.category.findFirst({
      where: {
        ...(!options.includeInactive ? { isActive: true } : {}),
        OR: [
          { slug: query.category },
          { id: query.category },
          { name: { equals: query.category, mode: 'insensitive' } },
        ],
      },
      select: { id: true },
    });

    if (!matchedCategory) {
      return {
        data: [],
        meta: pageMeta(0, page, limit),
      };
    }

    const categoryIds = await categoryAndDescendantIds(matchedCategory.id);
    where.categoryId = { in: categoryIds };
  }

  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    where.price = {
      ...(query.minPrice !== undefined ? { gte: new Prisma.Decimal(query.minPrice) } : {}),
      ...(query.maxPrice !== undefined ? { lte: new Prisma.Decimal(query.maxPrice) } : {}),
    };
  }

  if (query.search) {
    // ponytail: ILIKE, add pg_trgm/tsvector index past ~50k products
    const searchOr: Prisma.ProductWhereInput[] = [
      { name: { contains: query.search, mode: 'insensitive' } },
      { description: { contains: query.search, mode: 'insensitive' } },
    ];
    if (options.searchSku) {
      searchOr.push({ sku: { contains: query.search, mode: 'insensitive' } });
    }
    andConditions.push({ OR: searchOr });
  }

  if (query.inStock === true) {
    andConditions.push({
      OR: [
        { variants: { some: { isActive: true, stock: { gt: 0 } } } },
        {
          AND: [{ variants: { none: { isActive: true } } }, { stock: { gt: 0 } }],
        },
      ],
    });
  }

  if (andConditions.length > 0) {
    where.AND = andConditions;
  }

  const orderBy: Prisma.ProductOrderByWithRelationInput[] = [
    { [query.sortBy]: query.order } as Prisma.ProductOrderByWithRelationInput,
    { id: 'asc' },
  ];

  const [total, rows] = await Promise.all([
    prisma.product.count({ where }),
    prisma.product.findMany({
      where,
      skip,
      take,
      orderBy,
      include: {
        category: { select: { id: true, name: true, slug: true } },
        images: { orderBy: { position: 'asc' } },
        variants: {
          where: { isActive: true },
          select: { id: true },
        },
      },
    }),
  ]);

  const data = rows.map(({ variants, ...product }) => ({
    ...product,
    hasVariants: variants.length > 0,
  }));

  return {
    data,
    meta: pageMeta(total, page, limit),
  };
}

export const getProducts: RequestHandler = async (req, res) => {
  const query = req.valid!.query as ProductListQuery;
  const result = await queryProductsList(query, {
    includeInactive: false,
    searchSku: false,
  });

  res.status(200).json({
    message: 'Products fetched successfully',
    data: result.data,
    meta: result.meta,
  });
};

export const getProductById: RequestHandler = async (req, res) => {
  const { idOrSlug } = req.valid!.params as { idOrSlug: string };
  const isAdmin = await isActiveAdminRequest(req);

  const product = await prisma.product.findFirst({
    where: {
      OR: [{ id: idOrSlug }, { slug: idOrSlug }],
    },
    include: {
      category: { select: { id: true, name: true, slug: true, isActive: true } },
      images: { orderBy: { position: 'asc' } },
      variants: {
        where: { isActive: true },
        orderBy: { name: 'asc' },
      },
    },
  });

  if (!product) {
    throw new HttpError(404, 'Product not found');
  }

  if (!isAdmin && (!product.isActive || !product.category.isActive)) {
    throw new HttpError(404, 'Product not found');
  }

  const { category, ...rest } = product;
  res.status(200).json({
    message: 'Product fetched successfully',
    data: {
      ...rest,
      category: { id: category.id, name: category.name, slug: category.slug },
      hasVariants: product.variants.length > 0,
    },
  });
};

export const createProduct: RequestHandler = async (req, res) => {
  const body = req.valid!.body as CreateProductInput;
  const files = getUploadedFiles(req);

  const category = await prisma.category.findUnique({
    where: { id: body.categoryId },
    select: { id: true },
  });
  if (!category) {
    throw new HttpError(404, 'Category not found');
  }

  if (body.sku) {
    const dupSku = await prisma.product.findUnique({
      where: { sku: body.sku },
      select: { id: true },
    });
    if (dupSku) {
      throw new HttpError(409, 'Product SKU already exists');
    }
  }

  const resolvedSlug = await resolveProductSlug(body.name, body.slug);
  const imageUrls = files.map((file) => buildUploadedImageUrl(req, file.filename));

  try {
    const created = await prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          name: body.name,
          slug: resolvedSlug,
          description: body.description,
          price: new Prisma.Decimal(body.price),
          compareAtPrice:
            body.compareAtPrice !== undefined && body.compareAtPrice !== null
              ? new Prisma.Decimal(body.compareAtPrice)
              : null,
          sku: body.sku ?? null,
          stock: body.stock,
          categoryId: body.categoryId,
          imageUrl: imageUrls[0] ?? null,
          isActive: body.isActive,
          ...(imageUrls.length > 0
            ? {
                images: {
                  create: imageUrls.map((url, index) => ({ url, position: index })),
                },
              }
            : {}),
        },
        include: PRODUCT_INCLUDE,
      });

      await recordInitialStock(tx, {
        productId: product.id,
        stock: product.stock,
        actorId: req.user?.id,
        note: 'Initial product stock',
      });

      await audit(
        req,
        'create',
        'product',
        product.id,
        {
          name: product.name,
          slug: product.slug,
          price: product.price.toNumber(),
          stock: product.stock,
          categoryId: product.categoryId,
          imageCount: imageUrls.length,
        },
        tx,
      );

      return product;
    });

    res.status(201).json({
      message: 'Product created successfully',
      data: {
        ...created,
        hasVariants: created.variants.length > 0,
      },
    });
  } catch (err) {
    handleCatalogPrismaError(err, 'Product with this SKU or slug already exists');
  }
};

export const updateProduct: RequestHandler = async (req, res) => {
  const { id } = req.valid!.params as { id: string };
  const body = req.valid!.body as UpdateProductInput;
  const files = getUploadedFiles(req);

  const existing = await prisma.product.findUnique({
    where: { id },
    include: {
      images: { orderBy: { position: 'asc' } },
    },
  });
  if (!existing) {
    throw new HttpError(404, 'Product not found');
  }

  if (body.categoryId !== undefined) {
    const category = await prisma.category.findUnique({
      where: { id: body.categoryId },
      select: { id: true },
    });
    if (!category) {
      throw new HttpError(404, 'Category not found');
    }
  }

  if (body.sku !== undefined && body.sku !== null) {
    const dupSku = await prisma.product.findFirst({
      where: { sku: body.sku, id: { not: id } },
      select: { id: true },
    });
    if (dupSku) {
      throw new HttpError(409, 'Product SKU already exists');
    }
  }

  let resolvedSlug: string | undefined;
  if (body.slug !== undefined) {
    resolvedSlug = await resolveProductSlug(body.name ?? existing.name, body.slug, id);
  }

  const appendedUrls = files.map((file) => buildUploadedImageUrl(req, file.filename));
  const startPosition =
    existing.images.length > 0 ? existing.images[existing.images.length - 1].position + 1 : 0;
  const nextCoverUrl =
    existing.images.length === 0 && !existing.imageUrl && appendedUrls.length > 0
      ? appendedUrls[0]
      : undefined;

  try {
    const updated = await prisma.$transaction(async (tx) => {
      if (appendedUrls.length > 0) {
        await tx.productImage.createMany({
          data: appendedUrls.map((url, index) => ({
            productId: id,
            url,
            position: startPosition + index,
          })),
        });
      }

      const product = await tx.product.update({
        where: { id },
        data: {
          name: body.name,
          slug: resolvedSlug,
          description: body.description,
          price: body.price !== undefined ? new Prisma.Decimal(body.price) : undefined,
          compareAtPrice:
            body.compareAtPrice === undefined
              ? undefined
              : body.compareAtPrice === null
                ? null
                : new Prisma.Decimal(body.compareAtPrice),
          sku: body.sku,
          categoryId: body.categoryId,
          isActive: body.isActive,
          imageUrl: nextCoverUrl,
        },
        include: PRODUCT_INCLUDE,
      });

      await audit(
        req,
        'update',
        'product',
        product.id,
        {
          name: product.name,
          slug: product.slug,
          price: product.price.toNumber(),
          categoryId: product.categoryId,
          isActive: product.isActive,
          addedImageCount: appendedUrls.length,
        },
        tx,
      );

      return product;
    });

    res.status(200).json({
      message: 'Product updated successfully',
      data: {
        ...updated,
        hasVariants: updated.variants.length > 0,
      },
    });
  } catch (err) {
    handleCatalogPrismaError(err, 'Product with this SKU or slug already exists');
  }
};

export const deleteProduct: RequestHandler = async (req, res) => {
  const { id } = req.valid!.params as { id: string };

  const existing = await prisma.product.findUnique({ where: { id } });
  if (!existing) {
    throw new HttpError(404, 'Product not found');
  }

  await prisma.$transaction(async (tx) => {
    await tx.product.update({
      where: { id },
      data: { isActive: false },
    });

    await audit(
      req,
      'delete',
      'product',
      id,
      { name: existing.name, slug: existing.slug, softDelete: true },
      tx,
    );
  });

  res.status(200).json({
    message: 'Product deleted successfully',
    data: null,
  });
};

export const addProductImages: RequestHandler = async (req, res) => {
  const { id } = req.valid!.params as { id: string };
  const files = getUploadedFiles(req);

  if (files.length === 0) {
    throw new HttpError(400, 'At least one image file is required');
  }

  const product = await prisma.product.findUnique({
    where: { id },
    include: { images: { orderBy: { position: 'asc' } } },
  });
  if (!product) {
    throw new HttpError(404, 'Product not found');
  }

  const startPosition =
    product.images.length > 0 ? product.images[product.images.length - 1].position + 1 : 0;
  const imageUrls = files.map((file) => buildUploadedImageUrl(req, file.filename));

  const createdImages = await prisma.$transaction(async (tx) => {
    const inserted = await Promise.all(
      imageUrls.map((url, index) =>
        tx.productImage.create({
          data: {
            productId: id,
            url,
            position: startPosition + index,
          },
        }),
      ),
    );

    if (product.images.length === 0) {
      await tx.product.update({
        where: { id },
        data: { imageUrl: inserted[0].url },
      });
    }

    await audit(
      req,
      'add_images',
      'product',
      id,
      {
        addedCount: inserted.length,
        imageIds: inserted.map((img) => img.id),
      },
      tx,
    );

    return inserted;
  });

  res.status(201).json({
    message: 'Product images uploaded successfully',
    data: createdImages,
  });
};

export const deleteProductImage: RequestHandler = async (req, res) => {
  const { id, imageId } = req.valid!.params as { id: string; imageId: string };

  const image = await prisma.productImage.findFirst({
    where: { id: imageId, productId: id },
  });
  if (!image) {
    throw new HttpError(404, 'Product image not found');
  }

  await prisma.$transaction(async (tx) => {
    await tx.productImage.delete({ where: { id: imageId } });

    const remaining = await tx.productImage.findMany({
      where: { productId: id },
      orderBy: { position: 'asc' },
    });

    await Promise.all(
      remaining.map((img, index) =>
        img.position === index
          ? Promise.resolve()
          : tx.productImage.update({
              where: { id: img.id },
              data: { position: index },
            }),
      ),
    );

    await tx.product.update({
      where: { id },
      data: { imageUrl: remaining[0]?.url ?? null },
    });

    await audit(req, 'delete_image', 'product', id, { imageId, url: image.url }, tx);
  });

  // Delete the physical file only after the DB transaction commits
  await removeUpload(image.url);

  res.status(200).json({
    message: 'Product image deleted successfully',
    data: null,
  });
};

export const reorderProductImages: RequestHandler = async (req, res) => {
  const { id } = req.valid!.params as { id: string };
  const { imageIds } = req.valid!.body as ReorderImagesInput;

  const product = await prisma.product.findUnique({
    where: { id },
    include: { images: { orderBy: { position: 'asc' } } },
  });
  if (!product) {
    throw new HttpError(404, 'Product not found');
  }

  const existingById = new Map(product.images.map((img) => [img.id, img]));
  const uniqueRequested = new Set(imageIds);

  const isPermutation =
    imageIds.length === product.images.length &&
    uniqueRequested.size === imageIds.length &&
    imageIds.every((imgId) => existingById.has(imgId));

  if (!isPermutation) {
    throw new HttpError(400, 'imageIds must be an exact permutation of the product image IDs');
  }

  const reordered = await prisma.$transaction(async (tx) => {
    await Promise.all(
      imageIds.map((imgId, position) =>
        tx.productImage.update({
          where: { id: imgId },
          data: { position },
        }),
      ),
    );

    const coverUrl = imageIds.length > 0 ? (existingById.get(imageIds[0])?.url ?? null) : null;
    await tx.product.update({
      where: { id },
      data: { imageUrl: coverUrl },
    });

    const updatedImages = await tx.productImage.findMany({
      where: { productId: id },
      orderBy: { position: 'asc' },
    });

    await audit(req, 'reorder_images', 'product', id, { imageIds }, tx);

    return updatedImages;
  });

  res.status(200).json({
    message: 'Product images reordered successfully',
    data: reordered,
  });
};

export const createProductVariant: RequestHandler = async (req, res) => {
  const { id } = req.valid!.params as { id: string };
  const body = req.valid!.body as CreateVariantInput;

  const product = await prisma.product.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!product) {
    throw new HttpError(404, 'Product not found');
  }

  if (body.sku) {
    const dupSku = await prisma.productVariant.findUnique({
      where: { sku: body.sku },
      select: { id: true },
    });
    if (dupSku) {
      throw new HttpError(409, 'Variant SKU already exists');
    }
  }

  try {
    const variant = await prisma.$transaction(async (tx) => {
      const created = await tx.productVariant.create({
        data: {
          productId: id,
          name: body.name,
          sku: body.sku ?? null,
          price:
            body.price !== undefined && body.price !== null
              ? new Prisma.Decimal(body.price)
              : null,
          stock: body.stock,
          attributes: body.attributes as Prisma.InputJsonValue,
          isActive: body.isActive,
        },
      });

      await recordInitialStock(tx, {
        productId: id,
        variantId: created.id,
        stock: created.stock,
        actorId: req.user?.id,
        note: 'Initial variant stock',
      });

      await audit(
        req,
        'create_variant',
        'product_variant',
        created.id,
        {
          productId: id,
          name: created.name,
          sku: created.sku,
          stock: created.stock,
        },
        tx,
      );

      return created;
    });

    res.status(201).json({
      message: 'Product variant created successfully',
      data: variant,
    });
  } catch (err) {
    handleCatalogPrismaError(err, 'Variant SKU already exists');
  }
};

export const updateProductVariant: RequestHandler = async (req, res) => {
  const { id, variantId } = req.valid!.params as { id: string; variantId: string };
  const body = req.valid!.body as UpdateVariantInput;

  const existing = await prisma.productVariant.findFirst({
    where: { id: variantId, productId: id },
  });
  if (!existing) {
    throw new HttpError(404, 'Product variant not found');
  }

  if (body.sku !== undefined && body.sku !== null) {
    const dupSku = await prisma.productVariant.findFirst({
      where: { sku: body.sku, id: { not: variantId } },
      select: { id: true },
    });
    if (dupSku) {
      throw new HttpError(409, 'Variant SKU already exists');
    }
  }

  try {
    const updated = await prisma.$transaction(async (tx) => {
      const variant = await tx.productVariant.update({
        where: { id: variantId },
        data: {
          name: body.name,
          sku: body.sku,
          price:
            body.price === undefined
              ? undefined
              : body.price === null
                ? null
                : new Prisma.Decimal(body.price),
          attributes: body.attributes as Prisma.InputJsonValue | undefined,
          isActive: body.isActive,
        },
      });

      await audit(
        req,
        'update_variant',
        'product_variant',
        variant.id,
        {
          productId: id,
          name: variant.name,
          sku: variant.sku,
          isActive: variant.isActive,
        },
        tx,
      );

      return variant;
    });

    res.status(200).json({
      message: 'Product variant updated successfully',
      data: updated,
    });
  } catch (err) {
    handleCatalogPrismaError(err, 'Variant SKU already exists');
  }
};

export const deleteProductVariant: RequestHandler = async (req, res) => {
  const { id, variantId } = req.valid!.params as { id: string; variantId: string };

  const existing = await prisma.productVariant.findFirst({
    where: { id: variantId, productId: id },
  });
  if (!existing) {
    throw new HttpError(404, 'Product variant not found');
  }

  await prisma.$transaction(async (tx) => {
    await tx.productVariant.update({
      where: { id: variantId },
      data: { isActive: false },
    });

    await audit(
      req,
      'delete_variant',
      'product_variant',
      variantId,
      { productId: id, name: existing.name, softDelete: true },
      tx,
    );
  });

  res.status(200).json({
    message: 'Product variant deleted successfully',
    data: null,
  });
};
