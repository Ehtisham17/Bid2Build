import { NextResponse } from "next/server";
import { z } from "zod";
import { runAutomatedEval } from "@/engine/evalRunner";
import {
  formatZodError,
  getActiveConfig,
  getCluster,
  rankingConfigPatchSchema,
} from "@/engine/store";
import { NAIVE_BASELINE_CONFIG } from "@/types/search";

export const dynamic = "force-dynamic";

const evalRequestSchema = z
  .object({
    baselineConfig: rankingConfigPatchSchema.optional(),
    candidateConfig: rankingConfigPatchSchema.optional(),
  })
  .strict();

export async function POST(request: Request) {
  let rawBody: unknown = {};
  const text = await request.text();

  if (text.trim().length > 0) {
    try {
      rawBody = JSON.parse(text);
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body" },
        { status: 400 }
      );
    }
  }

  const parsed = evalRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: formatZodError(parsed.error) },
      { status: 400 }
    );
  }

  const baselineConfig = {
    ...NAIVE_BASELINE_CONFIG,
    ...(parsed.data.baselineConfig ?? {}),
  };
  const candidateConfig = {
    ...getActiveConfig(),
    ...(parsed.data.candidateConfig ?? {}),
  };

  const evalResult = await runAutomatedEval(
    getCluster(),
    baselineConfig,
    candidateConfig
  );

  return NextResponse.json(evalResult);
}
