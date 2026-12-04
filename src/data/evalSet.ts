import type { EvalIntentType, EvalQueryCase, Product, ProductCategory } from "../types/search";
import { INITIAL_CATALOG } from "./catalog";

interface QueryJudgmentSpec {
  id: string;
  query: string;
  intentType: EvalIntentType;
  description: string;
  targetCategory: ProductCategory;
  gradeProduct: (product: Product, text: string) => 0 | 1 | 2 | 3 | null;
}

function productSearchBlob(p: Product): string {
  return `${p.title} ${p.brand} ${p.category} ${Object.entries(p.attributes)
    .map(([k, v]) => `${k} ${v}`)
    .join(" ")} ${p.description}`.toLowerCase();
}

const QUERY_SPECS: QueryJudgmentSpec[] = [
  {
    id: "eval-01",
    query: "adiddas runing shos",
    intentType: "typo",
    description: "Multi-token typo on brand + category + noun ('adidas running shoes')",
    targetCategory: "Running & Footwear",
    gradeProduct: (p, text) => {
      if (p.isSpam) return text.includes("adidas") || text.includes("running") ? 0 : null;
      if (p.category !== "Running & Footwear") return null;
      if (p.brand.toLowerCase() === "adidas" && text.includes("running")) return 3;
      if (p.brand.toLowerCase() === "adidas") return 2;
      if (text.includes("running shoes")) return 1;
      return null;
    },
  },
  {
    id: "eval-02",
    query: "iphne 15 chager",
    intentType: "typo",
    description: "Dropped vowels on device + accessory ('iphone 15 charger')",
    targetCategory: "Mobile Accessories",
    gradeProduct: (p, text) => {
      if (p.isSpam) return text.includes("iphone") || text.includes("charger") ? 0 : null;
      if (p.category !== "Mobile Accessories") return null;
      if (text.includes("iphone 15") && text.includes("charger")) return 3;
      if (text.includes("charger") && text.includes("usb-c")) return 2;
      if (text.includes("iphone 15") || text.includes("power adapter")) return 1;
      return null;
    },
  },
  {
    id: "eval-03",
    query: "sny wireles headphnes",
    intentType: "typo",
    description: "Brand + attribute + plural noun typos ('sony wireless headphones')",
    targetCategory: "Audio & Tech",
    gradeProduct: (p, text) => {
      if (p.isSpam) return text.includes("sony") || text.includes("headphones") ? 0 : null;
      if (p.category !== "Audio & Tech") return null;
      if (p.brand.toLowerCase() === "sony" && text.includes("wireless") && text.includes("headphone")) return 3;
      if (p.brand.toLowerCase() === "sony" && text.includes("wireless")) return 2;
      if (text.includes("wireless") && text.includes("headphone") && text.includes("anc")) return 1;
      return null;
    },
  },
  {
    id: "eval-04",
    query: "wntr wtrprof jcket",
    intentType: "typo",
    description: "Phonetic consonant-skeleton typos ('winter waterproof jacket')",
    targetCategory: "Outerwear & Apparel",
    gradeProduct: (p, text) => {
      if (p.isSpam) return text.includes("waterproof") || text.includes("winter") ? 0 : null;
      if (p.category !== "Outerwear & Apparel") return null;
      if (text.includes("waterproof") && text.includes("winter") && (text.includes("jacket") || text.includes("coat"))) return 3;
      if (text.includes("waterproof") && (text.includes("jacket") || text.includes("coat"))) return 2;
      if (text.includes("winter") || text.includes("insulated")) return 1;
      return null;
    },
  },
  {
    id: "eval-05",
    query: "nke pgasus",
    intentType: "typo",
    description: "Brand + model line typo ('nike pegasus')",
    targetCategory: "Running & Footwear",
    gradeProduct: (p, text) => {
      if (p.isSpam) return text.includes("nike") || text.includes("pegasus") ? 0 : null;
      if (p.category !== "Running & Footwear") return null;
      if (p.brand.toLowerCase() === "nike" && text.includes("pegasus")) return 3;
      if (p.brand.toLowerCase() === "nike") return 2;
      if (text.includes("marathon") || text.includes("road")) return 1;
      return null;
    },
  },
  {
    id: "eval-06",
    query: "ergonmic dsk lmp",
    intentType: "typo",
    description: "Compressed consonant typos ('ergonomic desk lamp')",
    targetCategory: "Home & Desk",
    gradeProduct: (p, text) => {
      if (p.isSpam) return text.includes("desk") || text.includes("lamp") ? 0 : null;
      if (p.category !== "Home & Desk") return null;
      if (text.includes("ergonomic") && text.includes("desk") && (text.includes("lamp") || text.includes("light"))) return 3;
      if (text.includes("lamp") || text.includes("light bar")) return 2;
      if (text.includes("ergonomic") && text.includes("standing desk")) return 1;
      return null;
    },
  },
  {
    id: "eval-07",
    query: "marathon training footwear",
    intentType: "vague",
    description: "Conceptual intent needing synonym expansion (footwear -> shoes/sneakers)",
    targetCategory: "Running & Footwear",
    gradeProduct: (p, text) => {
      if (p.isSpam) return text.includes("marathon") || text.includes("footwear") || text.includes("shoes") ? 0 : null;
      if (p.category !== "Running & Footwear") return null;
      if (text.includes("marathon") && (text.includes("shoe") || text.includes("training"))) return 3;
      if (text.includes("running shoes") || text.includes("sneakers")) return 2;
      return 1;
    },
  },
  {
    id: "eval-08",
    query: "noise cancelling commute audio",
    intentType: "vague",
    description: "Use-case query requiring ANC + wireless audio synonym mapping",
    targetCategory: "Audio & Tech",
    gradeProduct: (p, text) => {
      if (p.isSpam) return text.includes("anc") || text.includes("noise cancelling") ? 0 : null;
      if (p.category !== "Audio & Tech") return null;
      if (text.includes("noise cancelling") && text.includes("commute")) return 3;
      if (text.includes("noise cancelling") || text.includes("anc")) return 2;
      if (text.includes("wireless")) return 1;
      return null;
    },
  },
  {
    id: "eval-09",
    query: "rain protection coat",
    intentType: "vague",
    description: "Intent query mapping 'rain protection coat' -> waterproof shell/jacket",
    targetCategory: "Outerwear & Apparel",
    gradeProduct: (p, text) => {
      if (p.isSpam) return text.includes("rain") || text.includes("coat") || text.includes("waterproof") ? 0 : null;
      if (p.category !== "Outerwear & Apparel") return null;
      if (text.includes("waterproof") && (text.includes("rain") || text.includes("coat"))) return 3;
      if (text.includes("waterproof") && text.includes("shell")) return 2;
      if (text.includes("waterproof") || text.includes("water-resistant")) return 1;
      return null;
    },
  },
  {
    id: "eval-10",
    query: "fast phone power adapter",
    intentType: "vague",
    description: "Intent query mapping 'power adapter' -> GaN USB-C PD chargers",
    targetCategory: "Mobile Accessories",
    gradeProduct: (p, text) => {
      if (p.isSpam) return text.includes("adapter") || text.includes("charger") ? 0 : null;
      if (p.category !== "Mobile Accessories") return null;
      if (text.includes("power adapter") || (text.includes("gan") && text.includes("charger") && text.includes("iphone"))) return 3;
      if (text.includes("usb-c") && text.includes("charger")) return 2;
      if (text.includes("fast")) return 1;
      return null;
    },
  },
  {
    id: "eval-11",
    query: "best cheap adidas running shoes",
    intentType: "spam_trap",
    description: "Promo buzzwords ('best cheap') that attract keyword-stuffed spam listings",
    targetCategory: "Running & Footwear",
    gradeProduct: (p, text) => {
      if (p.isSpam) return text.includes("adidas") || text.includes("best") || text.includes("cheap") ? 0 : null;
      if (p.category !== "Running & Footwear") return null;
      if (p.brand.toLowerCase() === "adidas" && text.includes("running")) return 3;
      if (p.brand.toLowerCase() === "adidas") return 2;
      if (text.includes("running")) return 1;
      return null;
    },
  },
  {
    id: "eval-12",
    query: "apple iphone fast charger best top",
    intentType: "spam_trap",
    description: "Multi-buzzword spam trap targeting Apple iPhone chargers",
    targetCategory: "Mobile Accessories",
    gradeProduct: (p, text) => {
      if (p.isSpam) return text.includes("apple") || text.includes("iphone") || text.includes("charger") ? 0 : null;
      if (p.category !== "Mobile Accessories") return null;
      if (p.brand.toLowerCase() === "apple" && (text.includes("adapter") || text.includes("charger"))) return 3;
      if (text.includes("iphone 15") && text.includes("charger")) return 2;
      if (text.includes("charger") || (p.brand.toLowerCase() === "apple" && text.includes("usb-c"))) return 1;
      return null;
    },
  },
  {
    id: "eval-13",
    query: "wireless bluetooth earbuds cheap best",
    intentType: "spam_trap",
    description: "Generic spam-heavy earbuds query with promo modifiers",
    targetCategory: "Audio & Tech",
    gradeProduct: (p, text) => {
      if (p.isSpam) return text.includes("earbuds") || text.includes("wireless") ? 0 : null;
      if (p.category !== "Audio & Tech") return null;
      if (text.includes("earbuds") && text.includes("wireless")) return 3;
      if (text.includes("wireless") && text.includes("anc")) return 2;
      return 1;
    },
  },
  {
    id: "eval-14",
    query: "waterproof winter jacket mens best",
    intentType: "spam_trap",
    description: "Apparel spam trap combining mens + waterproof + winter + best",
    targetCategory: "Outerwear & Apparel",
    gradeProduct: (p, text) => {
      if (p.isSpam) return text.includes("waterproof") || text.includes("jacket") ? 0 : null;
      if (p.category !== "Outerwear & Apparel") return null;
      if (text.includes("waterproof") && text.includes("winter") && text.includes("mens")) return 3;
      if (text.includes("waterproof") && (text.includes("winter") || text.includes("jacket"))) return 2;
      if (text.includes("jacket") || text.includes("coat")) return 1;
      return null;
    },
  },
  {
    id: "eval-15",
    query: "nike breathable mesh running",
    intentType: "attribute",
    description: "Brand + material attribute query ('breathable mesh')",
    targetCategory: "Running & Footwear",
    gradeProduct: (p, text) => {
      if (p.isSpam) return text.includes("nike") || text.includes("breathable") ? 0 : null;
      if (p.category !== "Running & Footwear") return null;
      if (p.brand.toLowerCase() === "nike" && text.includes("breathable") && text.includes("mesh")) return 3;
      if (p.brand.toLowerCase() === "nike" && text.includes("running")) return 2;
      if (text.includes("breathable") && text.includes("mesh")) return 1;
      return null;
    },
  },
  {
    id: "eval-16",
    query: "usb-c 65w gan charger",
    intentType: "attribute",
    description: "Precision technical attribute match (connector + wattage + architecture)",
    targetCategory: "Mobile Accessories",
    gradeProduct: (p, text) => {
      if (p.isSpam) return text.includes("65w") || text.includes("gan") ? 0 : null;
      if (p.category !== "Mobile Accessories") return null;
      if (text.includes("usb-c") && text.includes("65w") && text.includes("gan") && text.includes("charger")) return 3;
      if (text.includes("usb-c") && text.includes("gan") && text.includes("charger")) return 2;
      if (text.includes("usb-c") && text.includes("charger")) return 1;
      return null;
    },
  },
  {
    id: "eval-17",
    query: "waterproof breathable shell jacket",
    intentType: "attribute",
    description: "Multi-attribute outerwear technical spec query",
    targetCategory: "Outerwear & Apparel",
    gradeProduct: (p, text) => {
      if (p.isSpam) return text.includes("waterproof") || text.includes("shell") ? 0 : null;
      if (p.category !== "Outerwear & Apparel") return null;
      if (text.includes("waterproof") && text.includes("breathable") && text.includes("shell")) return 3;
      if (text.includes("waterproof") && text.includes("breathable")) return 2;
      if (text.includes("waterproof")) return 1;
      return null;
    },
  },
  {
    id: "eval-18",
    query: "sony anc over-ear",
    intentType: "brand",
    description: "Brand + feature + form-factor query ('sony anc over-ear')",
    targetCategory: "Audio & Tech",
    gradeProduct: (p, text) => {
      if (p.isSpam) return text.includes("sony") || text.includes("over-ear") ? 0 : null;
      if (p.category !== "Audio & Tech") return null;
      if (p.brand.toLowerCase() === "sony" && text.includes("anc") && text.includes("over-ear")) return 3;
      if (p.brand.toLowerCase() === "sony" && text.includes("anc")) return 2;
      if (text.includes("anc") && text.includes("over-ear")) return 1;
      return null;
    },
  },
  {
    id: "eval-19",
    query: "patagonia insulated jacket",
    intentType: "brand",
    description: "Brand + insulation attribute query ('patagonia insulated jacket')",
    targetCategory: "Outerwear & Apparel",
    gradeProduct: (p, text) => {
      if (p.isSpam) return text.includes("patagonia") || text.includes("insulated") ? 0 : null;
      if (p.category !== "Outerwear & Apparel") return null;
      if (p.brand.toLowerCase() === "patagonia" && text.includes("insulated")) return 3;
      if (p.brand.toLowerCase() === "patagonia") return 2;
      if (text.includes("insulated") && (text.includes("jacket") || text.includes("parka"))) return 1;
      return null;
    },
  },
  {
    id: "eval-20",
    query: "samsung galaxy buds",
    intentType: "brand",
    description: "Exact brand + product line query ('samsung galaxy buds')",
    targetCategory: "Audio & Tech",
    gradeProduct: (p, text) => {
      if (p.isSpam) return text.includes("samsung") || text.includes("galaxy buds") ? 0 : null;
      if (p.category !== "Audio & Tech") return null;
      if (p.brand.toLowerCase() === "samsung" && text.includes("galaxy buds")) return 3;
      if (p.brand.toLowerCase() === "samsung") return 2;
      if (text.includes("earbuds") && text.includes("wireless")) return 1;
      return null;
    },
  },
];

function buildEvalSet(catalog: Product[]): EvalQueryCase[] {
  return QUERY_SPECS.map((spec) => {
    const judgments: Record<string, 0 | 1 | 2 | 3> = {};
    for (const product of catalog) {
      const blob = productSearchBlob(product);
      const grade = spec.gradeProduct(product, blob);
      if (grade !== null) {
        judgments[product.id] = grade;
      }
    }
    return {
      id: spec.id,
      query: spec.query,
      intentType: spec.intentType,
      description: spec.description,
      judgments,
    };
  });
}

export const EVAL_SET: EvalQueryCase[] = buildEvalSet(INITIAL_CATALOG);
