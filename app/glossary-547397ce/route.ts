import { servePage } from "../lib/glossary";

export const dynamic = "force-dynamic";
export const GET = (req: Request) => servePage(req, "index");
