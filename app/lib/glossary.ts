import { createHash, timingSafeEqual } from "crypto";
import { readFile } from "fs/promises";
import path from "path";
import { statsRedis } from "./lessonStats";

// Visual linear algebra glossary (unlisted, at /glossary-547397ce).
// The pages live in public/glossary-547397ce/raw. Every editable block of text has a data-ek key.
// Text edits are stored per key in Redis, so the masters and the edits never collide.

export const GLOSSARY_SLUG = "glossary-547397ce";
export const GLOSSARY_PAGES = ["index", "rank-1-matrices", "dot-product", "transpose", "matrix", "change-of-basis", "invertibility", "cross-product"] as const;
export type GlossaryPage = (typeof GLOSSARY_PAGES)[number];
export type Edits = Record<string, string>;

// SHA-256 of the edit key. The key itself is never stored in the repo.
const EDIT_KEY_HASH = "2c911caab8eccc6ee52f09fc884a6feb0d17ff68ac104b3b6ae33eff16dd3ae9";

export function isPage(p: string): p is GlossaryPage {
  return (GLOSSARY_PAGES as readonly string[]).includes(p);
}

export function checkKey(key: string | null): boolean {
  if (!key) return false;
  const a = Buffer.from(createHash("sha256").update(key).digest("hex"));
  const b = Buffer.from(EDIT_KEY_HASH);
  return a.length === b.length && timingSafeEqual(a, b);
}

const redisKey = (page: string) => `glossary:edits:${page}`;

export async function readEdits(page: GlossaryPage): Promise<Edits> {
  const r = statsRedis();
  if (!r) return {};
  const h = await r.hgetall<Record<string, string>>(redisKey(page));
  return h ?? {};
}

export async function readAllEdits(): Promise<Record<string, Edits>> {
  const out: Record<string, Edits> = {};
  for (const p of GLOSSARY_PAGES) {
    const e = await readEdits(p);
    if (Object.keys(e).length) out[p] = e;
  }
  return out;
}

export async function writeEdit(page: GlossaryPage, key: string, value: string | null) {
  const r = statsRedis();
  if (!r) throw new Error("Redis is not configured");
  if (value === null) await r.hdel(redisKey(page), key);
  else await r.hset(redisKey(page), { [key]: value });
  await r.set("glossary:updated", Date.now());
}

// Only formatting tags and colour styles survive. Edits come from one trusted editor,
// but this keeps a bad paste from breaking a page.
export function sanitize(html: string): string {
  return html
    .replace(/<\s*(script|style|iframe|object|embed)[\s\S]*?<\/\s*\1\s*>/gi, "")
    .replace(/<(?!\/?(b|i|sub|sup|span|br|u|s)\b)[^>]*>/gi, "")
    .replace(/\s(on\w+|href|src)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/​/g, "");
}

// Replace the inner HTML of each data-ek element with its saved edit.
export function applyEdits(html: string, edits: Edits): string {
  if (!Object.keys(edits).length) return html;
  return html.replace(/<(\w+)((?:\s[^>]*?)?\sdata-ek="([^"]+)"[^>]*)>([\s\S]*?)<\/\1>/g, (m, tag, attrs, key) =>
    key in edits ? `<${tag}${attrs}>${edits[key]}</${tag}>` : m,
  );
}

export async function servePage(req: Request, page: GlossaryPage): Promise<Response> {
  let html: string;
  try {
    // Read the master from the deployment's own files. A request back to the same site fails on
    // protected preview deployments, because the server's own request carries no sign-in.
    html = await readFile(path.join(process.cwd(), "public", GLOSSARY_SLUG, "raw", `${page}.html`), "utf8");
  } catch {
    const raw = await fetch(new URL(`/${GLOSSARY_SLUG}/raw/${page}.html`, req.url), { cache: "no-store" });
    if (!raw.ok) return new Response("Not found", { status: 404 });
    html = await raw.text();
  }
  try {
    html = applyEdits(html, await readEdits(page));
  } catch {
    // Serve the master text if Redis is unreachable.
  }
  return new Response(html, {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" },
  });
}
