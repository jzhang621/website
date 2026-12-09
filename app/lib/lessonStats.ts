import { Redis } from "@upstash/redis";

// Anonymous learner stats for every lesson, kept in Upstash Redis.
// Each lesson has its own key prefix. Nothing personal is stored: a visitor is a random id from their browser.

export function statsRedis(): Redis | null {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  return new Redis({ url, token });
}

export type LessonInfo = { prefix: string; title: string; slides: string; checks: string };

// Add a lesson here, then call the shared tracker (public/lesson-track.js) from its page.
export const LESSONS: Record<string, LessonInfo> = {
  "svd-2": { prefix: "svd2", title: "SVD part 2: predicting movie taste", slides: "slides", checks: "checks" },
  svd: { prefix: "svd1", title: "SVD part 1: images as layers", slides: "slides", checks: "checks" },
  "basis-vectors": { prefix: "basis", title: "Basis vectors and matrices", slides: "pages", checks: "puzzles" },
  "linear-transformations": { prefix: "lintx", title: "Linear transformations and matrices", slides: "slides", checks: "puzzles" },
  "sliding-window": { prefix: "slidewin", title: "Sliding window", slides: "steps", checks: "questions" },
};

export function keysFor(p: string) {
  return {
    visitors: `${p}:visitors`,
    firstSeen: `${p}:firstseen`,
    slide: (i: number) => `${p}:slide:${i}`,
    slideNames: `${p}:slidenames`,
    quizzes: `${p}:quizzes`,
    quizNames: `${p}:quiznames`,
    quizOrder: `${p}:quizorder`,
    picks: (q: string) => `${p}:quiz:${q}:picks`,
    labels: (q: string) => `${p}:quiz:${q}:labels`,
    correct: (q: string) => `${p}:quiz:${q}:correct`,
    first: (q: string) => `${p}:quiz:${q}:first`,
    seen: (q: string) => `${p}:quiz:${q}:seen`,
    solvers: (q: string) => `${p}:quiz:${q}:solvers`,
    log: `${p}:log`,
    furthest: `${p}:furthest`,
    lastSeen: `${p}:lastseen`,
    total: `${p}:total`,
    firstBy: (q: string) => `${p}:quiz:${q}:firstby`,
  };
}

export type LogEntry = { ts: number; v: string; t: "view" | "answer"; n: string; i?: number; l?: string; ok?: boolean; a?: number };
