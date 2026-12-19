import { z } from 'zod';

/**
 * Public category endpoints currently require no request-body or query parameters.
 */
export const emptyCategoryQuerySchema = z.object({}).passthrough();
