import type { RequestHandler } from 'express';
import prisma from '../lib/prisma';

export interface CategorySummaryRow {
  id: string;
  name: string;
  slug: string;
  parentId: string | null;
  imageUrl: string | null;
  isActive: boolean;
  createdAt: Date;
  _count: {
    products: number;
  };
}

/**
 * Formats a Prisma category record with `_count.products` into a flat API category object.
 */
export function formatCategoryItem(category: CategorySummaryRow) {
  return {
    id: category.id,
    name: category.name,
    slug: category.slug,
    parentId: category.parentId,
    imageUrl: category.imageUrl,
    isActive: category.isActive,
    createdAt: category.createdAt,
    productCount: category._count.products,
  };
}

/**
 * Returns the given category ID along with all recursive descendant category IDs.
 * Returns an empty array if the category ID does not exist.
 */
export async function categoryAndDescendantIds(id: string): Promise<string[]> {
  const categories = await prisma.category.findMany({
    select: { id: true, parentId: true },
  });

  const childrenByParent = new Map<string, string[]>();
  let exists = false;

  for (const cat of categories) {
    if (cat.id === id) {
      exists = true;
    }
    if (cat.parentId) {
      const list = childrenByParent.get(cat.parentId);
      if (list) {
        list.push(cat.id);
      } else {
        childrenByParent.set(cat.parentId, [cat.id]);
      }
    }
  }

  if (!exists) {
    return [];
  }

  const visited = new Set<string>();
  const queue: string[] = [id];

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (visited.has(current)) continue;
    visited.add(current);

    const children = childrenByParent.get(current);
    if (children) {
      for (const childId of children) {
        if (!visited.has(childId)) {
          queue.push(childId);
        }
      }
    }
  }

  return Array.from(visited);
}

export const getCategories: RequestHandler = async (_req, res) => {
  const categories = await prisma.category.findMany({
    where: { isActive: true },
    orderBy: { name: 'asc' },
    include: {
      _count: {
        select: {
          products: { where: { isActive: true } },
        },
      },
    },
  });

  res.status(200).json({
    message: 'Categories fetched successfully',
    data: categories.map(formatCategoryItem),
  });
};
