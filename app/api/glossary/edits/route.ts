import { checkKey, isPage, readAllEdits, readEdits, sanitize, writeEdit } from "../../../lib/glossary";

export const dynamic = "force-dynamic";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

// GET ?page=matrix -> { edits }, GET ?all=1 -> { pages }
export async function GET(req: Request) {
  const u = new URL(req.url);
  if (u.searchParams.get("all")) return json({ pages: await readAllEdits() });
  const page = u.searchParams.get("page") ?? "";
  if (!isPage(page)) return json({ error: "unknown page" }, 404);
  return json({ edits: await readEdits(page) });
}

// POST { page, key, html } with header x-edit-key. html: null removes the edit.
export async function POST(req: Request) {
  if (!checkKey(req.headers.get("x-edit-key"))) return json({ error: "bad edit key" }, 401);
  const b = (await req.json().catch(() => null)) as { page?: string; key?: string; html?: string | null } | null;
  if (!b || !b.page || !isPage(b.page) || !b.key || !/^[\w-]{1,64}$/.test(b.key)) return json({ error: "bad request" }, 400);
  if (b.html != null && b.html.length > 20000) return json({ error: "too long" }, 413);
  try {
    await writeEdit(b.page, b.key, b.html == null ? null : sanitize(b.html));
  } catch (e) {
    return json({ error: String((e as Error).message) }, 503);
  }
  return json({ ok: true });
}
