import { NextResponse } from "next/server";
import { z } from "zod";
import {
  formatZodError,
  getActiveConfig,
  rankingConfigPatchSchema,
  resetActiveConfig,
  updateActiveConfig,
} from "@/engine/store";
import { DEFAULT_RANKING_CONFIG, NAIVE_BASELINE_CONFIG } from "@/types/search";

export const dynamic = "force-dynamic";

const configUpdateSchema = z.union([
  z.object({ reset: z.literal(true) }).strict(),
  rankingConfigPatchSchema,
]);

export async function GET() {
  return NextResponse.json({
    config: getActiveConfig(),
    defaultConfig: DEFAULT_RANKING_CONFIG,
    naiveConfig: NAIVE_BASELINE_CONFIG,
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

  const parsed = configUpdateSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: formatZodError(parsed.error) },
      { status: 400 }
    );
  }

  const config =
    "reset" in parsed.data
      ? resetActiveConfig()
      : updateActiveConfig(parsed.data);

  return NextResponse.json({ config });
}
