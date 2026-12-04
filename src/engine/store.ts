import { z } from "zod";
import { INITIAL_CATALOG } from "../data/catalog";
import {
  DEFAULT_RANKING_CONFIG,
  type RankingConfig,
} from "../types/search";
import { DistributedShardCluster } from "./shardCluster";

export const rankingConfigPatchSchema = z
  .object({
    lexicalWeight: z.number().min(0).max(5).optional(),
    fuzzyWeight: z.number().min(0).max(5).optional(),
    conversionWeight: z.number().min(0).max(5).optional(),
    trustWeight: z.number().min(0).max(5).optional(),
    spamPenaltyWeight: z.number().min(0).max(10).optional(),
    freshnessWeight: z.number().min(0).max(5).optional(),
    diversityCap: z.number().int().min(1).max(25).optional(),
    enableTypoTolerance: z.boolean().optional(),
    enableSynonymExpansion: z.boolean().optional(),
    enableMultiStage: z.boolean().optional(),
  })
  .strict();

export function formatZodError(error: z.ZodError): string {
  return error.issues
    .map((issue) => {
      const path = issue.path.length > 0 ? `${issue.path.join(".")}: ` : "";
      return `${path}${issue.message}`;
    })
    .join("; ");
}

export interface ShardRankStore {
  cluster: DistributedShardCluster;
  activeConfig: RankingConfig;
}

declare global {
  var __shardRankStore: ShardRankStore | undefined;
}

function createStore(): ShardRankStore {
  return {
    cluster: new DistributedShardCluster(INITIAL_CATALOG),
    activeConfig: { ...DEFAULT_RANKING_CONFIG },
  };
}

export function getStore(): ShardRankStore {
  if (!globalThis.__shardRankStore) {
    globalThis.__shardRankStore = createStore();
  }
  return globalThis.__shardRankStore;
}

export function getCluster(): DistributedShardCluster {
  return getStore().cluster;
}

export function getActiveConfig(): RankingConfig {
  return { ...getStore().activeConfig };
}

export function updateActiveConfig(
  patch: Partial<RankingConfig>
): RankingConfig {
  const store = getStore();
  store.activeConfig = {
    ...store.activeConfig,
    ...patch,
  };
  return { ...store.activeConfig };
}

export function resetActiveConfig(): RankingConfig {
  const store = getStore();
  store.activeConfig = { ...DEFAULT_RANKING_CONFIG };
  return { ...store.activeConfig };
}
