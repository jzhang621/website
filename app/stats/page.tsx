import type { Metadata } from "next";
import Link from "next/link";
import { LESSONS, keysFor, statsRedis } from "../lib/lessonStats";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Lesson stats", robots: { index: false, follow: false } };

export default async function Page({ searchParams }: { searchParams: Promise<{ key?: string }> }) {
  const { key } = await searchParams;
  const lock = process.env.STATS_KEY;
  const locked = !!lock && key !== lock;
  const q = lock && key === lock ? `?key=${encodeURIComponent(key)}` : "";

  const r = statsRedis();
  const rows = await Promise.all(
    Object.entries(LESSONS).map(async ([id, info]) => {
      let learners: number | null = null;
      let quizzes = 0;
      if (r && !locked) {
        try {
          const K = keysFor(info.prefix);
          [learners, quizzes] = await Promise.all([r.scard(K.visitors), r.scard(K.quizzes)]);
        } catch {
          learners = null;
        }
      }
      return { id, info, learners, quizzes };
    }),
  );

  return (
    <main className="mx-auto max-w-3xl px-5 pb-24 pt-8 sm:px-8">
      <Link href="/" className="text-sm font-semibold text-[var(--muted)] hover:text-[var(--ink)]">
        &larr; Home
      </Link>
      <h1 className="mt-6 text-3xl font-extrabold tracking-tight">Lesson stats</h1>
      <p className="mt-2 text-sm text-[var(--muted)]">
        Anonymous: each learner is a random id kept in their browser. Devices you&rsquo;ve opened an editor on aren&rsquo;t counted.
      </p>
      {locked ? (
        <p className="mt-8 text-[var(--muted)]">Add <code>?key=</code> with your stats key to the address to see this page.</p>
      ) : !r ? (
        <p className="mt-8 text-[var(--muted)]">Connect a database in Vercel (Storage, Upstash for Redis) to start recording.</p>
      ) : (
        <ul className="mt-8 divide-y divide-[var(--line)] rounded-2xl border border-[var(--line)] bg-[var(--card)]">
          {rows.map(({ id, info, learners, quizzes }) => (
            <li key={id}>
              <Link href={`/stats/${id}${q}`} className="flex items-center justify-between gap-4 px-4 py-4 hover:bg-black/[.03]">
                <span className="font-semibold">{info.title}</span>
                <span className="shrink-0 text-sm tabular-nums text-[var(--muted)]">
                  {learners === null ? "unavailable" : `${learners} learner${learners === 1 ? "" : "s"}`}
                  {quizzes ? ` · ${quizzes} ${info.checks}` : ""}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
