import { NextResponse } from "next/server";
import { z } from "zod";
import { computeShardId } from "@/engine/shardCluster";
import { formatZodError, getCluster } from "@/engine/store";
import type { Product } from "@/types/search";

export const dynamic = "force-dynamic";

const productCategorySchema = z.enum([
  "Running & Footwear",
  "Audio & Tech",
  "Outerwear & Apparel",
  "Home & Desk",
  "Mobile Accessories",
]);

const createProductSchema = z.object({
  id: z.string().min(2).max(80).optional(),
  sku: z.string().min(2).max(60).optional(),
  title: z.string().min(3).max(200),
  brand: z.string().min(1).max(80),
  category: productCategorySchema,
  attributes: z.record(z.string(), z.string()).default({}),
  description: z.string().min(3).max(1000),
  price: z.number().positive().max(100000),
  originalPrice: z.number().positive().max(100000).optional(),
  rating: z.number().min(1).max(5).default(4.5),
  reviewCount: z.number().int().min(0).max(1000000).default(12),
  conversionRate: z.number().min(0).max(1).default(0.06),
  salesVelocity: z.number().min(0).max(100000).default(20),
  stock: z.number().int().min(0).max(1000000).default(25),
  sellerName: z.string().min(1).max(100).default("Marketplace Seller"),
  sellerTrust: z.number().min(0).max(1).default(0.85),
  isSpam: z.boolean().default(false),
  spamReason: z.string().max(300).optional(),
  imageAccent: z.string().min(3).max(30).default("#3b82f6"),
  createdAtDaysAgo: z.number().int().min(0).max(3650).default(0),
});

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const category = searchParams.get("category");
  const spamOnly = searchParams.get("spamOnly") === "true";

  let products = getCluster().getAllProducts();
  if (category && category !== "all") {
    products = products.filter(
      (p) => p.category.toLowerCase() === category.toLowerCase()
    );
  }
  if (spamOnly) {
    products = products.filter((p) => p.isSpam);
  }

  return NextResponse.json({
    products,
    total: products.length,
    shards: getCluster().getTopology(),
  });
}

export async function POST(request: Request) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body" },
      { status: 400 }
    );
  }

  const parsed = createProductSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: formatZodError(parsed.error) },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const id =
    data.id ??
    `prod-live-${Date.now().toString(36)}-${Math.floor(Math.random() * 1000)}`;
  const sku =
    data.sku ??
    `LIVE-${data.brand.slice(0, 3).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;

  const product: Product = {
    id,
    sku,
    title: data.title,
    brand: data.brand,
    category: data.category,
    attributes: data.attributes,
    description: data.description,
    price: data.price,
    originalPrice: data.originalPrice,
    rating: data.rating,
    reviewCount: data.reviewCount,
    conversionRate: data.conversionRate,
    salesVelocity: data.salesVelocity,
    stock: data.stock,
    sellerName: data.sellerName,
    sellerTrust: data.sellerTrust,
    isSpam: data.isSpam,
    spamReason: data.spamReason,
    imageAccent: data.imageAccent,
    shardId: computeShardId(id),
    createdAtDaysAgo: data.createdAtDaysAgo,
  };

  const indexed = getCluster().addProduct(product);

  return NextResponse.json(
    {
      product: indexed,
      shards: getCluster().getTopology(),
    },
    { status: 201 }
  );
}
