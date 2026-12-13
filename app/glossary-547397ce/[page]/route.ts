import { isPage, servePage } from "../../lib/glossary";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ page: string }> }) {
  const { page } = await params;
  if (!isPage(page) || page === "index") return new Response("Not found", { status: 404 });
  return servePage(req, page);
}
