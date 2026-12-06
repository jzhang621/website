import { handleEvent } from "../../../lib/lessonEvents";

export const POST = (req: Request) => handleEvent(req);
