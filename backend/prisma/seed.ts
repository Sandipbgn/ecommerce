import fs from 'node:fs';
import path from 'node:path';
import {
  Prisma,
  PrismaClient,
  type OrderStatus,
  type PaymentStatus,
  type Product,
  type ProductVariant,
  type ReviewStatus,
  type User,
} from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

interface RawSeedVariant {
  name: string;
  sku: string;
  priceDelta: number;
  stock: number;
  attributes: Record<string, string>;
}

interface RawSeedProduct {
  name: string;
  description: string;
  price: number;
  compareAtPrice: number | null;
  stock: number;
  sourceCategory: string;
  brand: string;
  sku: string;
  rating: number;
  images: string[];
  variants: RawSeedVariant[];
}

interface CategoryTreeDef {
  name: string;
  slug: string;
  children: Array<{
    sourceCategory: string;
    name: string;
    slug: string;
  }>;
}

interface SeedUserSpec {
  name: string;
  email: string;
  role: 'admin' | 'user';
  phone: string;
  daysAgoCreated: number;
  address?: {
    line1: string;
    line2?: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
}

interface StockEntry {
  productId: string;
  variantId: string | null;
  originalStock: number;
  currentStock: number;
}

interface CatalogUnit {
  key: string;
  product: Product;
  variant: ProductVariant | null;
  sourceCategory: string;
  brand: string;
}

const CATEGORY_TREE: CategoryTreeDef[] = [
  {
    name: 'Electronics',
    slug: 'electronics',
    children: [
      { sourceCategory: 'smartphones', name: 'Smartphones', slug: 'smartphones' },
      { sourceCategory: 'laptops', name: 'Laptops', slug: 'laptops' },
      { sourceCategory: 'tablets', name: 'Tablets', slug: 'tablets' },
      { sourceCategory: 'mobile-accessories', name: 'Mobile Accessories', slug: 'mobile-accessories' },
    ],
  },
  {
    name: 'Fashion',
    slug: 'fashion',
    children: [
      { sourceCategory: 'mens-shoes', name: "Men's Shoes", slug: 'mens-shoes' },
      { sourceCategory: 'mens-watches', name: "Men's Watches", slug: 'mens-watches' },
      { sourceCategory: 'womens-watches', name: "Women's Watches", slug: 'womens-watches' },
      { sourceCategory: 'womens-bags', name: "Women's Bags", slug: 'womens-bags' },
      { sourceCategory: 'sunglasses', name: 'Sunglasses', slug: 'sunglasses' },
      { sourceCategory: 'womens-jewellery', name: "Women's Jewellery", slug: 'womens-jewellery' },
    ],
  },
  {
    name: 'Home & Living',
    slug: 'home-living',
    children: [
      { sourceCategory: 'furniture', name: 'Furniture', slug: 'furniture' },
      { sourceCategory: 'home-decoration', name: 'Home Decoration', slug: 'home-decoration' },
      { sourceCategory: 'kitchen-accessories', name: 'Kitchen Accessories', slug: 'kitchen-accessories' },
    ],
  },
  {
    name: 'Beauty',
    slug: 'beauty',
    children: [
      { sourceCategory: 'fragrances', name: 'Fragrances', slug: 'fragrances' },
      { sourceCategory: 'skin-care', name: 'Skin Care', slug: 'skin-care' },
    ],
  },
  {
    name: 'Sports',
    slug: 'sports',
    children: [
      { sourceCategory: 'sports-accessories', name: 'Sports Accessories', slug: 'sports-accessories' },
    ],
  },
];

const USER_SPECS: SeedUserSpec[] = [
  {
    name: 'Admin User',
    email: 'admin@example.com',
    role: 'admin',
    phone: '+1-555-0100',
    daysAgoCreated: 60,
  },
  {
    name: 'John Doe',
    email: 'john@example.com',
    role: 'user',
    phone: '+1-555-0101',
    daysAgoCreated: 45,
    address: {
      line1: '123 Main St',
      city: 'Austin',
      state: 'TX',
      postalCode: '78701',
      country: 'US',
    },
  },
  {
    name: 'Jane Smith',
    email: 'jane@example.com',
    role: 'user',
    phone: '+1-555-0102',
    daysAgoCreated: 42,
    address: {
      line1: '456 Oak Ave',
      line2: 'Apt 4B',
      city: 'Seattle',
      state: 'WA',
      postalCode: '98101',
      country: 'US',
    },
  },
  {
    name: 'Marcus Chen',
    email: 'marcus.chen@example.com',
    role: 'user',
    phone: '+1-415-555-0142',
    daysAgoCreated: 38,
    address: {
      line1: '742 Market St',
      line2: 'Suite 305',
      city: 'San Francisco',
      state: 'CA',
      postalCode: '94102',
      country: 'US',
    },
  },
  {
    name: 'Elena Rodriguez',
    email: 'elena.rodriguez@example.com',
    role: 'user',
    phone: '+1-305-555-0188',
    daysAgoCreated: 35,
    address: {
      line1: '1890 Biscayne Blvd',
      line2: 'Apt 11C',
      city: 'Miami',
      state: 'FL',
      postalCode: '33132',
      country: 'US',
    },
  },
  {
    name: 'David Kim',
    email: 'david.kim@example.com',
    role: 'user',
    phone: '+1-312-555-0164',
    daysAgoCreated: 33,
    address: {
      line1: '510 N Dearborn St',
      city: 'Chicago',
      state: 'IL',
      postalCode: '60654',
      country: 'US',
    },
  },
  {
    name: 'Priya Patel',
    email: 'priya.patel@example.com',
    role: 'user',
    phone: '+1-617-555-0193',
    daysAgoCreated: 28,
    address: {
      line1: '215 Newbury St',
      line2: 'Floor 2',
      city: 'Boston',
      state: 'MA',
      postalCode: '02116',
      country: 'US',
    },
  },
  {
    name: 'Lucas Wright',
    email: 'lucas.wright@example.com',
    role: 'user',
    phone: '+1-303-555-0127',
    daysAgoCreated: 24,
    address: {
      line1: '1644 Wazee St',
      city: 'Denver',
      state: 'CO',
      postalCode: '80202',
      country: 'US',
    },
  },
  {
    name: 'Sophia Bennett',
    email: 'sophia.bennett@example.com',
    role: 'user',
    phone: '+1-212-555-0175',
    daysAgoCreated: 21,
    address: {
      line1: '88 Mercer St',
      line2: 'Apt 6A',
      city: 'New York',
      state: 'NY',
      postalCode: '10012',
      country: 'US',
    },
  },
];

function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randInt(rng: () => number, min: number, max: number): number {
  return Math.floor(rng() * (max - min + 1)) + min;
}

function shuffle<T>(rng: () => number, items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function slugify(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function makeUniqueSlug(name: string, usedSlugs: Set<string>): string {
  const base = slugify(name) || 'product';
  if (!usedSlugs.has(base)) {
    usedSlugs.add(base);
    return base;
  }
  let suffix = 2;
  while (usedSlugs.has(`${base}-${suffix}`)) {
    suffix += 1;
  }
  const unique = `${base}-${suffix}`;
  usedSlugs.add(unique);
  return unique;
}

function toMoneyDecimal(val: number | string | Prisma.Decimal): Prisma.Decimal {
  return new Prisma.Decimal(val).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

function resolveProductsJsonPath(): string {
  const candidates = [
    path.resolve(__dirname, 'seed-data/products.json'),
    path.resolve(__dirname, '../prisma/seed-data/products.json'),
    path.resolve(process.cwd(), 'prisma/seed-data/products.json'),
  ];
  const found = candidates.find((p) => fs.existsSync(p));
  if (!found) {
    throw new Error(`Could not find seed-data/products.json. Checked: ${candidates.join(', ')}`);
  }
  return found;
}

function daysAgo(now: Date, days: number, extraMinutes = 0): Date {
  return new Date(now.getTime() - days * 86_400_000 - extraMinutes * 60_000);
}

function buildReviewContent(
  productName: string,
  brand: string,
  sourceCategory: string,
  rating: number,
  hidden: boolean,
  variantIdx: number,
): { title: string; body: string } {
  if (hidden) {
    return variantIdx % 2 === 0
      ? {
          title: 'Check out my promo page!!',
          body: 'Discount codes and crypto giveaways available on my profile link, totally unrelated to this order.',
        }
      : {
          title: 'Wrong address entered by me',
          body: 'I accidentally typed my old apartment number during checkout and had to message support.',
        };
  }

  const categoryDetail: Record<string, { positive: string; mid: string; low: string }> = {
    smartphones: {
      positive: `The display on the ${productName} is crisp and bright outdoors, and ${brand} nailed the camera sharpness and all-day battery endurance.`,
      mid: `${productName} runs smoothly for daily apps and calls, though low-light photos could be a bit cleaner.`,
      low: `Battery drain on the ${productName} felt steeper than expected under 4G usage and the charger gets warm.`,
    },
    laptops: {
      positive: `The ${productName} boots in seconds, stays quiet under heavy workloads, and the keyboard travel feels great for long coding sessions.`,
      mid: `Solid build quality from ${brand} on the ${productName}; screen color accuracy is great, though fan noise picks up under load.`,
      low: `Expected better battery life on the ${productName} when running video calls on the road.`,
    },
    tablets: {
      positive: `Reading PDFs and streaming on the ${productName} is effortless—speakers are clear and touch response is snappy.`,
      mid: `${productName} works reliably for browsing and notes, though the bezels feel slightly wide.`,
      low: `The ${productName} took longer than expected to charge out of the box.`,
    },
    'mobile-accessories': {
      positive: `Setup on the ${productName} took less than two minutes and ${brand} hardware feels genuinely sturdy in daily use.`,
      mid: `Does what it promises for the price; compact footprint fits easily on a crowded desk.`,
      low: `Connectivity dropped twice during the first week with the ${productName}.`,
    },
    'mens-watches': {
      positive: `The dial finishing on the ${productName} looks even sharper in person and keeps accurate time right out of the box.`,
      mid: `Handsome watch with comfortable weight on the wrist; the clasp took a day to break in.`,
      low: `The strap on the ${productName} felt stiffer than expected for the price tier.`,
    },
    'womens-watches': {
      positive: `Elegant proportions and refined ${brand} detailing—the ${productName} pairs effortlessly with both workwear and evening outfits.`,
      mid: `Lovely dial and clean finish on the ${productName}, though adjusting the links needed a small tool.`,
      low: `Case thickness is slightly bulkier on a narrow wrist than I pictured.`,
    },
    'mens-shoes': {
      positive: `True to size with supportive arch cushioning—the ${productName} stayed comfortable through a full day of walking.`,
      mid: `Good everyday traction and clean stitching on the ${productName}; needed two wears to loosen around the toe box.`,
      low: `Runs half a size snug across the instep compared to other ${brand} pairs I own.`,
    },
    'womens-bags': {
      positive: `Stitching and hardware on the ${productName} feel substantial, and the interior pockets easily organize a phone, keys, and wallet.`,
      mid: `Nice silhouette and smooth zipper on the ${productName}; wish the shoulder strap had one more adjustment notch.`,
      low: `Color looked slightly darker indoors than in the product photos.`,
    },
    sunglasses: {
      positive: `Lightweight frame on the ${productName} with zero pinch behind the ears and crisp glare reduction on bright drives.`,
      mid: `Good UV coverage and classic shape on the ${productName}; hinges feel decent for the price.`,
      low: `Frame sits a bit loose on a narrower bridge without tightening the nose pads.`,
    },
    'womens-jewellery': {
      positive: `The ${productName} catches the light beautifully without feeling heavy on the ear—wore them all evening comfortably.`,
      mid: `Pretty detailing and secure backing on the ${productName}, though slightly smaller than expected.`,
      low: `One clasp arrived a little tight and took care to open smoothly.`,
    },
    furniture: {
      positive: `Rock-solid frame and thoughtful ergonomics—the ${productName} elevated the whole room and arrived cleanly packaged.`,
      mid: `${productName} looks sleek and feels sturdy once assembled, though tightening all bolts took about 30 minutes.`,
      low: `Packaging had minor scuffing on delivery and instructions could have been clearer.`,
    },
    'home-decoration': {
      positive: `The ${productName} adds immediate warmth to the shelf—the finish looks natural rather than plastic.`,
      mid: `Nice accent piece for a side table; dimensions matched the listing accurately.`,
      low: `Base sits slightly uneven on glass unless you add a small felt pad.`,
    },
    'kitchen-accessories': {
      positive: `Super practical addition to my kitchen—the ${productName} cleans up quickly and saves noticeable counter clutter.`,
      mid: `${productName} works reliably every morning and feels solid enough for regular household use.`,
      low: `Smaller capacity than I mentally pictured, so double-check the dimensions first.`,
    },
    fragrances: {
      positive: `Balanced opening and smooth dry-down—${productName} lasts a solid 7 hours on skin without turning overpowering.`,
      mid: `Clean, versatile scent from ${brand} for daytime wear; projection softens after four hours.`,
      low: `Too sweet for my personal taste on the dry-down, though longevity is fair.`,
    },
    'skin-care': {
      positive: `Absorbs cleanly without leaving residue—the ${productName} kept my skin hydrated through dry winter weather.`,
      mid: `Gentle formula with a mild scent; works nicely after a shower without irritation.`,
      low: `Pump dispensed a bit slowly at first and the scent wasn't for me.`,
    },
    'sports-accessories': {
      positive: `Great grip and durable stitching—the ${productName} held up to weekend turf sessions without scuffed seams.`,
      mid: `Solid practice gear for the money; comfortable feel right out of the box.`,
      low: `Sizing felt slightly tight before breaking it in during practice.`,
    },
  };

  const detail = categoryDetail[sourceCategory] ?? {
    positive: `Very happy with the ${productName} from ${brand}—build quality and finish exceeded expectations.`,
    mid: `The ${productName} performs well overall and matches the listing details.`,
    low: `The ${productName} was okay, though it missed a few details I hoped for.`,
  };

  if (rating === 5) {
    const titles = [
      `Love this ${productName}`,
      `Exceeded expectations`,
      `Worth every penny`,
      `Quality ${brand} craftsmanship`,
    ];
    return { title: titles[variantIdx % titles.length], body: detail.positive };
  }
  if (rating === 4) {
    const titles = [
      `Very solid ${productName}`,
      `Great value and reliable`,
      `Really pleased overall`,
    ];
    return { title: titles[variantIdx % titles.length], body: detail.positive };
  }
  if (rating === 3) {
    const titles = [
      `Decent, with minor trade-offs`,
      `Good for the price`,
      `Mixed feelings on ${productName}`,
    ];
    return { title: titles[variantIdx % titles.length], body: detail.mid };
  }
  const titles = [
    `Not quite what I expected`,
    `Room for improvement`,
  ];
  return { title: titles[variantIdx % titles.length], body: detail.low };
}

async function main(): Promise<void> {
  // `--if-empty`: used by docker compose on first start; never wipes a database that already has users.
  if (process.argv.includes('--if-empty') && (await prisma.user.count()) > 0) {
    console.log('Database already has data, skipping seed (--if-empty).');
    return;
  }

  console.log('Starting seed...');

  const now = new Date();
  const rng = createRng(20261219);

  const productsJsonPath = resolveProductsJsonPath();
  const rawProducts: RawSeedProduct[] = JSON.parse(fs.readFileSync(productsJsonPath, 'utf8'));

  const publicApiUrl = (process.env.PUBLIC_API_URL ?? 'http://localhost:3030').replace(/\/+$/, '');
  const imageBaseUrl = `${publicApiUrl}/storage/uploads/`;
  const toImageUrl = (relPath: string): string =>
    `${imageBaseUrl}${relPath.replace(/^\/+/, '')}`;

  // Validate all sourceCategory values exist in CATEGORY_TREE
  const allowedSourceCategories = new Set(
    CATEGORY_TREE.flatMap((parent) => parent.children.map((child) => child.sourceCategory)),
  );
  for (const raw of rawProducts) {
    if (!allowedSourceCategories.has(raw.sourceCategory)) {
      throw new Error(`Unmapped sourceCategory "${raw.sourceCategory}" in ${raw.name}`);
    }
  }

  // Clear existing data in reverse foreign-key order
  await prisma.auditLog.deleteMany({});
  await prisma.webhookEvent.deleteMany({});
  await prisma.stockMovement.deleteMany({});
  await prisma.wishlistItem.deleteMany({});
  await prisma.review.deleteMany({});
  await prisma.couponRedemption.deleteMany({});
  await prisma.coupon.deleteMany({});
  await prisma.payment.deleteMany({});
  await prisma.orderStatusEvent.deleteMany({});
  await prisma.orderItem.deleteMany({});
  await prisma.order.deleteMany({});
  await prisma.cartItem.deleteMany({});
  await prisma.productVariant.deleteMany({});
  await prisma.productImage.deleteMany({});
  await prisma.product.deleteMany({});
  await prisma.category.updateMany({ data: { parentId: null } });
  await prisma.category.deleteMany({});
  await prisma.address.deleteMany({});
  await prisma.refreshToken.deleteMany({});
  await prisma.user.deleteMany({});

  console.log('Database cleared. Creating new seed data...');

  // 1. Users & Addresses
  const hashedPassword = await bcrypt.hash('password123', 10);
  const usersByEmail = new Map<string, User>();
  const defaultAddressByUserId = new Map<string, Prisma.InputJsonValue>();

  for (const spec of USER_SPECS) {
    const user = await prisma.user.create({
      data: {
        name: spec.name,
        email: spec.email,
        password: hashedPassword,
        role: spec.role,
        phone: spec.phone,
        isActive: true,
        createdAt: daysAgo(now, spec.daysAgoCreated, 30),
      },
    });
    usersByEmail.set(spec.email, user);

    if (spec.address) {
      const addr = await prisma.address.create({
        data: {
          userId: user.id,
          fullName: spec.name,
          phone: spec.phone,
          line1: spec.address.line1,
          line2: spec.address.line2 ?? null,
          city: spec.address.city,
          state: spec.address.state,
          postalCode: spec.address.postalCode,
          country: spec.address.country,
          isDefault: true,
        },
      });
      defaultAddressByUserId.set(user.id, {
        fullName: addr.fullName,
        phone: addr.phone,
        line1: addr.line1,
        line2: addr.line2,
        city: addr.city,
        state: addr.state,
        postalCode: addr.postalCode,
        country: addr.country,
      });
    }
  }

  const adminUser = usersByEmail.get('admin@example.com')!;
  const johnUser = usersByEmail.get('john@example.com')!;
  const customerUsers = Array.from(usersByEmail.values()).filter((u) => u.role === 'user');
  const userCreatedAtMap = new Map(Array.from(usersByEmail.values()).map((u) => [u.id, u.createdAt]));

  console.log(`Created ${usersByEmail.size} users and ${defaultAddressByUserId.size} addresses`);

  // 2. Categories (5 parent categories + 16 child categories)
  const firstImageBySourceCategory = new Map<string, string>();
  for (const raw of rawProducts) {
    if (!firstImageBySourceCategory.has(raw.sourceCategory) && raw.images.length > 0) {
      firstImageBySourceCategory.set(raw.sourceCategory, toImageUrl(raw.images[0]));
    }
  }

  const categoryIdBySource = new Map<string, string>();
  let parentCategoryCount = 0;
  let childCategoryCount = 0;

  for (const parentDef of CATEGORY_TREE) {
    const parentImage =
      parentDef.children
        .map((c) => firstImageBySourceCategory.get(c.sourceCategory))
        .find((u): u is string => Boolean(u)) ?? null;

    const parentCat = await prisma.category.create({
      data: {
        name: parentDef.name,
        slug: parentDef.slug,
        imageUrl: parentImage,
        isActive: true,
      },
    });
    parentCategoryCount += 1;

    for (const childDef of parentDef.children) {
      const childCat = await prisma.category.create({
        data: {
          name: childDef.name,
          slug: childDef.slug,
          parentId: parentCat.id,
          imageUrl: firstImageBySourceCategory.get(childDef.sourceCategory) ?? parentImage,
          isActive: true,
        },
      });
      categoryIdBySource.set(childDef.sourceCategory, childCat.id);
      childCategoryCount += 1;
    }
  }

  console.log(
    `Created ${parentCategoryCount + childCategoryCount} categories (${parentCategoryCount} top-level, ${childCategoryCount} child)`,
  );

  // 3. Products, Images, Variants, and Initial StockMovements
  const usedSlugs = new Set<string>();
  const products: Product[] = [];
  const productNameById = new Map<string, string>();
  const variantIdsByProductId = new Map<string, string[]>();
  const stockBook = new Map<string, StockEntry>();
  const catalogUnits: CatalogUnit[] = [];
  const productMetaById = new Map<string, { sourceCategory: string; brand: string }>();

  let productImageCount = 0;
  let productVariantCount = 0;
  let stockMovementCount = 0;

  for (const raw of rawProducts) {
    const categoryId = categoryIdBySource.get(raw.sourceCategory)!;
    const slug = makeUniqueSlug(raw.name, usedSlugs);
    const imageUrls = raw.images.map(toImageUrl);
    const coverUrl = imageUrls[0] ?? null;
    const hasVariants = raw.variants.length > 0;
    const basePrice = toMoneyDecimal(raw.price);
    const productStock = hasVariants
      ? raw.variants.reduce((sum, v) => sum + v.stock, 0)
      : raw.stock;

    const product = await prisma.product.create({
      data: {
        name: raw.name,
        slug,
        description: raw.description,
        price: basePrice,
        compareAtPrice: raw.compareAtPrice !== null ? toMoneyDecimal(raw.compareAtPrice) : null,
        sku: raw.sku,
        stock: productStock,
        categoryId,
        imageUrl: coverUrl,
        isActive: true,
        ratingAvg: new Prisma.Decimal('0.00'),
        ratingCount: 0,
        images: {
          create: imageUrls.map((url, position) => ({ url, position })),
        },
      },
    });

    products.push(product);
    productNameById.set(product.id, product.name);
    productMetaById.set(product.id, { sourceCategory: raw.sourceCategory, brand: raw.brand });
    productImageCount += imageUrls.length;

    if (!hasVariants) {
      const key = `p:${product.id}`;
      stockBook.set(key, {
        productId: product.id,
        variantId: null,
        originalStock: productStock,
        currentStock: productStock,
      });
      if (productStock > 0) {
        await prisma.stockMovement.create({
          data: {
            productId: product.id,
            variantId: null,
            delta: productStock,
            reason: 'initial',
            note: 'Initial seed stock',
            actorId: adminUser.id,
          },
        });
        stockMovementCount += 1;
        catalogUnits.push({
          key,
          product,
          variant: null,
          sourceCategory: raw.sourceCategory,
          brand: raw.brand,
        });
      }
    } else {
      const variantIds: string[] = [];
      for (const rawVar of raw.variants) {
        const variantPrice =
          rawVar.priceDelta === 0
            ? null
            : toMoneyDecimal(new Prisma.Decimal(raw.price).add(new Prisma.Decimal(rawVar.priceDelta)));

        const variant = await prisma.productVariant.create({
          data: {
            productId: product.id,
            name: rawVar.name,
            sku: rawVar.sku,
            price: variantPrice,
            stock: rawVar.stock,
            attributes: rawVar.attributes,
            isActive: true,
          },
        });
        productVariantCount += 1;
        variantIds.push(variant.id);

        const key = `v:${variant.id}`;
        stockBook.set(key, {
          productId: product.id,
          variantId: variant.id,
          originalStock: rawVar.stock,
          currentStock: rawVar.stock,
        });
        if (rawVar.stock > 0) {
          await prisma.stockMovement.create({
            data: {
              productId: product.id,
              variantId: variant.id,
              delta: rawVar.stock,
              reason: 'initial',
              note: 'Initial seed stock',
              actorId: adminUser.id,
            },
          });
          stockMovementCount += 1;
          catalogUnits.push({
            key,
            product,
            variant,
            sourceCategory: raw.sourceCategory,
            brand: raw.brand,
          });
        }
      }
      variantIdsByProductId.set(product.id, variantIds);
    }
  }

  console.log(
    `Created ${products.length} products, ${productImageCount} images, ${productVariantCount} variants`,
  );

  // 4. Coupons (3 coupons as before)
  const welcomeCoupon = await prisma.coupon.create({
    data: {
      code: 'WELCOME10',
      type: 'percent',
      value: new Prisma.Decimal('10.00'),
      minSubtotal: new Prisma.Decimal('20.00'),
      maxDiscount: new Prisma.Decimal('50.00'),
      usageLimit: 100,
      perUserLimit: 1,
      usedCount: 0,
      isActive: true,
    },
  });

  const flat5Coupon = await prisma.coupon.create({
    data: {
      code: 'FLAT5',
      type: 'fixed',
      value: new Prisma.Decimal('5.00'),
      minSubtotal: new Prisma.Decimal('25.00'),
      usageLimit: 50,
      perUserLimit: 2,
      usedCount: 0,
      isActive: true,
    },
  });

  await prisma.coupon.create({
    data: {
      code: 'EXPIRED',
      type: 'percent',
      value: new Prisma.Decimal('20.00'),
      minSubtotal: new Prisma.Decimal('10.00'),
      startsAt: daysAgo(now, 60),
      expiresAt: daysAgo(now, 7),
      usageLimit: 100,
      usedCount: 0,
      isActive: true,
    },
  });

  console.log('Created 3 coupons (WELCOME10, FLAT5, EXPIRED)');

  // 5. ~30 Orders spread across the last 30 days with all statuses
  const statusPool: OrderStatus[] = [
    ...Array<OrderStatus>(11).fill('delivered'),
    ...Array<OrderStatus>(7).fill('paid'),
    ...Array<OrderStatus>(5).fill('shipped'),
    ...Array<OrderStatus>(3).fill('pending'),
    ...Array<OrderStatus>(2).fill('cancelled'),
    ...Array<OrderStatus>(2).fill('refunded'),
  ];
  const orderedStatuses = shuffle(rng, statusPool);

  // Ensure every customer gets multiple orders (first 16 round-robin, remaining 14 random)
  const orderUsers: User[] = [];
  for (let i = 0; i < orderedStatuses.length; i += 1) {
    if (i < customerUsers.length * 2) {
      orderUsers.push(customerUsers[i % customerUsers.length]);
    } else {
      orderUsers.push(customerUsers[randInt(rng, 0, customerUsers.length - 1)]);
    }
  }
  const shuffledOrderUsers = shuffle(rng, orderUsers);

  const welcomeUsersUsed = new Set<string>();
  const flat5RedemptionsByUser = new Map<string, number>();
  let welcomeUsedCount = 0;
  let flat5UsedCount = 0;

  const orderStatusCounts = new Map<OrderStatus, number>();
  let orderItemCount = 0;
  let paymentCount = 0;
  let couponRedemptionCount = 0;

  interface VerifiedPurchase {
    userId: string;
    productId: string;
    orderDate: Date;
  }
  const verifiedPurchasesMap = new Map<string, VerifiedPurchase>();

  // Designate 2 out-of-stock (0) and 4 low-stock (1-4) no-variant products so UI always has examples
  const SPECIAL_TARGET_STOCK_BY_NAME = new Map<string, number>([
    ['Watch Gold for Women', 0],
    ['Classic Sun Glasses', 0],
    ['Tropical Earring', 1],
    ['Wooden Bathroom Sink With Mirror', 2],
    ['Table Lamp', 3],
    ['Dolce Shine Eau de', 4],
  ]);

  const catalogUnitByProductName = new Map<string, CatalogUnit>();
  for (const unit of catalogUnits) {
    if (unit.variant === null) {
      catalogUnitByProductName.set(unit.product.name, unit);
    }
  }

  // Assign 2 paid orders to today (UTC) and 2 paid + 1 pending orders to yesterday (UTC)
  const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const yesterdayUtc = new Date(todayUtc.getTime() - 86_400_000);
  const msIntoToday = Math.max(0, now.getTime() - todayUtc.getTime());

  const dayBucketByOrderIdx = new Map<number, 'today' | 'yesterday'>();
  let todayAssigned = 0;
  let yesterdayPaidAssigned = 0;
  let yesterdayPendingAssigned = 0;
  for (let idx = 0; idx < orderedStatuses.length; idx += 1) {
    const st = orderedStatuses[idx];
    if (st === 'paid' && todayAssigned < 2) {
      dayBucketByOrderIdx.set(idx, 'today');
      todayAssigned += 1;
    } else if (st === 'paid' && yesterdayPaidAssigned < 2) {
      dayBucketByOrderIdx.set(idx, 'yesterday');
      yesterdayPaidAssigned += 1;
    } else if (st === 'pending' && yesterdayPendingAssigned < 1) {
      dayBucketByOrderIdx.set(idx, 'yesterday');
      yesterdayPendingAssigned += 1;
    }
  }

  for (let idx = 0; idx < orderedStatuses.length; idx += 1) {
    const status = orderedStatuses[idx];
    const user = shuffledOrderUsers[idx];
    const shippingAddress = defaultAddressByUserId.get(user.id)!;

    // Determine order createdAt within last 30 days, after user's createdAt, and early enough
    // that downstream status transitions stay <= now.
    const userCreatedAt = userCreatedAtMap.get(user.id)!;
    const maxDaysBack = Math.min(
      29,
      Math.max(2, Math.floor((todayUtc.getTime() - userCreatedAt.getTime()) / 86_400_000) - 1),
    );

    const dayBucket = dayBucketByOrderIdx.get(idx);
    let createdAt: Date;
    if (dayBucket === 'today') {
      const createdOffsetMs = Math.floor(rng() * Math.max(1, Math.floor(msIntoToday * 0.7)));
      createdAt = new Date(todayUtc.getTime() + createdOffsetMs);
    } else if (dayBucket === 'yesterday') {
      createdAt = new Date(yesterdayUtc.getTime() + randInt(rng, 60, 1200) * 60_000);
    } else {
      let minDaysBack = 2;
      if (status === 'delivered') minDaysBack = 4;
      else if (status === 'shipped' || status === 'refunded') minDaysBack = 2;

      const effectiveMin = Math.min(minDaysBack, maxDaysBack);
      const chosenDayOffset = randInt(rng, effectiveMin, maxDaysBack);
      createdAt = new Date(
        todayUtc.getTime() - chosenDayOffset * 86_400_000 + randInt(rng, 60, 1320) * 60_000,
      );
      if (createdAt <= userCreatedAt) {
        createdAt = new Date(userCreatedAt.getTime() + 3_600_000);
      }
    }

    // Pick 1..3 distinct available items with currentStock >= 1
    const desiredLineCount = randInt(rng, 1, 3);
    const selectedLines: Array<{ unit: CatalogUnit; quantity: number }> = [];
    const usedProductIdsInOrder = new Set<string>();

    // For non-cancelled, non-refunded orders, drain designated low/out-of-stock examples down to <= target
    if (status !== 'cancelled' && status !== 'refunded') {
      for (const [specialName, targetStock] of SPECIAL_TARGET_STOCK_BY_NAME.entries()) {
        if (selectedLines.length >= desiredLineCount) break;
        const specialUnit = catalogUnitByProductName.get(specialName);
        if (!specialUnit || usedProductIdsInOrder.has(specialUnit.product.id)) continue;
        const stockEntry = stockBook.get(specialUnit.key)!;
        const excess = stockEntry.currentStock - targetStock;
        if (excess > 0) {
          const quantity = Math.min(3, excess);
          stockEntry.currentStock -= quantity;
          usedProductIdsInOrder.add(specialUnit.product.id);
          selectedLines.push({ unit: specialUnit, quantity });
        }
      }
    }

    const availableUnits = shuffle(
      rng,
      catalogUnits.filter((u) => (stockBook.get(u.key)?.currentStock ?? 0) >= 1),
    );

    for (const unit of availableUnits) {
      if (selectedLines.length >= desiredLineCount) break;
      if (usedProductIdsInOrder.has(unit.product.id)) continue;
      const stockEntry = stockBook.get(unit.key)!;
      const maxQty = Math.min(3, stockEntry.currentStock);
      if (maxQty < 1) continue;
      const quantity = maxQty === 1 ? 1 : randInt(rng, 1, maxQty);
      stockEntry.currentStock -= quantity;
      usedProductIdsInOrder.add(unit.product.id);
      selectedLines.push({ unit, quantity });
    }

    const builtItems = selectedLines.map(({ unit, quantity }) => {
      const unitPrice = toMoneyDecimal(unit.variant?.price ?? unit.product.price);
      const lineTotal = toMoneyDecimal(unitPrice.mul(quantity));
      return {
        productId: unit.product.id,
        variantId: unit.variant?.id ?? null,
        name: unit.product.name,
        variantName: unit.variant?.name ?? null,
        sku: unit.variant?.sku ?? unit.product.sku,
        imageUrl: unit.product.imageUrl,
        unitPrice,
        quantity,
        lineTotal,
        stockKey: unit.key,
      };
    });

    const subtotal = builtItems.reduce(
      (sum, item) => sum.add(item.lineTotal),
      new Prisma.Decimal('0.00'),
    );

    // Deterministically apply WELCOME10 or FLAT5 to ~30% of non-cancelled orders when eligible
    let couponToApply: { id: string; code: string; discount: Prisma.Decimal } | null = null;
    if (status !== 'cancelled' && rng() < 0.35) {
      if (
        !welcomeUsersUsed.has(user.id) &&
        subtotal.gte(new Prisma.Decimal('20.00')) &&
        welcomeUsedCount < 6
      ) {
        let discount = toMoneyDecimal(subtotal.mul(10).div(100));
        if (discount.gt(new Prisma.Decimal('50.00'))) {
          discount = new Prisma.Decimal('50.00');
        }
        if (discount.gt(subtotal)) discount = subtotal;
        welcomeUsersUsed.add(user.id);
        welcomeUsedCount += 1;
        couponToApply = { id: welcomeCoupon.id, code: welcomeCoupon.code, discount };
      } else if (
        (flat5RedemptionsByUser.get(user.id) ?? 0) < 2 &&
        subtotal.gte(new Prisma.Decimal('25.00')) &&
        flat5UsedCount < 5
      ) {
        const discount = Prisma.Decimal.min(subtotal, new Prisma.Decimal('5.00'));
        flat5RedemptionsByUser.set(user.id, (flat5RedemptionsByUser.get(user.id) ?? 0) + 1);
        flat5UsedCount += 1;
        couponToApply = { id: flat5Coupon.id, code: flat5Coupon.code, discount };
      }
    }

    const discountTotal = couponToApply ? couponToApply.discount : new Prisma.Decimal('0.00');
    const totalPrice = toMoneyDecimal(subtotal.sub(discountTotal));

    // Build OrderStatusEvent history matching status
    const rawPaidAt = new Date(createdAt.getTime() + randInt(rng, 3, 20) * 60_000);
    const paidAt = rawPaidAt > now ? now : rawPaidAt;
    const shippedAt = new Date(createdAt.getTime() + randInt(rng, 10, 28) * 3_600_000);
    const deliveredAt = new Date(createdAt.getTime() + randInt(rng, 48, 84) * 3_600_000);
    const cancelledAt = new Date(createdAt.getTime() + randInt(rng, 15, 180) * 60_000);
    const refundedAt = new Date(createdAt.getTime() + randInt(rng, 20, 44) * 3_600_000);

    const statusTimeline: Array<{
      fromStatus: OrderStatus | null;
      toStatus: OrderStatus;
      actorId: string;
      note: string;
      createdAt: Date;
    }> = [
      {
        fromStatus: null,
        toStatus: 'pending',
        actorId: user.id,
        note: 'Order placed',
        createdAt,
      },
    ];

    const refSuffix = `${String(idx + 1).padStart(2, '0')}`;
    const captureId = `SEED-CAP-${refSuffix}`;
    const paypalOrderId = `SEED-PP-${refSuffix}`;

    if (status === 'paid') {
      statusTimeline.push({
        fromStatus: 'pending',
        toStatus: 'paid',
        actorId: user.id,
        note: `PayPal payment captured (${captureId})`,
        createdAt: paidAt,
      });
    } else if (status === 'shipped') {
      statusTimeline.push(
        {
          fromStatus: 'pending',
          toStatus: 'paid',
          actorId: user.id,
          note: `PayPal payment captured (${captureId})`,
          createdAt: paidAt,
        },
        {
          fromStatus: 'paid',
          toStatus: 'shipped',
          actorId: adminUser.id,
          note: 'Dispatched from warehouse',
          createdAt: shippedAt,
        },
      );
    } else if (status === 'delivered') {
      statusTimeline.push(
        {
          fromStatus: 'pending',
          toStatus: 'paid',
          actorId: user.id,
          note: `PayPal payment captured (${captureId})`,
          createdAt: paidAt,
        },
        {
          fromStatus: 'paid',
          toStatus: 'shipped',
          actorId: adminUser.id,
          note: 'Dispatched from warehouse',
          createdAt: shippedAt,
        },
        {
          fromStatus: 'shipped',
          toStatus: 'delivered',
          actorId: adminUser.id,
          note: 'Delivered to customer',
          createdAt: deliveredAt,
        },
      );
    } else if (status === 'cancelled') {
      statusTimeline.push({
        fromStatus: 'pending',
        toStatus: 'cancelled',
        actorId: user.id,
        note: 'Cancelled by customer',
        createdAt: cancelledAt,
      });
    } else if (status === 'refunded') {
      statusTimeline.push(
        {
          fromStatus: 'pending',
          toStatus: 'paid',
          actorId: user.id,
          note: `PayPal payment captured (${captureId})`,
          createdAt: paidAt,
        },
        {
          fromStatus: 'paid',
          toStatus: 'refunded',
          actorId: adminUser.id,
          note: 'Refunded by admin',
          createdAt: refundedAt,
        },
      );
    }

    const order = await prisma.order.create({
      data: {
        userId: user.id,
        subtotal,
        discountTotal,
        totalPrice,
        couponCode: couponToApply?.code ?? null,
        shippingAddress,
        status,
        createdAt,
        items: {
          create: builtItems.map(({ stockKey: _sk, ...item }) => item),
        },
        statusHistory: {
          create: statusTimeline,
        },
      },
    });

    orderStatusCounts.set(status, (orderStatusCounts.get(status) ?? 0) + 1);
    orderItemCount += builtItems.length;

    // StockMovement(order) for every item in the order
    for (const item of builtItems) {
      await prisma.stockMovement.create({
        data: {
          productId: item.productId,
          variantId: item.variantId,
          delta: -item.quantity,
          reason: 'order',
          refId: order.id,
          actorId: user.id,
          createdAt,
        },
      });
      stockMovementCount += 1;

      if (status === 'cancelled') {
        stockBook.get(item.stockKey)!.currentStock += item.quantity;
        await prisma.stockMovement.create({
          data: {
            productId: item.productId,
            variantId: item.variantId,
            delta: item.quantity,
            reason: 'cancel',
            refId: order.id,
            actorId: user.id,
            note: 'Order cancelled',
            createdAt: cancelledAt,
          },
        });
        stockMovementCount += 1;
      } else if (status === 'refunded') {
        stockBook.get(item.stockKey)!.currentStock += item.quantity;
        await prisma.stockMovement.create({
          data: {
            productId: item.productId,
            variantId: item.variantId,
            delta: item.quantity,
            reason: 'refund',
            refId: order.id,
            actorId: adminUser.id,
            note: 'Order refunded with restock',
            createdAt: refundedAt,
          },
        });
        stockMovementCount += 1;
      }
    }

    if (couponToApply) {
      await prisma.couponRedemption.create({
        data: {
          couponId: couponToApply.id,
          userId: user.id,
          orderId: order.id,
          amount: discountTotal,
          createdAt,
        },
      });
      couponRedemptionCount += 1;
    }

    if (status === 'paid' || status === 'shipped' || status === 'delivered' || status === 'refunded') {
      const paymentStatus: PaymentStatus = status === 'refunded' ? 'refunded' : 'completed';
      await prisma.payment.create({
        data: {
          orderId: order.id,
          userId: user.id,
          amount: totalPrice,
          status: paymentStatus,
          transactionId: paypalOrderId,
          paypalOrderId,
          captureId,
          createdAt: paidAt,
        },
      });
      paymentCount += 1;
    }

    if (status === 'paid' || status === 'shipped' || status === 'delivered') {
      for (const item of builtItems) {
        const pairKey = `${user.id}:${item.productId}`;
        const existing = verifiedPurchasesMap.get(pairKey);
        if (!existing || createdAt < existing.orderDate) {
          verifiedPurchasesMap.set(pairKey, {
            userId: user.id,
            productId: item.productId,
            orderDate: createdAt,
          });
        }
      }
    }
  }

  // Final restock: bring every product/variant back to its original products.json stock
  // EXCEPT leave 4 low-stock (1-4 units, no variants) and 2 out-of-stock (0 units) examples
  for (const entry of stockBook.values()) {
    const productName = productNameById.get(entry.productId)!;
    const targetStock =
      entry.variantId === null
        ? (SPECIAL_TARGET_STOCK_BY_NAME.get(productName) ?? entry.originalStock)
        : entry.originalStock;
    const restockDelta = targetStock - entry.currentStock;
    if (restockDelta < 0) {
      throw new Error(
        `Unexpected excess stock for ${productName} (current=${entry.currentStock}, target=${targetStock})`,
      );
    }
    if (restockDelta > 0) {
      entry.currentStock += restockDelta;
      await prisma.stockMovement.create({
        data: {
          productId: entry.productId,
          variantId: entry.variantId,
          delta: restockDelta,
          reason: 'restock',
          note: 'Seed restock',
          actorId: adminUser.id,
          createdAt: now,
        },
      });
      stockMovementCount += 1;
    }
  }

  // Persist final stock back to Product / ProductVariant so stock == sum(StockMovement.delta)
  for (const entry of stockBook.values()) {
    if (entry.variantId) {
      await prisma.productVariant.update({
        where: { id: entry.variantId },
        data: { stock: entry.currentStock },
      });
    } else {
      await prisma.product.update({
        where: { id: entry.productId },
        data: { stock: entry.currentStock },
      });
    }
  }

  // Keep parent Product.stock for variant products equal to the sum of their variant stocks
  for (const [productId, variantIds] of variantIdsByProductId.entries()) {
    const totalVariantStock = variantIds.reduce(
      (sum, variantId) => sum + (stockBook.get(`v:${variantId}`)?.currentStock ?? 0),
      0,
    );
    await prisma.product.update({
      where: { id: productId },
      data: { stock: totalVariantStock },
    });
  }

  // Update coupon usedCount to match CouponRedemption rows
  await prisma.coupon.update({
    where: { id: welcomeCoupon.id },
    data: { usedCount: welcomeUsedCount },
  });
  await prisma.coupon.update({
    where: { id: flat5Coupon.id },
    data: { usedCount: flat5UsedCount },
  });

  console.log(
    `Created ${orderedStatuses.length} orders, ${orderItemCount} items, ${paymentCount} payments, ${couponRedemptionCount} coupon redemptions`,
  );

  // 6. Reviews (25+ verified reviews from paid/shipped/delivered orders, a couple hidden)
  const productById = new Map(products.map((p) => [p.id, p]));
  const verifiedPurchases = shuffle(rng, Array.from(verifiedPurchasesMap.values()));
  const targetReviewCount = Math.min(verifiedPurchases.length, 32);
  if (targetReviewCount < 25) {
    throw new Error(`Expected at least 25 verified purchase pairs, got ${targetReviewCount}`);
  }

  const ratingWeights = [5, 5, 5, 4, 4, 4, 3, 3, 2, 1];
  const hiddenIndices = new Set([4, 17]);
  const reviewedProductIds = new Set<string>();
  let visibleReviewCount = 0;
  let hiddenReviewCount = 0;

  for (let i = 0; i < targetReviewCount; i += 1) {
    const purchase = verifiedPurchases[i];
    const product = productById.get(purchase.productId)!;
    const meta = productMetaById.get(purchase.productId)!;
    const isHidden = hiddenIndices.has(i);
    const status: ReviewStatus = isHidden ? 'hidden' : 'visible';
    const rating = isHidden ? 1 : ratingWeights[randInt(rng, 0, ratingWeights.length - 1)];
    const { title, body } = buildReviewContent(
      product.name,
      meta.brand,
      meta.sourceCategory,
      rating,
      isHidden,
      i,
    );

    const reviewCreatedAt = new Date(
      Math.min(now.getTime(), purchase.orderDate.getTime() + randInt(rng, 24, 96) * 3_600_000),
    );

    await prisma.review.create({
      data: {
        productId: purchase.productId,
        userId: purchase.userId,
        rating,
        title,
        body,
        status,
        createdAt: reviewCreatedAt,
      },
    });

    reviewedProductIds.add(purchase.productId);
    if (isHidden) hiddenReviewCount += 1;
    else visibleReviewCount += 1;
  }

  // Recompute ratingAvg and ratingCount from visible reviews ONLY
  for (const productId of reviewedProductIds) {
    const agg = await prisma.review.aggregate({
      where: { productId, status: 'visible' },
      _sum: { rating: true },
      _count: { _all: true },
    });
    const ratingCount = agg._count._all;
    const sumRating = agg._sum.rating ?? 0;
    const ratingAvg =
      ratingCount > 0
        ? new Prisma.Decimal(sumRating)
            .div(ratingCount)
            .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)
        : new Prisma.Decimal('0.00');

    await prisma.product.update({
      where: { id: productId },
      data: { ratingAvg, ratingCount },
    });
  }

  console.log(
    `Created ${visibleReviewCount + hiddenReviewCount} reviews (${visibleReviewCount} visible, ${hiddenReviewCount} hidden)`,
  );

  // 7. Wishlist items for John
  const wishlistSlugs = [
    'apple-macbook-pro-14-inch-space-grey',
    'rolex-cellini-date-black-dial',
    'black-sun-glasses',
    'knoll-saarinen-executive-conference-chair',
  ];
  let wishlistCount = 0;
  for (const slug of wishlistSlugs) {
    const prod = products.find((p) => p.slug === slug);
    if (prod) {
      await prisma.wishlistItem.create({
        data: {
          userId: johnUser.id,
          productId: prod.id,
        },
      });
      wishlistCount += 1;
    }
  }

  console.log('\n=== Seed Summary ===');
  console.log(`Users:               ${usersByEmail.size}`);
  console.log(`Addresses:           ${defaultAddressByUserId.size}`);
  console.log(`Categories:          ${parentCategoryCount + childCategoryCount} (${parentCategoryCount} parent, ${childCategoryCount} child)`);
  console.log(`Products:            ${products.length}`);
  console.log(`Product Images:      ${productImageCount}`);
  console.log(`Product Variants:    ${productVariantCount}`);
  console.log(`Stock Movements:     ${stockMovementCount}`);
  console.log(`Coupons:             3 (WELCOME10 used=${welcomeUsedCount}, FLAT5 used=${flat5UsedCount})`);
  console.log(`Coupon Redemptions:  ${couponRedemptionCount}`);
  console.log(`Orders:              ${orderedStatuses.length}`);
  console.log(
    `  by status:         ${Array.from(orderStatusCounts.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join(', ')}`,
  );
  console.log(`Order Items:         ${orderItemCount}`);
  console.log(`Payments:            ${paymentCount}`);
  console.log(`Reviews:             ${visibleReviewCount + hiddenReviewCount} (${visibleReviewCount} visible, ${hiddenReviewCount} hidden)`);
  console.log(`Wishlist Items:      ${wishlistCount} (for ${johnUser.email})`);
  console.log('Seed completed successfully!');
}

main()
  .catch((e) => {
    console.error('Error during seeding:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
