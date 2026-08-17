"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ArrowRight, Check, Copy, Download, Loader2, TriangleAlert } from "lucide-react";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/utils";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

const KNOWN_TOOLS = [
  { id: "fetch_indian_stock_data", label: "Live Market Data", source: "indianapi.in" },
  { id: "get_analyst_recommendation", label: "Analyst Consensus", source: "indianapi.in" },
  { id: "run_lstm_price_prediction", label: "Forward Projection", source: "lstm-sim-v1" },
] as const;

const QUICK_SYMBOLS = ["RELIANCE", "TCS", "HDFCBANK", "INFY", "ICICIBANK", "SBIN", "ITC", "LT"];

type ToolStatus = "standby" | "running" | "done";
type RunStatus = "idle" | "running" | "done" | "error";

// The backend streams standard SSE ("event: ...\ndata: ...\n\n", CRLF line
// endings from sse-starlette) over a POST response body, so the browser's
// native EventSource (GET-only) can't be used. This reads the fetch body
// stream and parses SSE frames by hand instead.
export function AgentDashboard() {
  const [symbol, setSymbol] = useState("RELIANCE");
  const [runStatus, setRunStatus] = useState<RunStatus>("idle");
  const [toolStatus, setToolStatus] = useState<Record<string, ToolStatus>>(() =>
    Object.fromEntries(KNOWN_TOOLS.map((t) => [t.id, "standby" as ToolStatus]))
  );
  const [toolResults, setToolResults] = useState<Record<string, any>>({});
  const [report, setReport] = useState("");
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const handleEvent = useCallback((eventName: string, payload: any) => {
    switch (eventName) {
      case "on_tool_start":
        setToolStatus((prev) => ({ ...prev, [payload.tool]: "running" }));
        break;
      case "on_tool_end":
        setToolStatus((prev) => ({ ...prev, [payload.tool]: "done" }));
        setToolResults((prev) => ({ ...prev, [payload.tool]: payload.output }));
        break;
      case "on_chat_model_stream":
        setReport((prev) => prev + (payload.token ?? ""));
        break;
      case "on_agent_error":
        setRunStatus("error");
        setError(payload.error ?? "Agent error");
        break;
      default:
        break;
    }
  }, []);

  const runAgent = useCallback(async (symbolOverride?: string) => {
    const trimmed = (symbolOverride ?? symbol).trim();
    if (!trimmed) return;
    if (symbolOverride) setSymbol(symbolOverride);

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setRunStatus("running");
    setToolStatus(Object.fromEntries(KNOWN_TOOLS.map((t) => [t.id, "standby" as ToolStatus])));
    setToolResults({});
    setReport("");
    setError(null);

    try {
      const response = await fetch(`${API_URL}/api/v1/agent/stream`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symbol: trimmed.toUpperCase() }),
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        throw new Error(`Agent stream failed with status ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        // sse-starlette writes CRLF ("\r\n") line endings, so frames/lines
        // must split on that too — a bare "\n\n"/"\n" split never matches
        // inside "\r\n\r\n" and silently drops every event.
        buffer += decoder.decode(value, { stream: true });
        const frames = buffer.split(/\r\n\r\n|\n\n/);
        buffer = frames.pop() ?? "";

        for (const frame of frames) {
          let eventName = "message";
          let dataLine = "";

          for (const line of frame.split(/\r\n|\n/)) {
            if (line.startsWith("event:")) eventName = line.slice(6).trim();
            if (line.startsWith("data:")) dataLine += line.slice(5).trim();
          }

          if (!dataLine) continue;
          handleEvent(eventName, JSON.parse(dataLine));
        }
      }

      setRunStatus((prev) => (prev === "error" ? prev : "done"));
    } catch (err) {
      if ((err as Error).name === "AbortError") return;
      setRunStatus("error");
      setError(err instanceof Error ? err.message : "Unknown error");
    }
  }, [symbol, handleEvent]);

  const dateline = useMemo(
    () =>
      new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }),
    []
  );

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-6xl flex-col gap-8 px-6 py-10">
      {/* Masthead — the product's own name carries the weight, not a generic
          descriptor; a brass mark gives the brand a fixed anchor point. */}
      <header className="flex flex-col gap-6 border-b-2 border-primary/30 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="h-9 w-1.5 rounded-full bg-primary" aria-hidden />
          <div>
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Signally</h1>
            <p className="font-mono text-xs uppercase tracking-[0.15em] text-muted-foreground">
              Indian Equity Research Agent
            </p>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            runAgent();
          }}
          className="flex w-full gap-2 sm:w-auto"
        >
          <Input
            value={symbol}
            onChange={(e) => setSymbol(e.target.value)}
            placeholder="RELIANCE, TCS, INFY…"
            className="font-mono uppercase tracking-wide sm:w-56"
            aria-label="Stock symbol"
          />
          <button
            type="submit"
            disabled={runStatus === "running"}
            className={cn(
              "inline-flex shrink-0 items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors",
              "hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
            )}
          >
            {runStatus === "running" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ArrowRight className="h-4 w-4" />
            )}
            {runStatus === "running" ? "Running" : "Analyze"}
          </button>

          <ThemeToggle />
        </form>
      </header>

      <div className="-mt-4 flex flex-wrap items-center gap-2">
        <span className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
          Quick pick
        </span>
        {QUICK_SYMBOLS.map((sym) => (
          <button
            key={sym}
            type="button"
            onClick={() => runAgent(sym)}
            disabled={runStatus === "running"}
            className="rounded-full border border-border px-3 py-1 font-mono text-xs text-foreground/80 transition-colors hover:border-primary hover:text-primary disabled:cursor-not-allowed disabled:opacity-50"
          >
            {sym}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-[300px_1fr] md:items-start">
        {/* Status board — a fixed dark panel in both themes, like a real
            split-flap display. Each row flips between standby/running/done. */}
        <section
          aria-label="Agent status"
          className="rounded-lg border border-white/10 bg-board text-board-foreground shadow-lg shadow-black/20 md:sticky md:top-10"
        >
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
            <span className="font-mono text-xs font-medium uppercase tracking-[0.15em] text-board-muted">
              Agent Status
            </span>
            <RunStatusPill status={runStatus} />
          </div>

          <div className="divide-y divide-white/10">
            {KNOWN_TOOLS.map((tool) => (
              <FlapRow
                key={tool.id}
                toolId={tool.id}
                label={tool.label}
                source={tool.source}
                status={toolStatus[tool.id]}
                result={toolResults[tool.id]}
              />
            ))}
          </div>

          {error && (
            <div className="flex items-start gap-2 border-t border-white/10 px-4 py-3 text-sm text-bearish">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </section>

        {/* Report — a broadsheet market page, not a generic markdown card */}
        <section className="flex min-h-[32rem] flex-col rounded-lg border border-border bg-card">
          <div className="flex items-baseline justify-between border-b border-border px-6 py-4">
            <span className="font-mono text-xs font-medium uppercase tracking-[0.15em] text-muted-foreground">
              Research Report
            </span>
            <div className="flex items-center gap-3">
              {report && <ReportActions report={report} symbol={symbol} />}
              <span className="font-mono text-xs text-muted-foreground">{dateline}</span>
            </div>
          </div>

          {toolResults.run_lstm_price_prediction && (
            <VerdictStrip
              projection={toolResults.run_lstm_price_prediction}
              analyst={toolResults.get_analyst_recommendation}
            />
          )}

          {/* Grows with content instead of always reserving 36rem — a short
              report (or the empty/pending states) no longer leaves a huge
              dead zone below it; only a genuinely long report scrolls. */}
          <ScrollArea className="max-h-[36rem] flex-1 px-6 py-6">
            {report ? (
              <div className="report-prose prose prose-sm max-w-none dark:prose-invert">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{report}</ReactMarkdown>
              </div>
            ) : runStatus === "running" ? (
              <ReportPending />
            ) : (
              <ReportEmptyState />
            )}
          </ScrollArea>
        </section>
      </div>

      <ScrollToTop />
    </div>
  );
}

// At-a-glance verdict above the full report — the simulated projection and
// the real analyst consensus, side by side and never merged into one number,
// so the distinction PRODUCT.md commits to stays visible even at a glance.
function VerdictStrip({ projection, analyst }: { projection: any; analyst?: any }) {
  const label = projection?.sentiment_label as string | undefined;
  const tone = label === "bullish" ? "bullish" : label === "bearish" ? "bearish" : undefined;

  const meanValue = analyst?.recosBar?.meanValue;
  const analystTone =
    typeof meanValue === "number" ? (meanValue <= 2.2 ? "bullish" : meanValue >= 3.8 ? "bearish" : undefined) : undefined;
  const analystLabel = analyst?.analystView?.find(
    (r: any) => r.ratingValue === Math.round(meanValue ?? 0)
  )?.ratingName;

  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-border bg-muted/40 px-6 py-3">
      <VerdictBadge label="Simulated Signal" value={label ?? "—"} tone={tone} />
      {analystLabel && <VerdictBadge label="Analyst Consensus" value={analystLabel} tone={analystTone} />}
      {analyst?.riskMeter?.categoryName && (
        <VerdictBadge label="Risk" value={analyst.riskMeter.categoryName} />
      )}
    </div>
  );
}

function VerdictBadge({ label, value, tone }: { label: string; value: string; tone?: "bullish" | "bearish" }) {
  return (
    <div className="flex items-center gap-2">
      <span className="font-mono text-[10px] uppercase tracking-wide text-muted-foreground">{label}</span>
      <span
        className={cn(
          "rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize",
          tone === "bullish" && "bg-bullish/15 text-bullish",
          tone === "bearish" && "bg-bearish/15 text-bearish",
          !tone && "bg-muted text-foreground/80"
        )}
      >
        {value}
      </span>
    </div>
  );
}

function StockLogo({ name }: { name?: string }) {
  const initials =
    (name ?? "")
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join("")
      .toUpperCase() || "—";

  return (
    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/15 font-mono text-xs font-semibold text-primary">
      {initials}
    </div>
  );
}

function ScrollToTop() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > 480);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  if (!visible) return null;

  return (
    <button
      type="button"
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      aria-label="Scroll to top"
      className="fixed bottom-6 right-6 z-10 flex h-10 w-10 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-lg transition-colors hover:bg-muted"
    >
      <ArrowRight className="h-4 w-4 -rotate-90" />
    </button>
  );
}

function ReportActions({ report, symbol }: { report: string; symbol: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(report);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleDownload = () => {
    const blob = new Blob([report], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `signally-${symbol.toLowerCase()}-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        onClick={handleCopy}
        title="Copy report"
        className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        {copied ? <Check className="h-3.5 w-3.5 text-bullish" /> : <Copy className="h-3.5 w-3.5" />}
      </button>
      <button
        type="button"
        onClick={handleDownload}
        title="Download report"
        className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <Download className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

function RunStatusPill({ status }: { status: RunStatus }) {
  const config: Record<RunStatus, { label: string; className: string }> = {
    idle: { label: "Idle", className: "text-board-muted" },
    running: { label: "Live", className: "text-primary" },
    done: { label: "Complete", className: "text-bullish" },
    error: { label: "Failed", className: "text-bearish" },
  };
  const { label, className } = config[status];

  return (
    <span className={cn("flex items-center gap-1.5 font-mono text-xs font-medium uppercase tracking-wide", className)}>
      <span
        className={cn(
          "h-1.5 w-1.5 rounded-full bg-current",
          status === "running" && "animate-pulse-dot"
        )}
      />
      {label}
    </span>
  );
}

function FlapRow({
  toolId,
  label,
  source,
  status,
  result,
}: {
  toolId: string;
  label: string;
  source: string;
  status: ToolStatus;
  result: any;
}) {
  return (
    <div className="px-4 py-3.5">
      <div key={status} className="animate-flip-in flex items-center justify-between [perspective:600px]">
        <div className="flex flex-col">
          <span className="text-sm font-medium">{label}</span>
          <span className="font-mono text-[11px] text-board-muted">{source}</span>
        </div>

        {status === "standby" && (
          <span className="font-mono text-[11px] uppercase tracking-wide text-board-muted">Standby</span>
        )}
        {status === "running" && <Loader2 className="h-4 w-4 animate-spin text-primary" />}
        {status === "done" && <Check className="h-4 w-4 text-bullish" />}
      </div>

      {status === "done" && result && (
        <div className="mt-3 border-t border-white/10 pt-3">
          {toolId === "run_lstm_price_prediction" && <ProjectionDetail data={result} />}
          {toolId === "fetch_indian_stock_data" && <MarketDataDetail data={result} />}
          {toolId === "get_analyst_recommendation" && <AnalystDetail data={result} />}
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "bullish" | "bearish" }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="font-mono text-[10px] uppercase tracking-wide text-board-muted">{label}</span>
      <span
        className={cn(
          "font-mono text-sm tabular-nums",
          tone === "bullish" && "text-bullish",
          tone === "bearish" && "text-bearish"
        )}
      >
        {value}
      </span>
    </div>
  );
}

function ProjectionDetail({ data }: { data: Record<string, any> }) {
  const bullish = typeof data.sentiment_score === "number" && data.sentiment_score > 0.2;
  const bearish = typeof data.sentiment_score === "number" && data.sentiment_score < -0.2;
  const tone = bullish ? "bullish" : bearish ? "bearish" : undefined;

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3">
        <Stat label="Sentiment" value={String(data.sentiment_label ?? "—")} tone={tone} />
        <Stat label="Score" value={String(data.sentiment_score ?? "—")} tone={tone} />
        <Stat
          label={`${data.forward_horizon_days ?? "—"}D Projection`}
          value={
            typeof data.projected_change_pct === "number"
              ? `${data.projected_change_pct > 0 ? "+" : ""}${data.projected_change_pct}%`
              : "—"
          }
          tone={tone}
        />
        <Stat
          label="Confidence"
          value={typeof data.confidence === "number" ? `${Math.round(data.confidence * 100)}%` : "—"}
        />
      </div>
      <p className="font-mono text-[10px] leading-relaxed text-board-muted">
        {data.disclaimer ?? "Simulated projection — not financial advice."}
      </p>
    </div>
  );
}

function MarketDataDetail({ data }: { data: Record<string, any> }) {
  if (data?.error) {
    return (
      <div className="flex items-start gap-2 text-sm text-bearish">
        <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
        <div className="flex flex-col gap-0.5">
          <span>{data.error}</span>
          {data.detail && <span className="font-mono text-[10px] text-board-muted">{data.detail}</span>}
        </div>
      </div>
    );
  }

  const change = parseFloat(data.percentChange);
  const tone = Number.isFinite(change) ? (change > 0 ? "bullish" : change < 0 ? "bearish" : undefined) : undefined;
  const nsePrice = data.currentPrice?.NSE ?? data.currentPrice?.BSE;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <StockLogo name={data.companyName} />
        <div className="flex flex-col gap-0.5">
          <span className="text-sm font-medium">{data.companyName ?? "—"}</span>
          {data.industry && (
            <span className="font-mono text-[11px] text-board-muted">{data.industry}</span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Stat label="NSE Price" value={nsePrice ? `₹${nsePrice}` : "—"} />
        <Stat
          label="Day Change"
          value={Number.isFinite(change) ? `${change > 0 ? "+" : ""}${change}%` : "—"}
          tone={tone}
        />
        <Stat label="52W High" value={data.yearHigh ? `₹${data.yearHigh}` : "—"} />
        <Stat label="52W Low" value={data.yearLow ? `₹${data.yearLow}` : "—"} />
      </div>

      {Array.isArray(data.stockTechnicalData) && data.stockTechnicalData.length > 1 && (
        <MovingAverageChart points={data.stockTechnicalData} tone={tone} />
      )}

      <RawJsonDetails data={data} />
    </div>
  );
}

// Real data, honestly labeled: these are moving-average windows as of today
// (5D MA … 300D MA), not a historical price timeline — plotting short-to-long
// window still reveals real momentum (short MAs above long MAs = uptrend),
// the same signal a "golden cross" chart shows, just not a day-by-day series.
function MovingAverageChart({
  points,
  tone,
}: {
  points: { days: number; bsePrice?: string; nsePrice?: string }[];
  tone?: "bullish" | "bearish";
}) {
  const series = points
    .map((p) => ({ days: p.days, price: parseFloat(p.nsePrice ?? p.bsePrice ?? "") }))
    .filter((p) => Number.isFinite(p.price))
    .sort((a, b) => a.days - b.days);

  if (series.length < 2) return null;

  const width = 280;
  const height = 64;
  const padY = 8;
  const prices = series.map((p) => p.price);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const range = max - min || 1;

  const coords = series.map((p, i) => {
    const x = (i / (series.length - 1)) * width;
    const y = height - padY - ((p.price - min) / range) * (height - padY * 2);
    return { x, y };
  });

  const linePath = coords.map((c, i) => `${i === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
  const areaPath = `${linePath} L${width},${height} L0,${height} Z`;
  const strokeColor = tone === "bearish" ? "hsl(var(--bearish))" : "hsl(var(--primary))";

  return (
    <div className="flex flex-col gap-1.5">
      <span className="font-mono text-[10px] uppercase tracking-wide text-board-muted">
        Moving Averages (NSE)
      </span>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full" preserveAspectRatio="none" aria-hidden>
        <path d={areaPath} fill={strokeColor} opacity={0.12} />
        <path d={linePath} fill="none" stroke={strokeColor} strokeWidth={1.5} />
        {coords.map((c, i) => (
          <circle key={i} cx={c.x} cy={c.y} r={2} fill={strokeColor} />
        ))}
      </svg>
      <div className="flex justify-between font-mono text-[9px] text-board-muted">
        {series.map((p) => (
          <span key={p.days}>{p.days}D</span>
        ))}
      </div>
    </div>
  );
}

function AnalystDetail({ data }: { data: Record<string, any> }) {
  if (data?.error) {
    return (
      <div className="flex items-start gap-2 text-sm text-bearish">
        <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
        <div className="flex flex-col gap-0.5">
          <span>{data.error}</span>
          {data.detail && <span className="font-mono text-[10px] text-board-muted">{data.detail}</span>}
        </div>
      </div>
    );
  }

  const ratings: any[] = Array.isArray(data.analystView) ? data.analystView : [];
  const totalAnalysts = ratings.reduce((sum, r) => sum + (parseInt(r.numberOfAnalystsLatest, 10) || 0), 0);

  return (
    <div className="flex flex-col gap-3">
      {data.riskMeter && (
        <Stat label="Risk" value={data.riskMeter.categoryName ?? "—"} />
      )}

      {ratings.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <span className="font-mono text-[10px] uppercase tracking-wide text-board-muted">
            Analyst Consensus{totalAnalysts ? ` — ${totalAnalysts} analysts` : ""}
          </span>
          <div className="flex h-2 overflow-hidden rounded-full bg-white/5">
            {ratings.map((r) => {
              const count = parseInt(r.numberOfAnalystsLatest, 10) || 0;
              if (!count || !totalAnalysts) return null;
              return (
                <div
                  key={r.ratingName}
                  style={{ width: `${(count / totalAnalysts) * 100}%`, backgroundColor: r.colorCode }}
                  title={`${r.ratingName}: ${count}`}
                />
              );
            })}
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1">
            {ratings.map((r) => {
              const count = parseInt(r.numberOfAnalystsLatest, 10) || 0;
              if (!count) return null;
              return (
                <span key={r.ratingName} className="flex items-center gap-1.5 font-mono text-[10px] text-board-muted">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: r.colorCode }} />
                  {r.ratingName} · {count}
                </span>
              );
            })}
          </div>
        </div>
      )}

      {Array.isArray(data.recentNews) && data.recentNews.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <span className="font-mono text-[10px] uppercase tracking-wide text-board-muted">Recent News</span>
          <ul className="flex flex-col gap-1.5">
            {data.recentNews.slice(0, 3).map((item: any, i: number) => (
              <li key={i} className="text-xs leading-snug text-board-foreground/90">
                {item.headline}
              </li>
            ))}
          </ul>
        </div>
      )}

      <RawJsonDetails data={data} />
    </div>
  );
}

function RawJsonDetails({ data }: { data: unknown }) {
  return (
    <details className="group">
      <summary className="cursor-pointer font-mono text-[10px] uppercase tracking-wide text-board-muted hover:text-board-foreground">
        View raw response
      </summary>
      <pre className="mt-2 max-h-48 overflow-auto rounded bg-black/30 p-2 font-mono text-[10px] leading-relaxed text-board-muted">
        {JSON.stringify(data, null, 2)}
      </pre>
    </details>
  );
}

const REPORT_PREVIEW_SECTIONS = [
  "Overview",
  "Live Market Data",
  "Analyst Consensus",
  "Simulated Projection",
  "Recommendation Summary",
];

function ReportEmptyState() {
  return (
    <div className="flex flex-col gap-8 py-6">
      <div className="text-center">
        <p className="text-lg font-medium text-foreground/80">Enter a symbol to begin</p>
        <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
          Signally fetches live fundamentals from indianapi.in and runs a clearly-labeled
          simulated forward projection, streaming both as they happen.
        </p>
      </div>

      {/* Preview of what a finished report actually contains — fills the
          idle state with real information instead of empty space. */}
      <div className="mx-auto flex w-full max-w-sm flex-col gap-3 opacity-60">
        {REPORT_PREVIEW_SECTIONS.map((section) => (
          <div key={section} className="flex flex-col gap-1.5">
            <span className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
              {section}
            </span>
            <div className="h-2 w-full rounded-full bg-muted" />
            <div className="h-2 w-2/3 rounded-full bg-muted" />
          </div>
        ))}
      </div>
    </div>
  );
}

function ReportPending() {
  return (
    <div className="flex flex-col gap-3 py-4">
      <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-wide text-muted-foreground">
        <span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-primary" />
        Compiling report — local inference, typically 30–90s
      </div>
      <div className="space-y-2.5">
        {[100, 92, 96, 60].map((w, i) => (
          <div
            key={i}
            className="h-3 animate-pulse rounded bg-muted"
            style={{ width: `${w}%`, animationDelay: `${i * 120}ms` }}
          />
        ))}
      </div>
    </div>
  );
}
