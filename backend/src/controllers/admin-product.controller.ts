import type { RequestHandler } from 'express';
import type { AdminProductListQuery } from '../schemas/admin-product.schema';
import { queryProductsList } from './product.controller';

export const getAdminProducts: RequestHandler = async (req, res) => {
  const query = req.valid!.query as AdminProductListQuery;
  const result = await queryProductsList(query, {
    includeInactive: true,
    searchSku: true,
  });

  res.status(200).json({
    message: 'Admin products fetched successfully',
    data: result.data,
    meta: result.meta,
  });
};
