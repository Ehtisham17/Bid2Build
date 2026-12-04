import { NextResponse } from "next/server";
import { z } from "zod";
import { formatZodError, getCluster } from "@/engine/store";

export const dynamic = "force-dynamic";

const shardFaultSchema = z
  .object({
    shardId: z.number().int().min(0).max(3),
    primaryOnline: z.boolean(),
    replicaOnline: z.boolean(),
  })
  .strict();

export async function GET() {
  const shards = getCluster().getTopology();
  const totalDocs = shards.reduce((sum, s) => sum + s.docCount, 0);
  return NextResponse.json({ shards, totalDocs });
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

  const parsed = shardFaultSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: formatZodError(parsed.error) },
      { status: 400 }
    );
  }

  const cluster = getCluster();
  const updated = cluster.setShardFault(
    parsed.data.shardId,
    parsed.data.primaryOnline,
    parsed.data.replicaOnline
  );
  const shards = cluster.getTopology();

  return NextResponse.json({ shard: updated, shards });
}
