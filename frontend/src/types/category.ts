export interface Category {
  id: string;
  name: string;
  slug: string;
  parentId: string | null;
  imageUrl: string | null;
  isActive: boolean;
  createdAt?: string;
  productCount?: number;
}

export interface CreateCategoryInput {
  name: string;
  slug?: string;
  parentId?: string | null;
  imageUrl?: string | null;
  isActive?: boolean;
}

export type UpdateCategoryInput = Partial<CreateCategoryInput>;
