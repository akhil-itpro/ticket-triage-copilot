import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { KbArticle } from "./schema.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export function loadKb(dir = path.join(root, "kb")): KbArticle[] {
  return fs.readdirSync(dir).filter((f) => f.endsWith(".md")).sort().map((file) => {
    const raw = fs.readFileSync(path.join(dir, file), "utf8").replace(/\r\n/g, "\n");
    const title = raw.match(/^#\s+(.+)$/m)?.[1]?.trim() ?? file;
    return { id: file.replace(/\.md$/, ""), title, body: raw };
  });
}

const STOP = new Set("a an and are as at be but by can do for from has have how i if in is it its me my no not of on or our please so that the their them then there this to us was we what when where which who why will with you your hi hello thanks thank regards dear team".split(" "));
const tokens = (s: string) => s.toLowerCase().normalize("NFKC").match(/[a-z0-9₹]+/g)?.filter((t) => t.length > 2 && !STOP.has(t)) ?? [];

/** Small, transparent retrieval: token overlap weighted by rarity. Good enough for 8 articles; swap for embeddings at scale. */
export function retrieve(query: string, kb: KbArticle[], k = 3): KbArticle[] {
  const docTokens = kb.map((a) => new Set(tokens(a.title + " " + a.body)));
  const df = new Map<string, number>();
  for (const set of docTokens) for (const t of set) df.set(t, (df.get(t) ?? 0) + 1);
  const q = new Set(tokens(query));
  return kb
    .map((article, i) => {
      let score = 0;
      for (const t of q) if (docTokens[i].has(t)) score += Math.log(1 + kb.length / (df.get(t) ?? 1));
      return { article, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.article.id.localeCompare(b.article.id))
    .slice(0, k)
    .map((x) => x.article);
}
