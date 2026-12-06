import { Redis } from "@upstash/redis";

// Anonymous learner stats for the SVD part 2 lesson, kept in Upstash Redis.
// Keys all start with "svd2:". Nothing personal is stored: a visitor is a random id from their browser.

export function statsRedis(): Redis | null {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  return new Redis({ url, token });
}

export const K = {
  visitors: "svd2:visitors",
  firstSeen: "svd2:firstseen",
  slide: (i: number) => `svd2:slide:${i}`,
  slideNames: "svd2:slidenames",
  quizzes: "svd2:quizzes",
  quizNames: "svd2:quiznames",
  quizOrder: "svd2:quizorder",
  picks: (q: string) => `svd2:quiz:${q}:picks`,
  labels: (q: string) => `svd2:quiz:${q}:labels`,
  correct: (q: string) => `svd2:quiz:${q}:correct`,
  first: (q: string) => `svd2:quiz:${q}:first`,
  seen: (q: string) => `svd2:quiz:${q}:seen`,
  solvers: (q: string) => `svd2:quiz:${q}:solvers`,
  log: "svd2:log",
  furthest: "svd2:furthest",
  lastSeen: "svd2:lastseen",
  total: "svd2:total",
  firstBy: (q: string) => `svd2:quiz:${q}:firstby`,
};

export type LogEntry = { ts: number; v: string; t: "view" | "answer"; n: string; i?: number; l?: string; ok?: boolean; a?: number };
