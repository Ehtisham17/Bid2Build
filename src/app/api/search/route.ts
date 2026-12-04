import { NextResponse } from "next/server";
import { z } from "zod";
import { executeSearch } from "@/engine/ranker";
import {
  formatZodError,
  getActiveConfig,
  getCluster,
  rankingConfigPatchSchema,
} from "@/engine/store";

export const dynamic = "force-dynamic";

const searchPayloadSchema = z.object({
  query: z.string().max(300),
  category: z.string().max(100).optional(),
  brand: z.string().max(100).optional(),
  maxPrice: z.number().positive().max(100000).optional(),
  inStockOnly: z.boolean().optional(),
  limit: z.number().int().min(1).max(100).optional(),
  includeNaiveCompare: z.boolean().optional(),
  config: rankingConfigPatchSchema.optional(),
});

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

  const parsed = searchPayloadSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: formatZodError(parsed.error) },
      { status: 400 }
    );
  }

  const response = await executeSearch(
    getCluster(),
    parsed.data,
    getActiveConfig()
  );
  return NextResponse.json(response);
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q") ?? searchParams.get("query") ?? "";
  const category = searchParams.get("category") ?? undefined;
  const brand = searchParams.get("brand") ?? undefined;
  const maxPriceParam = searchParams.get("maxPrice");
  const inStockParam = searchParams.get("inStockOnly");
  const limitParam = searchParams.get("limit");
  const includeNaiveParam = searchParams.get("includeNaiveCompare");

  const candidatePayload = {
    query,
    category: category || undefined,
    brand: brand || undefined,
    maxPrice: maxPriceParam !== null ? Number(maxPriceParam) : undefined,
    inStockOnly:
      inStockParam !== null ? inStockParam === "true" : undefined,
    limit: limitParam !== null ? Number(limitParam) : undefined,
    includeNaiveCompare:
      includeNaiveParam !== null ? includeNaiveParam !== "false" : undefined,
  };

  const parsed = searchPayloadSchema.safeParse(candidatePayload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: formatZodError(parsed.error) },
      { status: 400 }
    );
  }

  const response = await executeSearch(
    getCluster(),
    parsed.data,
    getActiveConfig()
  );
  return NextResponse.json(response);
}
