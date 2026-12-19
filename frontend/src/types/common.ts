export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  pages: number;
}

export interface ApiSuccess<T> {
  message: string;
  data: T;
  meta?: PaginationMeta;
}

export interface PaginatedData<T> {
  data: T[];
  meta: PaginationMeta;
}
