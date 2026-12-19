export type ReviewStatus = "visible" | "hidden";

export interface Review {
  id: string;
  productId: string;
  userId: string;
  rating: number;
  title: string | null;
  body: string | null;
  status: ReviewStatus;
  createdAt: string;
  updatedAt: string;
  user?: {
    id?: string;
    name: string;
  };
  product?: {
    id: string;
    name: string;
    slug?: string;
  };
}
