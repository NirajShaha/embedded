"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import {
  CheckCircle2,
  FlaskConical,
  Loader2,
  Maximize2,
  Pause,
  Play,
  Plug,
  Square,
  Terminal,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { listTestCases } from "@/lib/api";
import type { ExecutionCase, ExecutionRun } from "@/lib/execution";
import {
  DEFAULT_VECTOR_CONFIG,
  entryForRunCase,
  getTestManifest,
  pauseCase,
  resumeCase,
  startCase,
  startTrace,
  stopCase,
  stopTrace,
  testConnection,
  type ManifestEntry,
  type VectorConfig,
} from "@/lib/script-run";
import { useScriptStream, type FeedLine } from "@/hooks/use-script-stream";
import { useDummyStream } from "@/hooks/use-dummy-stream";
import { LiveFeedPanel } from "@/components/execution/live-feed-panel";

type SectionKind = "cases" | "feed" | "terminal";

interface ScriptRunDashboardProps {
  projectId: number;
  runId: number;
  initialCases: ExecutionCase[];
  initialRun: ExecutionRun;
  className?: string;
}

function LabeledInput({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
}: {
  label: string;
  value: string | number;
  onChange: (value: string) => void;
  type?: string;
  placeholder?: string;
}) {
  return (
    <div className="flex flex-col gap-0.5">
      <Label className="text-[10px] text-muted-foreground">{label}</Label>
      <Input
        type={type}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className="h-7"
      />
    </div>
  );
}

function ToggleField({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="size-4 rounded border-border accent-primary"
      />
      {label}
    </label>
  );
}

function MaximizeButton({
  onClick,
  label,
}: {
  onClick: () => void;
  label: string;
}) {
  return (
    <Button
      type="button"
      size="icon-xs"
      variant="ghost"
      className="text-muted-foreground hover:text-foreground"
      onClick={onClick}
      aria-label={`Maximize ${label}`}
      title="Maximize"
    >
      <Maximize2 className="size-3.5" />
    </Button>
  );
}

/** A card section with a title, optional header extras, and a maximize button. */
function Section({
  title,
  icon: Icon,
  onMaximize,
  headerExtra,
  children,
  className,
  bodyClassName,
}: {
  title: string;
  icon?: React.ElementType;
  onMaximize?: () => void;
  headerExtra?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <Card className={cn("flex min-h-0 flex-col gap-0 overflow-hidden py-0", className)}>
      <CardHeader className="flex shrink-0 flex-row items-center justify-between gap-2 border-b border-border/60 px-3 pt-2 [.border-b]:pb-2.5">
        <CardTitle className="flex items-center gap-2 text-[13px]">
          {Icon ? <Icon className="size-3.5 text-muted-foreground" /> : null}
          {title}
        </CardTitle>
        <div className="flex items-center gap-1.5">
          {headerExtra}
          {onMaximize ? (
            <MaximizeButton onClick={onMaximize} label={title} />
          ) : null}
        </div>
      </CardHeader>
      <CardContent className={cn("min-h-0 flex-1 overflow-hidden p-3", bodyClassName)}>
        {children}
      </CardContent>
    </Card>
  );
}

/** The scrolling text body shared by the inline terminal and its maximized view. */
function TerminalBody({
  lines,
  empty,
  renderLine,
  scrollable,
}: {
  lines: FeedLine[];
  empty: string;
  renderLine?: (line: FeedLine) => React.ReactNode;
  scrollable?: boolean;
}) {
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const [pinned, setPinned] = React.useState(true);
  const [moreAbove, setMoreAbove] = React.useState(false);
  const [moreBelow, setMoreBelow] = React.useState(false);

  const updateFades = React.useCallback(() => {
    const node = scrollRef.current;
    if (!node) return;
    setMoreAbove(node.scrollTop > 8);
    setMoreBelow(node.scrollHeight - node.scrollTop - node.clientHeight > 8);
  }, []);

  React.useEffect(() => {
    if (!pinned) return;
    const node = scrollRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [lines, pinned]);

  React.useEffect(() => {
    updateFades();
  });

  const onScroll = () => {
    const node = scrollRef.current;
    if (!node) return;
    setPinned(
      node.scrollHeight - node.scrollTop - node.clientHeight < 48,
    );
    updateFades();
  };

  return (
    <div className="relative h-full">
      <div
        ref={scrollRef}
        onScroll={onScroll}
        className={cn(
          "h-full bg-[oklch(0.16_0.01_250)] p-3 font-mono text-[11px] leading-relaxed text-[oklch(0.9_0.02_150)] scrollbar-none [&::-webkit-scrollbar]:hidden",
          scrollable ? "overflow-auto" : "overflow-hidden",
        )}
      >
        {lines.length === 0 ? (
          <span className="text-muted-foreground/70">{empty}</span>
        ) : (
          lines.map((line) => (
            <div key={line.id} className="whitespace-pre-wrap wrap-break-word">
              {renderLine ? renderLine(line) : line.line}
            </div>
          ))
        )}
      </div>
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-x-0 top-0 h-10 bg-linear-to-b from-[oklch(0.16_0.01_250)] to-transparent transition-opacity duration-200",
          moreAbove ? "opacity-100" : "opacity-0",
        )}
      />
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-linear-to-t from-[oklch(0.16_0.01_250)] to-transparent transition-opacity duration-200",
          moreBelow ? "opacity-100" : "opacity-0",
        )}
      />
      {!pinned && lines.length > 0 && (
        <Button
          type="button"
          size="xs"
          className="absolute bottom-2 right-2 gap-1 shadow hover:bg-primary bg-primary/80"
          onClick={() => setPinned(true)}
        >
          Latest
        </Button>
      )}
    </div>
  );
}

function TerminalPanel({
  title,
  icon: Icon,
  lines,
  empty,
  renderLine,
  className,
  statusDot,
  onMaximize,
}: {
  title: string;
  icon: React.ElementType;
  lines: FeedLine[];
  empty: string;
  renderLine?: (line: FeedLine) => React.ReactNode;
  className?: string;
  statusDot?: React.ReactNode;
  onMaximize: () => void;
}) {
  return (
    <Card className={cn("flex min-h-0 flex-col gap-0 overflow-hidden py-0", className)}>
      <CardHeader className="flex shrink-0 flex-row items-center justify-between gap-2 border-b border-border/60 px-3 pt-2">
        <CardTitle className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
          <Icon className="size-3.5" />
          {title}
          <span className="text-muted-foreground/50">· {lines.length}</span>
        </CardTitle>
        <div className="flex items-center gap-1.5">
          {statusDot}
          <MaximizeButton onClick={onMaximize} label={title} />
        </div>
      </CardHeader>
      <CardContent className="min-h-0 flex-1 overflow-hidden p-0">
        <TerminalBody
          lines={lines}
          empty={empty}
          renderLine={renderLine}
          scrollable
        />
      </CardContent>
    </Card>
  );
}

/** Scroll container that fades its content into the card background while more remains below. */
function ScrollFadeArea({
  className,
  scrollClassName,
  children,
}: {
  className?: string;
  scrollClassName?: string;
  children: React.ReactNode;
}) {
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const [moreBelow, setMoreBelow] = React.useState(false);

  const update = React.useCallback(() => {
    const node = scrollRef.current;
    if (!node) return;
    setMoreBelow(node.scrollHeight - node.scrollTop - node.clientHeight > 8);
  }, []);

  React.useEffect(() => {
    update();
  });

  React.useEffect(() => {
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [update]);

  return (
    <div className={cn("relative flex min-h-0 flex-col", className)}>
      <div
        ref={scrollRef}
        onScroll={update}
        className={cn("min-h-0 flex-1 overflow-y-auto", scrollClassName)}
      >
        {children}
      </div>
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-x-px bottom-px h-10 rounded-b-lg bg-linear-to-t from-card to-transparent transition-opacity duration-200",
          moreBelow ? "opacity-100" : "opacity-0",
        )}
      />
    </div>
  );
}

export function ScriptRunDashboard({
  projectId,
  runId,
  initialCases,
  initialRun,
  className,
}: ScriptRunDashboardProps) {
  const stream = useScriptStream(runId);
  const cases = stream.cases.length > 0 ? stream.cases : initialCases;
  const [dummyMode, setDummyMode] = React.useState(false);
  const dummyCaseId = cases[0]?.id ?? null;
  const dummy = useDummyStream(dummyMode, dummyCaseId);

  const feed = dummy.hasData ? dummy.feed : stream.feed;
  const terminal = dummy.hasData ? dummy.terminal : stream.terminal;
  const connected = dummyMode ? true : stream.connected;
  const traceState = dummyMode ? ("running" as const) : stream.traceState;
  const showingFrozenDummy = !dummyMode && dummy.hasData;

  // Manifest (Option A): per-test extra params + order/recon badges.
  const { data: manifest } = useQuery({
    queryKey: ["test-manifest"],
    queryFn: getTestManifest,
    staleTime: 60_000,
  });
  const entries = manifest?.entries ?? [];
  const [extraParams, setExtraParams] = React.useState<Record<string, string>>({});
  const [warnings, setWarnings] = React.useState<Record<number, string>>({});

  const orderedCases = React.useMemo(() => {
    const rank = (c: ExecutionCase) =>
      entryForRunCase(entries, c.test_case_id, c.test_case_name)?.order ?? 999;
    return [...cases].sort((a, b) => rank(a) - rank(b));
  }, [cases, entries]);
  const [config, setConfig] = React.useState<VectorConfig>(DEFAULT_VECTOR_CONFIG);
  const [manualMessage, setManualMessage] = React.useState("");
  const [sourceId, setSourceId] = React.useState("");
  const [destinationId, setDestinationId] = React.useState("");
  const [selected, setSelected] = React.useState<Set<number>>(new Set());
  const [busy, setBusy] = React.useState<string | null>(null);
  const [connResult, setConnResult] = React.useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [maximized, setMaximized] = React.useState<SectionKind | null>(null);

  const patch = (changes: Partial<VectorConfig>) =>
    setConfig((prev) => ({ ...prev, ...changes }));

  // Map each test case to its category so we can group into tabs.
  const { data: catalog } = useQuery({
    queryKey: ["test-cases", projectId, "all"],
    queryFn: () => listTestCases(undefined, undefined, projectId),
  });

  const categoryByTestCase = React.useMemo(() => {
    const map = new Map<number, string>();
    for (const testCase of catalog ?? []) {
      map.set(testCase.id, testCase.category?.name ?? "Uncategorized");
    }
    return map;
  }, [catalog]);

  const categories = React.useMemo(() => {
    const set = new Set<string>();
    for (const runCase of cases) {
      set.add(categoryByTestCase.get(runCase.test_case_id) ?? "Uncategorized");
    }
    return Array.from(set);
  }, [cases, categoryByTestCase]);

  const [activeCategory, setActiveCategory] = React.useState<string | null>(null);
  const effectiveCategory =
    activeCategory ?? (categories.length > 0 ? categories[0] : null);

  const visibleCases = cases.filter(
    (runCase) =>
      (categoryByTestCase.get(runCase.test_case_id) ?? "Uncategorized") ===
      effectiveCategory,
  );

  const traceRunning = traceState === "running";
  const traceActive = traceState === "running" || traceState === "paused";

  const onToggleDummy = () => {
    setDummyMode((prev) => {
      if (prev) toast.info("Dummy stopped — data kept on screen");
      else toast.info("Dummy mode on — simulated live feed");
      return !prev;
    });
  };

  async function guard<T>(key: string, fn: () => Promise<T>): Promise<T | null> {
    setBusy(key);
    try {
      return await fn();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Action failed");
      return null;
    } finally {
      setBusy(null);
    }
  }

  const onTestConnection = () => {
    if (dummyMode) {
      setConnResult({ ok: true, message: "Dummy connection OK" });
      toast.success("Dummy connection OK");
      return;
    }
    return guard("test-conn", async () => {
      const result = await testConnection(runId, config);
      setConnResult(result);
      if (result.ok) toast.success("Connection OK");
      else toast.error("Connection failed");
    });
  };

  const onStartTrace = () => {
    if (dummyMode) {
      toast.info("Dummy mode is driving the trace — stop dummy to use hardware");
      return;
    }
    return guard("trace-start", async () => {
      await startTrace(runId, config);
      toast.info("Trace window started");
    });
  };

  const onStopTrace = () => {
    if (dummyMode) {
      toast.info("Dummy mode is driving the trace — stop dummy first");
      return;
    }
    return guard("trace-stop", async () => {
      await stopTrace(runId);
      toast.info("Trace window stopped");
    });
  };

  const toggleSelected = (caseId: number) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(caseId)) next.delete(caseId);
      else next.add(caseId);
      return next;
    });

  const onStartCase = (runCase: ExecutionCase, entry?: ManifestEntry) => {
    if (dummyMode) {
      toast.info("Dummy mode is simulating this case — stop dummy to run hardware");
      return;
    }
    return guard(`case-${runCase.id}`, async () => {
      const params: Record<string, string> = {};
      for (const p of entry?.params ?? []) {
        const v = (extraParams[`${runCase.id}:${p.key}`] ?? "").trim();
        if (v) params[p.key] = v;
      }
      const result = await startCase(runId, runCase.id, {
        config,
        sourceId,
        destinationId,
        manualMessage,
        extraParams: params,
      });
      if (result.dependency_warning) {
        setWarnings((prev) => ({ ...prev, [runCase.id]: result.dependency_warning! }));
        toast.warning("Recon step pending — running anyway (manual mode)");
      }
      toast.success(`Started: ${runCase.test_case_name ?? `case ${runCase.id}`}`);
    });
  };

  const onPauseCase = (runCase: ExecutionCase) => {
    if (dummyMode) {
      toast.info("Dummy mode is simulating — stop dummy to control hardware");
      return;
    }
    return guard(`case-${runCase.id}`, async () => {
      await pauseCase(runId, runCase.id);
    });
  };

  const onResumeCase = (runCase: ExecutionCase) => {
    if (dummyMode) {
      toast.info("Dummy mode is simulating — stop dummy to control hardware");
      return;
    }
    return guard(`case-${runCase.id}`, async () => {
      await resumeCase(runId, runCase.id);
    });
  };

  const onStopCase = (runCase: ExecutionCase) => {
    if (dummyMode) {
      toast.info("Dummy mode is simulating — stop dummy to control hardware");
      return;
    }
    return guard(`case-${runCase.id}-stop`, async () => {
      await stopCase(runId, runCase.id);
    });
  };

  const caseLabel = (caseId: number | null) => {
    if (caseId === null) return null;
    const found = cases.find((c) => c.id === caseId);
    return found?.test_case_name ?? `Case ${caseId}`;
  };

  void initialRun;

  const traceDot = (
    <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
      <span
        className={cn(
          "size-2 rounded-full",
          traceRunning
            ? "bg-emerald-500"
            : traceState === "paused"
              ? "bg-amber-500"
              : "bg-muted-foreground/40",
        )}
      />
      Trace {dummyMode ? "dummy" : showingFrozenDummy ? "dummy (kept)" : (traceState ?? "idle")}
    </span>
  );

  const liveDot = (
    <span
      className={cn(
        "flex items-center gap-1 text-[11px]",
        connected ? "text-emerald-600" : "text-muted-foreground",
      )}
    >
      <span
        className={cn(
          "size-1.5 rounded-full",
          connected ? "bg-emerald-500" : "bg-muted-foreground/40",
        )}
      />
      {dummyMode ? "dummy" : showingFrozenDummy ? "dummy (kept)" : connected ? "live" : "offline"}
    </span>
  );

  // ---- Reusable section bodies (rendered inline AND in the maximized dialog) ----

  const configBody = (
    <div className="flex flex-col gap-2.5">
      <div className="grid grid-cols-3 gap-2">
        <LabeledInput
          label="Interface"
          value={config.interface}
          onChange={(v) => patch({ interface: v })}
        />
        <LabeledInput
          label="Channel"
          type="number"
          value={config.channel}
          onChange={(v) => patch({ channel: Number(v) || 0 })}
        />
        <LabeledInput
          label="App name"
          value={config.app_name}
          onChange={(v) => patch({ app_name: v })}
        />
        <LabeledInput
          label="Bitrate"
          type="number"
          value={config.bitrate}
          onChange={(v) => patch({ bitrate: Number(v) || 0 })}
        />
        <LabeledInput
          label="Data bitrate"
          type="number"
          value={config.dbitrate}
          onChange={(v) => patch({ dbitrate: Number(v) || 0 })}
        />
        <div className="flex flex-col justify-center gap-1">
          <ToggleField
            label="FD"
            checked={config.fd}
            onChange={(v) => patch({ fd: v })}
          />
          <ToggleField
            label="Recv own"
            checked={config.receive_own_messages}
            onChange={(v) => patch({ receive_own_messages: v })}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-2.5">
        <Button
          size="xs"
          onClick={onToggleDummy}
          variant={dummyMode ? "secondary" : "outline"}
          className="gap-1"
        >
          <FlaskConical className="size-3" />
          {dummyMode ? "Stop dummy" : "Dummy"}
        </Button>
        <Button
          size="xs"
          onClick={onStartTrace}
          disabled={busy !== null || traceRunning || dummyMode}
          className="gap-1"
        >
          {busy === "trace-start" ? (
            <Loader2 className="size-3 animate-spin" />
          ) : (
            <Play className="size-3" />
          )}
          Start trace
        </Button>
        <Button
          size="xs"
          variant="outline"
          onClick={onStopTrace}
          disabled={busy !== null || !traceActive}
          className="gap-1"
        >
          <Square className="size-3" />
          Stop
        </Button>
        <Button
          size="xs"
          variant="outline"
          onClick={onTestConnection}
          disabled={busy !== null}
          className="gap-1"
        >
          {busy === "test-conn" ? (
            <Loader2 className="size-3 animate-spin" />
          ) : (
            <Plug className="size-3" />
          )}
          Test
        </Button>
        {connResult && (
          <span
            className={cn(
              "flex items-center gap-1 truncate text-xs",
              connResult.ok ? "text-emerald-600" : "text-destructive",
            )}
            title={connResult.message}
          >
            {connResult.ok ? (
              <CheckCircle2 className="size-3.5 shrink-0" />
            ) : (
              <XCircle className="size-3.5 shrink-0" />
            )}
            <span className="truncate">
              {connResult.ok ? "Connected" : "Failed"}
            </span>
          </span>
        )}
      </div>
    </div>
  );

  const messageBody = (
    <div className="flex gap-2">
      <div className="col-span-1 flex flex-col gap-0.5">
        <Label className="text-[10px] text-muted-foreground">Message to send</Label>
        <Input
          value={manualMessage}
          onChange={(event) => setManualMessage(event.target.value)}
          placeholder="02 10 03 00"
          className="h-7 font-mono text-xs"
        />
      </div>
      <LabeledInput
        label="Source ID"
        value={sourceId}
        onChange={setSourceId}
        placeholder="0x400"
      />
      <LabeledInput
        label="Destination ID"
        value={destinationId}
        onChange={setDestinationId}
        placeholder="0x500"
      />
    </div>
  );

  const renderCases = (scrollable: boolean) => (
    <div className="flex h-full min-h-0 flex-col gap-1.5">
      {categories.length > 0 && (
        <div className="flex shrink-0 flex-wrap gap-1.5">
          {categories.map((category) => (
            <button
              key={category}
              type="button"
              onClick={() => setActiveCategory(category)}
              className={cn(
                "rounded-md border px-1.5 py-0.5 text-xs font-medium transition-colors",
                effectiveCategory === category
                  ? "border-primary/40 bg-primary/10 text-foreground"
                  : "border-border bg-background text-muted-foreground hover:bg-muted",
              )}
            >
              {category}
            </button>
          ))}
        </div>
      )}

      <ScrollFadeArea
        className={cn("flex-1", scrollable ? "" : "max-h-38 xl:max-h-none")}
        scrollClassName="flex flex-col gap-2 pr-1 [scrollbar-color:var(--border)_transparent] rounded-lg border border-border/60 bg-card p-2 scrollbar-thin"
      >
        {visibleCases.length === 0 ? (
          <p className="py-4 text-center text-xs text-muted-foreground">
            No test cases in this category.
          </p>
        ) : (
          [...visibleCases]
            .sort(
              (a, b) =>
                (entryForRunCase(entries, a.test_case_id, a.test_case_name)?.order ?? 999) -
                (entryForRunCase(entries, b.test_case_id, b.test_case_name)?.order ?? 999),
            )
            .map((runCase) => {
            const entry = entryForRunCase(entries, runCase.test_case_id, runCase.test_case_name);
            const realProc = stream.caseStates[runCase.id];
            const proc =
              dummyMode && runCase.id === dummyCaseId
                ? { state: "running" as const, exitCode: null }
                : realProc;
            const isRunning = proc?.state === "running";
            const isPaused = proc?.state === "paused";
            const isActive = isRunning || isPaused;
            const isChecked = selected.has(runCase.id);
            const rowBusy =
              busy === `case-${runCase.id}` ||
              busy === `case-${runCase.id}-stop`;

            return (
              <div
                key={runCase.id}
                className="flex shrink-0 flex-col gap-1.5 rounded-md border border-border/40 p-2"
              >
                <div className="flex shrink-0 items-center gap-2">
                <input
                  type="checkbox"
                  checked={isChecked}
                  onChange={() => toggleSelected(runCase.id)}
                  className="size-4 shrink-0 rounded border-border accent-primary"
                  aria-label={`Select ${runCase.test_case_name}`}
                />
                <p className="w-36 shrink-0 truncate text-xs font-medium">
                  {runCase.test_case_name ?? `Case ${runCase.id}`}
                </p>
                {entry && (
                  <span className="flex shrink-0 items-center gap-1">
                    <Badge
                      variant="outline"
                      className="h-4 px-1 text-[10px]"
                      title={`${entry.folder}/${entry.script}`}
                    >
                      #{entry.order}
                    </Badge>
                    {entry.phase === "recon" && (
                      <Badge className="h-4 bg-amber-500/15 px-1 text-[10px] font-normal text-amber-600">
                        recon
                      </Badge>
                    )}
                  </span>
                )}
                <StatusBadge status={runCase.status} proc={proc?.state} />

                <div className="ml-auto flex shrink-0 items-center gap-1">
                  {isRunning ? (
                    <Button
                      size="icon-xs"
                      variant="outline"
                      onClick={() => onPauseCase(runCase)}
                      disabled={rowBusy}
                      aria-label="Pause"
                    >
                      <Pause className="size-3" />
                    </Button>
                  ) : (
                    <Button
                      size="icon-xs"
                      onClick={() =>
                        isPaused ? onResumeCase(runCase) : onStartCase(runCase, entry)
                      }
                      disabled={rowBusy || (!isActive && !isChecked)}
                      aria-label={isPaused ? "Resume" : "Start"}
                    >
                      {rowBusy && !isActive ? (
                        <Loader2 className="size-3 animate-spin" />
                      ) : (
                        <Play className="size-3" />
                      )}
                    </Button>
                  )}
                  <Button
                    size="icon-xs"
                    variant="outline"
                    onClick={() => onStopCase(runCase)}
                    disabled={rowBusy || !isActive}
                    aria-label="Stop"
                  >
                    <Square className="size-3" />
                  </Button>
                </div>
                </div>
                {warnings[runCase.id] && (
                  <p className="text-[11px] text-amber-600">{warnings[runCase.id]}</p>
                )}
                {entry && entry.params.length > 0 && (
                  <div className="grid grid-cols-2 gap-1.5 border-t border-border/40 pt-1.5">
                    {entry.params.map((p) => (
                      <LabeledInput
                        key={p.key}
                        label={p.label}
                        value={extraParams[`${runCase.id}:${p.key}`] ?? ""}
                        onChange={(v) =>
                          setExtraParams((prev) => ({
                            ...prev,
                            [`${runCase.id}:${p.key}`]: v,
                          }))
                        }
                        placeholder={p.default}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
      </ScrollFadeArea>
    </div>
  );

  const terminalRenderLine = (line: FeedLine) => {
    const label = line.scope === "case" ? caseLabel(line.caseId) : "trace";
    return (
      <>
        <span className="text-[oklch(0.65_0.03_250)]">[{label}]</span>{" "}
        {line.line}
      </>
    );
  };

  const MAX_TITLE: Record<SectionKind, string> = {
    cases: "Test cases",
    feed: "Live feed — trace window",
    terminal: "Python terminal — test case scripts",
  };

  const maximizedBody = (() => {
    switch (maximized) {
      case "cases":
        return <div className="h-full overflow-hidden p-4">{renderCases(true)}</div>;
      case "feed":
        return (
          <LiveFeedPanel
            lines={feed}
            connected={connected}
            className="h-full border-0"
          />
        );
      case "terminal":
        return (
          <TerminalBody
            scrollable
            lines={terminal}
            empty="Test case script output and process status appears here."
            renderLine={terminalRenderLine}
          />
        );
      default:
        return null;
    }
  })();

  return (
    <>
      <div className={cn("grid min-h-0 min-w-0 grid-cols-1 gap-2.5 xl:flex-1 xl:grid-cols-12", className)}>
        <div className="order-2 contents xl:order-1 xl:col-span-4 xl:flex xl:min-h-0 xl:flex-col xl:gap-2.5">
          <Section
            title="Vector Config"
            headerExtra={traceDot}
            className="order-2 min-w-0 xl:order-0"
          >
            {configBody}
          </Section>
        

          <Section
            title="Message & IDs"
            className="order-3 min-w-0 xl:order-0"
          >
            {messageBody}
          </Section>

          <Section
            title="Test cases"
            onMaximize={() => setMaximized("cases")}
            className="order-4 min-h-0 min-w-0 xl:order-0 xl:flex-1"
            bodyClassName="py-1.5 px-3 mb-1"
          >
            {renderCases(false)}
          </Section>
        </div>

        <div className="order-1 col-span-full flex h-180 min-h-0 min-w-0 flex-col gap-2.5 lg:h-[calc(100vh-140px)] lg:min-h-140 xl:order-2 xl:col-span-8 xl:h-auto xl:min-h-0">
          <LiveFeedPanel
            className="min-h-0 flex-[1.6]"
            lines={feed}
            connected={connected}
            onMaximize={() => setMaximized("feed")}
          />
          <TerminalPanel
            className="min-h-0 flex-[0.9]"
            title="Python terminal — test case scripts"
            icon={Terminal}
            lines={terminal}
            empty="Test case script output and process status appears here."
            statusDot={liveDot}
            renderLine={terminalRenderLine}
            onMaximize={() => setMaximized("terminal")}
          />
        </div>
      </div>

      <Dialog
        open={maximized !== null}
        onOpenChange={(open) => !open && setMaximized(null)}
      >
        <DialogContent className="flex h-[85vh] w-[92vw] max-w-5xl flex-col gap-0 overflow-hidden p-0 sm:max-w-5xl">
          <DialogHeader className="shrink-0 border-b border-border/60 px-4 py-3 text-left">
            <DialogTitle className="text-sm">
              {maximized ? MAX_TITLE[maximized] : ""}
            </DialogTitle>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-hidden">{maximizedBody}</div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function StatusBadge({ status, proc }: { status: string; proc?: string }) {
  const label = proc ?? status;
  const tone =
    proc === "running" || status === "running"
      ? "bg-emerald-500/10 text-emerald-600"
      : proc === "paused"
        ? "bg-amber-500/10 text-amber-600"
        : status === "passed"
          ? "bg-emerald-500/10 text-emerald-600"
          : status === "failed"
            ? "bg-destructive/10 text-destructive"
            : "bg-muted text-muted-foreground";
  return (
    <Badge
      variant="secondary"
      className={cn("h-4 shrink-0 px-1.5 text-[10px] font-normal", tone)}
    >
      {label}
    </Badge>
  );
}
