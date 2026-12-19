import { Router } from 'express';
import {
  getAddresses,
  getAddressById,
  createAddress,
  updateAddress,
  setDefaultAddress,
  deleteAddress,
} from '../controllers/address.controller';
import { auth } from '../middleware/auth';
import { validate } from '../middleware/validate';
import {
  addressIdParamSchema,
  createAddressBodySchema,
  updateAddressBodySchema,
} from '../schemas/address.schema';

const router = Router();

/**
 * @route GET /api/addresses
 * @desc List current user's saved addresses
 * @access Private
 * @tag Addresses
 */
router.get('/', auth, getAddresses);

/**
 * @route GET /api/addresses/:id
 * @desc Get a single saved address owned by the current user
 * @access Private
 * @tag Addresses
 */
router.get('/:id', auth, validate({ params: addressIdParamSchema }), getAddressById);

/**
 * @route POST /api/addresses
 * @desc Create a new saved address (first address becomes default)
 * @access Private
 * @tag Addresses
 * @body {fullName, phone, line1, line2, city, state, postalCode, country, isDefault}
 */
router.post('/', auth, validate({ body: createAddressBodySchema }), createAddress);

/**
 * @route PUT /api/addresses/:id/default
 * @desc Set an address as the current user's default address
 * @access Private
 * @tag Addresses
 */
router.put('/:id/default', auth, validate({ params: addressIdParamSchema }), setDefaultAddress);

/**
 * @route PUT /api/addresses/:id
 * @desc Update an existing saved address
 * @access Private
 * @tag Addresses
 * @body {fullName, phone, line1, line2, city, state, postalCode, country, isDefault}
 */
router.put(
  '/:id',
  auth,
  validate({ params: addressIdParamSchema, body: updateAddressBodySchema }),
  updateAddress,
);

/**
 * @route DELETE /api/addresses/:id
 * @desc Delete a saved address (promotes newest remaining if default)
 * @access Private
 * @tag Addresses
 */
router.delete('/:id', auth, validate({ params: addressIdParamSchema }), deleteAddress);

export default router;
