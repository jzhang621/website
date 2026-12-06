import { handleEvent } from "../../../lib/lessonEvents";

// Kept so the already-published svd-2 page keeps reporting.
export const POST = (req: Request) => handleEvent(req, "svd-2");
