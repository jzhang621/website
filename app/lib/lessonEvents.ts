import { LESSONS, keysFor, statsRedis, type LogEntry } from "./lessonStats";

// Receives anonymous events from the lesson pages: a slide view, or a quiz answer.
// Always answers 204 so the lesson never waits on it or shows an error.

const done = () => new Response(null, { status: 204 });
const str = (x: unknown, max: number) => (typeof x === "string" && x.length > 0 && x.length <= max ? x : null);
const int = (x: unknown, lo: number, hi: number) => (Number.isInteger(x) && (x as number) >= lo && (x as number) <= hi ? (x as number) : null);

export async function handleEvent(req: Request, fallbackLesson?: string) {
  const redis = statsRedis();
  if (!redis) return done();
  let b: Record<string, unknown>;
  try {
    b = JSON.parse(await req.text());
  } catch {
    return done();
  }
  const lesson = typeof b.lesson === "string" ? b.lesson : fallbackLesson;
  const info = lesson ? LESSONS[lesson] : undefined;
  if (!info) return done();
  const K = keysFor(info.prefix);
  const v = typeof b.v === "string" && /^[a-z0-9]{6,24}$/.test(b.v) ? b.v : null;
  const s = typeof b.s === "string" && /^[a-z0-9_-]{1,30}$/.test(b.s) ? b.s : null;
  const n = str(b.n, 60);
  const i = int(b.i, 0, 50);
  if (!v || !s || !n || i === null) return done();
  const now = Date.now();

  try {
    if (b.t === "view") {
      const z = int(b.z, 1, 60);
      if (z !== null) await redis.set(K.total, z);
      await redis.sadd(K.visitors, v);
      await redis.hsetnx(K.firstSeen, v, now);
      await redis.hset(K.lastSeen, { [v]: now });
      const far = await redis.hget<number>(K.furthest, v);
      if (far === null || i > Number(far)) await redis.hset(K.furthest, { [v]: i });
      await redis.hset(K.slideNames, { [String(i)]: n });
      const isNew = await redis.sadd(K.slide(i), v);
      if (isNew) await pushLog(redis, K, { ts: now, v, t: "view", n, i });
    } else if (b.t === "answer") {
      const o = int(b.o, 0, 9);
      const l = str(b.l, 120);
      const a = int(b.a, 1, 50);
      const ok = b.ok === true;
      if (o === null || !l || a === null) return done();
      await redis.sadd(K.quizzes, s);
      await redis.hset(K.quizNames, { [s]: n });
      await redis.hset(K.quizOrder, { [s]: i });
      await redis.hincrby(K.picks(s), String(o), 1);
      await redis.hset(K.labels(s), { [String(o)]: l });
      if (Array.isArray(b.L) && b.L.length <= 10) {
        const all: Record<string, string> = {};
        b.L.forEach((x, k) => { const t = str(x, 120); if (t) all[String(k)] = t; });
        if (Object.keys(all).length) await redis.hset(K.labels(s), all);
      }
      await redis.hset(K.lastSeen, { [v]: now });
      if (ok) await redis.hset(K.correct(s), { [String(o)]: 1 });
      if (a === 1 && (await redis.sadd(K.seen(s), v))) {
        await redis.hincrby(K.first(s), ok ? "ok" : "wrong", 1);
        await redis.hset(K.firstBy(s), { [v]: ok ? 1 : 0 });
      }
      if (ok) await redis.sadd(K.solvers(s), v);
      await pushLog(redis, K, { ts: now, v, t: "answer", n, l, ok, a });
    }
  } catch {
    // a stats hiccup must never break the lesson
  }
  return done();
}

async function pushLog(redis: NonNullable<ReturnType<typeof statsRedis>>, K: ReturnType<typeof keysFor>, e: LogEntry) {
  await redis.lpush(K.log, JSON.stringify(e));
  await redis.ltrim(K.log, 0, 299);
}
