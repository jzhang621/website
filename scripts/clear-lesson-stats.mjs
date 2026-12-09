// Delete every learner-stats key for one lesson prefix in Upstash Redis.
// Lists the keys and deletes nothing unless --yes is given.
//
// Usage (credentials from your environment, never pasted into code):
//   KV_REST_API_URL=... KV_REST_API_TOKEN=... node scripts/clear-lesson-stats.mjs basis
//   KV_REST_API_URL=... KV_REST_API_TOKEN=... node scripts/clear-lesson-stats.mjs basis --yes
//
// The prefix is the lesson's key prefix. The retired basis-vectors lesson used "basis"; lessons in app/lib/lessonStats.ts list theirs.
// The old page now redirects to /linear-transformations, so it no longer writes new "basis" keys.
import { Redis } from "@upstash/redis";

const [prefix, flag] = process.argv.slice(2);
if (!prefix || !/^[a-z0-9]+$/.test(prefix)) {
  console.error("Give a lesson prefix, e.g. basis");
  process.exit(1);
}
const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
if (!url || !token) {
  console.error("Set KV_REST_API_URL and KV_REST_API_TOKEN (or the UPSTASH_REDIS_REST_ names).");
  process.exit(1);
}
const redis = new Redis({ url, token });

const keys = [];
let cursor = "0";
do {
  const [next, batch] = await redis.scan(cursor, { match: `${prefix}:*`, count: 500 });
  keys.push(...batch);
  cursor = String(next);
} while (cursor !== "0");

keys.sort();
console.log(`${keys.length} key(s) start with "${prefix}:"`);
for (const k of keys.slice(0, 40)) console.log("  " + k);
if (keys.length > 40) console.log(`  ... and ${keys.length - 40} more`);

if (flag !== "--yes") {
  console.log("\nNothing deleted. Run again with --yes to delete these keys. This cannot be undone.");
  process.exit(0);
}
for (let i = 0; i < keys.length; i += 100) await redis.del(...keys.slice(i, i + 100));
console.log(`Deleted ${keys.length} key(s).`);
