import Link from "next/link";
import { ArrowRight } from "lucide-react";

// This landing page deliberately runs its own dark/signal-green world,
// distinct from the dashboard's brass/departure-board palette — a Persuade
// surface (sell the idea) sitting in front of an Operate surface (do the
// task). See DESIGN.md for why the two don't share tokens.
export default function LandingPage() {
  return (
    <main className="relative min-h-screen overflow-hidden bg-[#050706] text-[#e8f2ec]">
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-0 h-[36rem] w-[60rem] -translate-x-1/2 rounded-full opacity-30 blur-[100px]"
        style={{ background: "radial-gradient(circle, #1fae74 0%, transparent 70%)" }}
      />

      <div className="relative mx-auto flex min-h-screen w-full max-w-4xl flex-col justify-center px-6 py-24">
        <h1 className="text-5xl font-bold leading-[1.05] tracking-tight sm:text-6xl">
          Don&apos;t trust the answer.
          <br />
          <span className="text-[#22c78a]">Watch it get there.</span>
        </h1>

        <p className="mt-6 max-w-xl text-lg leading-relaxed text-[#a8bdb2]">
          Signally streams a live agent&apos;s actual tool calls — real market data, real analyst
          consensus, a clearly-labeled simulated projection — before it ever writes a word of the
          report.
        </p>

        <Link
          href="/dashboard"
          // Prefetch off: a confirmed Next.js 14.2.35 bug (`location.origin`
          // referenced unguarded in the framework's own layout-router.js)
          // 500s on the background prefetch for this route. Real navigation
          // on click is unaffected — this only turns off the eager fetch.
          prefetch={false}
          className="group mt-9 inline-flex w-fit items-center gap-2 rounded-md bg-[#22c78a] px-5 py-3 text-sm font-semibold text-[#04140c] transition-colors hover:bg-[#3ddba0]"
        >
          Run the agent
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </Link>
      </div>

      <p className="relative pb-8 text-center font-mono text-[11px] uppercase tracking-[0.2em] text-[#4f6b5e]">
        Signally — Indian Equity Research Agent
      </p>
    </main>
  );
}
