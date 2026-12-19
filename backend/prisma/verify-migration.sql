-- Verification script for the *_industry_level Prisma migration
-- Runs read-only structural/data checks plus rolled-back constraint probes.
\set ON_ERROR_STOP on

BEGIN;

-- 1. Categories created and linked from legacy products
DO $$
DECLARE
  cat_count INT;
  unlinked_count INT;
BEGIN
  SELECT COUNT(*) INTO cat_count FROM "Category";
  IF cat_count = 0 THEN
    RAISE EXCEPTION 'FAIL: Expected at least one Category row after migration';
  END IF;

  SELECT COUNT(*) INTO unlinked_count
  FROM "Product" p
  LEFT JOIN "Category" c ON c."id" = p."categoryId"
  WHERE p."categoryId" IS NULL OR c."id" IS NULL;

  IF unlinked_count > 0 THEN
    RAISE EXCEPTION 'FAIL: Found % Product rows without a valid Category link', unlinked_count;
  END IF;

  RAISE NOTICE 'PASS: Categories created (%) and all products linked', cat_count;
END $$;

-- 2. Slugs unique and non-null on Category and Product
DO $$
DECLARE
  bad_cat_slugs INT;
  dup_cat_slugs INT;
  bad_prod_slugs INT;
  dup_prod_slugs INT;
BEGIN
  SELECT COUNT(*) INTO bad_cat_slugs FROM "Category" WHERE "slug" IS NULL OR btrim("slug") = '';
  IF bad_cat_slugs > 0 THEN
    RAISE EXCEPTION 'FAIL: Found % Category rows with null/empty slug', bad_cat_slugs;
  END IF;

  SELECT COUNT(*) - COUNT(DISTINCT "slug") INTO dup_cat_slugs FROM "Category";
  IF dup_cat_slugs > 0 THEN
    RAISE EXCEPTION 'FAIL: Found % duplicate Category slugs', dup_cat_slugs;
  END IF;

  SELECT COUNT(*) INTO bad_prod_slugs FROM "Product" WHERE "slug" IS NULL OR btrim("slug") = '';
  IF bad_prod_slugs > 0 THEN
    RAISE EXCEPTION 'FAIL: Found % Product rows with null/empty slug', bad_prod_slugs;
  END IF;

  SELECT COUNT(*) - COUNT(DISTINCT "slug") INTO dup_prod_slugs FROM "Product";
  IF dup_prod_slugs > 0 THEN
    RAISE EXCEPTION 'FAIL: Found % duplicate Product slugs', dup_prod_slugs;
  END IF;

  RAISE NOTICE 'PASS: Category and Product slugs are non-null and unique';
END $$;

-- 3. Prices and money columns are numeric(10,2) (and ratingAvg is numeric(3,2))
DO $$
DECLARE
  bad_cols TEXT;
BEGIN
  WITH expected(tbl, col, typ) AS (
    VALUES
      ('Product', 'price', 'numeric(10,2)'),
      ('Product', 'compareAtPrice', 'numeric(10,2)'),
      ('Product', 'ratingAvg', 'numeric(3,2)'),
      ('ProductVariant', 'price', 'numeric(10,2)'),
      ('Order', 'subtotal', 'numeric(10,2)'),
      ('Order', 'discountTotal', 'numeric(10,2)'),
      ('Order', 'totalPrice', 'numeric(10,2)'),
      ('OrderItem', 'unitPrice', 'numeric(10,2)'),
      ('OrderItem', 'lineTotal', 'numeric(10,2)'),
      ('Payment', 'amount', 'numeric(10,2)'),
      ('Coupon', 'value', 'numeric(10,2)'),
      ('Coupon', 'minSubtotal', 'numeric(10,2)'),
      ('Coupon', 'maxDiscount', 'numeric(10,2)'),
      ('CouponRedemption', 'amount', 'numeric(10,2)')
  ),
  actual AS (
    SELECT
      c.relname AS tbl,
      a.attname AS col,
      format_type(a.atttypid, a.atttypmod) AS actual_typ
    FROM pg_attribute a
    JOIN pg_class c ON c.oid = a.attrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = current_schema()
      AND a.attnum > 0
      AND NOT a.attisdropped
  )
  SELECT string_agg(e.tbl || '.' || e.col || ' (got ' || COALESCE(a.actual_typ, 'MISSING') || ', expected ' || e.typ || ')', '; ')
  INTO bad_cols
  FROM expected e
  LEFT JOIN actual a ON a.tbl = e.tbl AND a.col = e.col
  WHERE a.actual_typ IS DISTINCT FROM e.typ;

  IF bad_cols IS NOT NULL THEN
    RAISE EXCEPTION 'FAIL: Column type mismatch: %', bad_cols;
  END IF;

  RAISE NOTICE 'PASS: All price/money columns are numeric(10,2) and Product.ratingAvg is numeric(3,2)';
END $$;

-- 3b. Backfilled columns on User, Product, and Order are populated
DO $$
DECLARE
  bad_users INT;
  bad_products INT;
  bad_orders INT;
BEGIN
  SELECT COUNT(*) INTO bad_users FROM "User" WHERE "updatedAt" IS NULL;
  SELECT COUNT(*) INTO bad_products FROM "Product" WHERE "updatedAt" IS NULL;
  SELECT COUNT(*) INTO bad_orders
  FROM "Order"
  WHERE "updatedAt" IS NULL
     OR "orderNumber" IS NULL
     OR "shippingAddress" IS NULL
     OR "subtotal" IS DISTINCT FROM ("totalPrice" + "discountTotal");

  IF bad_users > 0 OR bad_products > 0 OR bad_orders > 0 THEN
    RAISE EXCEPTION 'FAIL: Backfill check failed (users=%, products=%, orders=%)', bad_users, bad_products, bad_orders;
  END IF;

  RAISE NOTICE 'PASS: User, Product, and Order backfilled columns are valid';
END $$;

-- 4. Duplicate CartItem (userId, productId, NULL variantId) and duplicate (userId, productId, variantId) rejected
DO $$
DECLARE
  v_user_id TEXT;
  v_prod_id TEXT;
  v_var_id TEXT;
BEGIN
  SELECT "id" INTO v_user_id FROM "User" LIMIT 1;
  SELECT "id" INTO v_prod_id FROM "Product" LIMIT 1;

  IF v_user_id IS NULL OR v_prod_id IS NULL THEN
    RAISE EXCEPTION 'FAIL: Need at least 1 User and 1 Product row to test CartItem constraints';
  END IF;

  -- Ensure one NULL-variant row exists for (v_user_id, v_prod_id)
  IF NOT EXISTS (
    SELECT 1 FROM "CartItem"
    WHERE "userId" = v_user_id AND "productId" = v_prod_id AND "variantId" IS NULL
  ) THEN
    INSERT INTO "CartItem" ("id", "userId", "productId", "variantId", "quantity")
    VALUES (gen_random_uuid()::text, v_user_id, v_prod_id, NULL, 1);
  END IF;

  -- Attempt duplicate NULL-variant insert -> must fail with unique_violation
  BEGIN
    INSERT INTO "CartItem" ("id", "userId", "productId", "variantId", "quantity")
    VALUES (gen_random_uuid()::text, v_user_id, v_prod_id, NULL, 1);
    RAISE EXCEPTION 'FAIL: Duplicate CartItem (user, product, NULL variant) was allowed';
  EXCEPTION WHEN unique_violation THEN
    RAISE NOTICE 'PASS: Duplicate CartItem (user, product, NULL variant) rejected';
  END;

  -- Create a variant and verify NULL-variant and non-NULL variant rows coexist, while duplicate variant row fails
  v_var_id := gen_random_uuid()::text;
  INSERT INTO "ProductVariant" ("id", "productId", "name", "stock")
  VALUES (v_var_id, v_prod_id, 'Test Variant', 5);

  INSERT INTO "CartItem" ("id", "userId", "productId", "variantId", "quantity")
  VALUES (gen_random_uuid()::text, v_user_id, v_prod_id, v_var_id, 1);

  BEGIN
    INSERT INTO "CartItem" ("id", "userId", "productId", "variantId", "quantity")
    VALUES (gen_random_uuid()::text, v_user_id, v_prod_id, v_var_id, 2);
    RAISE EXCEPTION 'FAIL: Duplicate CartItem (user, product, variantId) was allowed';
  EXCEPTION WHEN unique_violation THEN
    RAISE NOTICE 'PASS: Duplicate CartItem (user, product, non-NULL variant) rejected';
  END;
END $$;

-- 5. Review.rating CHECK constraint rejects rating 6 (and 0)
DO $$
DECLARE
  v_user_id TEXT;
  v_prod_id TEXT;
BEGIN
  SELECT "id" INTO v_user_id FROM "User" LIMIT 1;
  SELECT "id" INTO v_prod_id FROM "Product" LIMIT 1;

  BEGIN
    INSERT INTO "Review" ("id", "productId", "userId", "rating", "updatedAt")
    VALUES (gen_random_uuid()::text, v_prod_id, v_user_id, 6, CURRENT_TIMESTAMP);
    RAISE EXCEPTION 'FAIL: Review with rating 6 was allowed';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'PASS: Review with rating 6 rejected';
  END;

  BEGIN
    INSERT INTO "Review" ("id", "productId", "userId", "rating", "updatedAt")
    VALUES (gen_random_uuid()::text, v_prod_id, v_user_id, 0, CURRENT_TIMESTAMP);
    RAISE EXCEPTION 'FAIL: Review with rating 0 was allowed';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'PASS: Review with rating 0 rejected';
  END;
END $$;

-- 6. Negative stock CHECK constraint on Product and ProductVariant
DO $$
DECLARE
  v_prod_id TEXT;
  v_cat_id TEXT;
BEGIN
  SELECT "id", "categoryId" INTO v_prod_id, v_cat_id FROM "Product" LIMIT 1;

  BEGIN
    UPDATE "Product" SET "stock" = -1 WHERE "id" = v_prod_id;
    RAISE EXCEPTION 'FAIL: Negative stock on Product was allowed';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'PASS: Negative stock on Product rejected';
  END;

  BEGIN
    INSERT INTO "ProductVariant" ("id", "productId", "name", "stock")
    VALUES (gen_random_uuid()::text, v_prod_id, 'Bad Stock Variant', -1);
    RAISE EXCEPTION 'FAIL: Negative stock on ProductVariant was allowed';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'PASS: Negative stock on ProductVariant rejected';
  END;
END $$;

-- 7. Deleting a category that has products (or child categories) is rejected
DO $$
DECLARE
  v_cat_id TEXT;
  v_child_id TEXT;
BEGIN
  SELECT "categoryId" INTO v_cat_id FROM "Product" LIMIT 1;

  BEGIN
    DELETE FROM "Category" WHERE "id" = v_cat_id;
    RAISE EXCEPTION 'FAIL: Deleting a Category that has products was allowed';
  EXCEPTION WHEN foreign_key_violation OR restrict_violation THEN
    RAISE NOTICE 'PASS: Deleting a Category that has products rejected (SQLSTATE %)', SQLSTATE;
  END;

  v_child_id := gen_random_uuid()::text;
  INSERT INTO "Category" ("id", "name", "slug", "parentId")
  VALUES (v_child_id, 'Child Test Category ' || left(v_child_id, 6), 'child-test-' || left(v_child_id, 6), v_cat_id);

  BEGIN
    DELETE FROM "Category" WHERE "id" = v_cat_id;
    RAISE EXCEPTION 'FAIL: Deleting a Category that has child categories was allowed';
  EXCEPTION WHEN foreign_key_violation OR restrict_violation THEN
    RAISE NOTICE 'PASS: Deleting a Category that has child categories rejected (SQLSTATE %)', SQLSTATE;
  END;
END $$;

ROLLBACK;
