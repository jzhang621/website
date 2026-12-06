import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LESSONS, keysFor, statsRedis, type LessonInfo, type LogEntry } from "../../lib/lessonStats";

export const dynamic = "force-dynamic";
type K = ReturnType<typeof keysFor>;
export async function generateMetadata({ params }: { params: Promise<{ lesson: string }> }): Promise<Metadata> {
  const { lesson } = await params;
  return { title: `${LESSONS[lesson]?.title ?? "Lesson"} · learner stats`, robots: { index: false, follow: false } };
}

type Quiz = { id: string; name: string; order: number; options: { o: number; label: string; picks: number; correct: boolean }[]; firstOk: number; firstWrong: number; solvers: number; firstBy: Record<string, number> };
type Learner = { v: string; furthest: number; last: number };
type Stats = { total: number; visitors: number; slides: { i: number; name: string; count: number }[]; quizzes: Quiz[]; log: LogEntry[]; learners: Learner[] };

async function load(K: K): Promise<Stats | null> {
  const r = statsRedis();
  if (!r) return null;
  const [total, visitors, slideNames, quizIds, quizNames, quizOrder, rawLog, furthest, lastSeen] = await Promise.all([
    r.get<number>(K.total),
    r.scard(K.visitors),
    r.hgetall<Record<string, string>>(K.slideNames),
    r.smembers(K.quizzes),
    r.hgetall<Record<string, string>>(K.quizNames),
    r.hgetall<Record<string, number>>(K.quizOrder),
    r.lrange(K.log, 0, 299),
    r.hgetall<Record<string, number>>(K.furthest),
    r.hgetall<Record<string, number>>(K.lastSeen),
  ]);
  const idx = Object.keys(slideNames || {}).map(Number).sort((a, b) => a - b);
  const counts = await Promise.all(idx.map((i) => r.scard(K.slide(i))));
  const slides = idx.map((i, k) => ({ i, name: String((slideNames || {})[String(i)]), count: counts[k] }));
  const quizzes: Quiz[] = await Promise.all(
    (quizIds || []).map(async (id) => {
      const [picks, labels, correct, first, solvers, firstBy] = await Promise.all([
        r.hgetall<Record<string, number>>(K.picks(id)),
        r.hgetall<Record<string, string>>(K.labels(id)),
        r.hgetall<Record<string, number>>(K.correct(id)),
        r.hgetall<Record<string, number>>(K.first(id)),
        r.scard(K.solvers(id)),
        r.hgetall<Record<string, number>>(K.firstBy(id)),
      ]);
      const os = Array.from(new Set([...Object.keys(labels || {}), ...Object.keys(picks || {})])).map(Number).sort((a, b) => a - b);
      return {
        id,
        name: String((quizNames || {})[id] || id),
        order: Number((quizOrder || {})[id] ?? 99),
        options: os.map((o) => ({ o, label: String((labels || {})[String(o)] || `Option ${o + 1}`), picks: Number((picks || {})[String(o)] || 0), correct: !!(correct || {})[String(o)] })),
        firstOk: Number((first || {}).ok || 0),
        firstWrong: Number((first || {}).wrong || 0),
        solvers,
        firstBy: firstBy || {},
      };
    }),
  );
  quizzes.sort((a, b) => a.order - b.order);
  const log = (rawLog || []).map((x) => (typeof x === "string" ? (JSON.parse(x) as LogEntry) : (x as LogEntry)));
  const learners = Object.keys(furthest || {})
    .map((v) => ({ v, furthest: Number((furthest || {})[v]), last: Number((lastSeen || {})[v] || 0) }))
    .sort((a, b) => b.last - a.last);
  return { total: Number(total || 0), visitors, slides, quizzes, log, learners };
}

function pct(n: number, d: number) {
  return d ? Math.round((100 * n) / d) : 0;
}
function ago(ts: number) {
  const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} d ago`;
}

export default async function Page({ params, searchParams }: { params: Promise<{ lesson: string }>; searchParams: Promise<{ key?: string }> }) {
  const { lesson } = await params;
  const info = LESSONS[lesson];
  if (!info) notFound();
  const { key } = await searchParams;
  const lock = process.env.STATS_KEY;
  if (lock && key !== lock) return <Shell info={info}><p className="text-[var(--muted)]">Add <code>?key=</code> with your stats key to the address to see this page.</p></Shell>;

  let stats: Stats | null = null;
  let failed = false;
  try {
    stats = await load(keysFor(info.prefix));
  } catch {
    failed = true;
  }
  if (failed) return <Shell info={info}><p className="text-[var(--muted)]">Couldn&rsquo;t reach the stats database. Refresh in a moment.</p></Shell>;
  if (!stats) return <Shell info={info}><Setup /></Shell>;

  const { total, visitors, slides, quizzes, learners } = stats;
  const lastIdx = total > 0 ? total - 1 : -1;
  const slideName = (i: number) => slides.find((s) => s.i === i)?.name || `Slide ${i + 1}`;
  const log = stats.log.filter((e) => e.t === "answer" || e.i === lastIdx).slice(0, 40);
  const last = lastIdx >= 0 ? slides.find((s) => s.i === lastIdx) || { i: lastIdx, name: "", count: 0 } : null;
  const answered = quizzes.reduce((m, q) => Math.max(m, q.firstOk + q.firstWrong), 0);

  return (
    <Shell info={info}>
      <div className="grid grid-cols-3 gap-3">
        <Metric label="Learners" value={String(visitors)} />
        <Metric label="Reached the end" value={last ? `${last.count}` : "0"} sub={last ? `${pct(last.count, visitors)}%` : undefined} />
        <Metric label="Tried a check" value={String(answered)} sub={visitors ? `${pct(answered, visitors)}%` : undefined} />
      </div>

      <Section title="How far people get">
        {slides.length === 0 ? (
          <Empty />
        ) : (
          <ul className="space-y-1.5">
            {slides.map((s) => (
              <li key={s.i} className="grid grid-cols-[1.5rem_minmax(0,9rem)_minmax(0,1fr)_4.75rem] items-center gap-2 text-sm">
                <span className="text-right tabular-nums text-[var(--muted)]">{s.i + 1}</span>
                <span className="truncate">{s.name}</span>
                <span className="h-2.5 rounded-full bg-[var(--line)]">
                  <span className="block h-full rounded-full bg-[var(--accent)]" style={{ width: `${pct(s.count, visitors)}%` }} />
                </span>
                <span className="text-right tabular-nums">
                  {s.count} <span className="text-[var(--muted)]">· {pct(s.count, visitors)}%</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Checks">
        {quizzes.length === 0 ? (
          <Empty />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {quizzes.map((q) => {
              const tries = q.firstOk + q.firstWrong;
              const total = q.options.reduce((a, o) => a + o.picks, 0);
              return (
                <div key={q.id} className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4">
                  <div className="font-bold">{q.name}</div>
                  <div className="mt-1 text-sm text-[var(--muted)]">
                    Right on the first try: <span className="text-[var(--ink)]">{q.firstOk} of {tries}</span>
                    {tries ? ` (${pct(q.firstOk, tries)}%)` : ""} · Got there eventually: <span className="text-[var(--ink)]">{q.solvers}</span>
                  </div>
                  <ul className="mt-3 space-y-2">
                    {q.options.map((o) => (
                      <li key={o.o} className="text-sm">
                        <div className="flex justify-between gap-2">
                          <span>
                            {o.label}
                            {o.correct ? <span className="ml-1.5 font-semibold text-[#16A34A]">✓</span> : null}
                          </span>
                          <span className="tabular-nums text-[var(--muted)]">{o.picks}</span>
                        </div>
                        <div className="mt-1 h-2 rounded-full bg-[var(--line)]">
                          <div className="h-full rounded-full" style={{ width: `${pct(o.picks, total)}%`, background: o.correct ? "#16A34A" : "var(--muted)" }} />
                        </div>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-3 text-xs text-[var(--muted)]">Bars count every pick, including second tries.</p>
                </div>
              );
            })}
          </div>
        )}
      </Section>

      <Section title="Each learner">
        {learners.length === 0 ? (
          <Empty />
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-[var(--line)] bg-[var(--card)]">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[var(--muted)]">
                  <th className="px-4 py-2.5 font-semibold">Learner</th>
                  <th className="px-2 py-2.5 font-semibold">Got to</th>
                  {quizzes.map((q) => (
                    <th key={q.id} className="px-2 py-2.5 text-center font-semibold" title="First try">
                      {q.name.replace(/^Check:\s*/, "")}
                    </th>
                  ))}
                  <th className="px-4 py-2.5 text-right font-semibold">Last active</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {learners.map((l) => (
                  <tr key={l.v}>
                    <td className="px-4 py-2.5 font-mono text-xs text-[var(--muted)]">#{l.v.slice(0, 4)}</td>
                    <td className="px-2 py-2.5">
                      <span className="tabular-nums text-[var(--muted)]">{l.furthest + 1}</span> {slideName(l.furthest)}
                    </td>
                    {quizzes.map((q) => {
                      const f = q.firstBy[l.v];
                      return (
                        <td key={q.id} className="px-2 py-2.5 text-center">
                          {f === undefined ? <span className="text-[var(--muted)]">&ndash;</span> : Number(f) === 1 ? <span className="font-semibold text-[#16A34A]">&#10003;</span> : <span className="font-semibold text-[#D1453B]">&#10007;</span>}
                        </td>
                      );
                    })}
                    <td className="whitespace-nowrap px-4 py-2.5 text-right text-[var(--muted)]">{l.last ? ago(l.last) : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-2 text-xs text-[var(--muted)]">&#10003; and &#10007; are each learner&rsquo;s first try at a check.</p>
      </Section>

      <Section title="Recent answers">
        {log.length === 0 ? (
          <Empty />
        ) : (
          <ul className="divide-y divide-[var(--line)] rounded-2xl border border-[var(--line)] bg-[var(--card)]">
            {log.map((e, k) => (
              <li key={k} className="flex items-baseline gap-3 px-4 py-2.5 text-sm">
                <span className="w-20 shrink-0 text-[var(--muted)]">{ago(e.ts)}</span>
                <span className="w-14 shrink-0 font-mono text-xs text-[var(--muted)]">#{e.v.slice(0, 4)}</span>
                <span className="min-w-0">
                  {e.t === "view" ? (
                    <>Finished the lesson</>
                  ) : (
                    <>
                      {e.n}: &ldquo;{e.l}&rdquo;{" "}
                      <span className={e.ok ? "font-semibold text-[#16A34A]" : "text-[var(--muted)]"}>{e.ok ? "right" : "wrong"}</span>
                      {e.a && e.a > 1 ? <span className="text-[var(--muted)]"> (try {e.a})</span> : null}
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </Shell>
  );
}

function Shell({ info, children }: { info: LessonInfo; children: React.ReactNode }) {
  return (
    <main className="mx-auto max-w-3xl px-5 pb-24 pt-8 sm:px-8">
      <Link href="/stats" className="text-sm font-semibold text-[var(--muted)] hover:text-[var(--ink)]">
        &larr; All lessons
      </Link>
      <h1 className="mt-6 text-3xl font-extrabold tracking-tight">{info.title}</h1>
      <p className="mt-2 text-sm text-[var(--muted)]">
        Anonymous: each learner is a random id kept in their browser. Devices you&rsquo;ve opened the editor on aren&rsquo;t counted. Refresh for the latest.
      </p>
      <div className="mt-8 space-y-10">{children}</div>
    </main>
  );
}
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-3 text-xs font-bold uppercase tracking-widest text-[var(--muted)]">{title}</h2>
      {children}
    </section>
  );
}
function Metric({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4">
      <div className="text-xs text-[var(--muted)]">{label}</div>
      <div className="mt-1 text-2xl font-extrabold tabular-nums">
        {value}
        {sub ? <span className="ml-1.5 text-sm font-semibold text-[var(--muted)]">{sub}</span> : null}
      </div>
    </div>
  );
}
function Empty() {
  return <p className="text-sm text-[var(--muted)]">Nothing yet. Share the lesson and this fills in.</p>;
}
function Setup() {
  return (
    <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 text-sm leading-relaxed">
      <div className="font-bold">Connect a database to start recording</div>
      <ol className="mt-2 list-decimal space-y-1 pl-5">
        <li>In Vercel, open the website project, then Storage.</li>
        <li>Choose Create database, then Upstash for Redis, on the free plan.</li>
        <li>Connect it to this project for Production and Preview.</li>
        <li>Redeploy. Visits and quiz answers start showing up here.</li>
      </ol>
    </div>
  );
}
