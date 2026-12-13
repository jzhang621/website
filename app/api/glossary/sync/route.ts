import { GLOSSARY_SLUG, checkKey, readAllEdits } from "../../../lib/glossary";

export const dynamic = "force-dynamic";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

const REPO = "jzhang621/website";
const PATH = `public/${GLOSSARY_SLUG}/edits.json`;

// Copies every saved edit into public/glossary-547397ce/edits.json on GitHub.
// That file is what gets baked into the claude.ai artifacts (scripts/glossary/glossary.py bake).
// Needs GITHUB_TOKEN (fine-grained, Contents: read and write on this repo) in the Vercel project.
export async function POST(req: Request) {
  if (!checkKey(req.headers.get("x-edit-key"))) return json({ error: "bad edit key" }, 401);
  const token = process.env.GITHUB_TOKEN;
  if (!token) return json({ ok: false, reason: "no-token" });
  const api = `https://api.github.com/repos/${REPO}/contents/${PATH}`;
  const headers = { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "user-agent": "glossary-editor" };
  const body = JSON.stringify(await readAllEdits(), null, 2) + "\n";

  const cur = await fetch(api, { headers, cache: "no-store" });
  let sha: string | undefined;
  if (cur.ok) {
    const c = (await cur.json()) as { sha: string; content: string };
    sha = c.sha;
    if (Buffer.from(c.content, "base64").toString("utf8") === body) return json({ ok: true, changed: false });
  }
  const put = await fetch(api, {
    method: "PUT",
    headers,
    body: JSON.stringify({ message: "Glossary: sync text edits", content: Buffer.from(body).toString("base64"), sha }),
  });
  if (!put.ok) return json({ ok: false, reason: `github ${put.status}` }, 502);
  return json({ ok: true, changed: true });
}
