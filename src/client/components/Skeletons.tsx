import { Skel } from "./ui.tsx";

/* Layout-matched placeholders. Each mirrors the real page's rhythm so the swap is a fill-in, not a jump. */

function HeaderSkel({ aside = true, wide = false }: { aside?: boolean; wide?: boolean }) {
  return (
    <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
      <div>
        <Skel className="h-2.5 w-28" />
        <Skel className={`mt-4 h-10 sm:h-12 ${wide ? "w-80 max-w-full" : "w-60"}`} />
      </div>
      {aside && <Skel className="h-10 w-56 rounded-full" />}
    </div>
  );
}

function StripSkel({ cols = 4 }: { cols?: number }) {
  return (
    <div className={`grid grid-cols-2 border-y border-line ${cols === 4 ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
      {Array.from({ length: cols }, (_, i) => (
        <div key={i} className="space-y-4 border-line px-1 py-5 sm:px-5 [&:not(:first-child)]:lg:border-l">
          <Skel className="h-2.5 w-16" />
          <Skel className="h-9 w-28" />
          <Skel className="h-2.5 w-24" />
        </div>
      ))}
    </div>
  );
}

function PanelSkel({ h = 220 }: { h?: number }) {
  return (
    <div className="panel space-y-5 p-5 sm:p-6">
      <div className="flex items-center justify-between">
        <Skel className="h-3 w-40" />
        <Skel className="h-3 w-24" />
      </div>
      <Skel className="w-full rounded-xl" style={{ height: h }} />
    </div>
  );
}

function RowsSkel({ rows = 4 }: { rows?: number }) {
  return (
    <div className="divide-y divide-line border-y border-line">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center justify-between gap-4 py-4">
          <div className="space-y-2">
            <Skel className="h-3 w-36" />
            <Skel className="h-2.5 w-24" />
          </div>
          <Skel className="h-3 w-28" />
        </div>
      ))}
    </div>
  );
}

export function OverviewSkeleton() {
  return (
    <div className="space-y-12" aria-busy="true" aria-label="Loading today">
      <HeaderSkel wide />
      <StripSkel />
      <div className="grid gap-10 lg:grid-cols-[1fr_280px]">
        <PanelSkel h={180} />
        <div className="space-y-4 pt-5">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="flex justify-between border-b border-line pb-3">
              <Skel className="h-3 w-24" />
              <Skel className="h-3 w-14" />
            </div>
          ))}
        </div>
      </div>
      <RowsSkel rows={3} />
    </div>
  );
}

export function DayInspectorSkeleton() {
  return (
    <div className="space-y-10" aria-busy="true" aria-label="Loading day">
      <HeaderSkel />
      <div className="flex gap-1.5 overflow-hidden">
        {Array.from({ length: 14 }, (_, i) => (
          <Skel key={i} className="h-14 w-11 shrink-0 rounded-xl" />
        ))}
      </div>
      <DayBodySkeleton />
    </div>
  );
}

export function DayBodySkeleton() {
  return (
    <div className="space-y-10">
      <StripSkel />
      <PanelSkel h={260} />
      <PanelSkel h={170} />
    </div>
  );
}

export function TrendsSkeleton() {
  return (
    <div className="space-y-10" aria-busy="true" aria-label="Loading trends">
      <HeaderSkel />
      <div className="flex flex-wrap gap-1.5">
        {Array.from({ length: 9 }, (_, i) => (
          <Skel key={i} className="h-8 w-20 rounded-full" />
        ))}
      </div>
      <TrendsBodySkeleton />
    </div>
  );
}

export function TrendsBodySkeleton() {
  return (
    <div className="space-y-10">
      <StripSkel cols={3} />
      <PanelSkel h={240} />
    </div>
  );
}

export function WorkoutsSkeleton() {
  return (
    <div className="space-y-10" aria-busy="true" aria-label="Loading workouts">
      <HeaderSkel />
      <div className="flex gap-1.5">
        {Array.from({ length: 4 }, (_, i) => (
          <Skel key={i} className="h-8 w-24 rounded-full" />
        ))}
      </div>
      <WorkoutRowsSkeleton />
    </div>
  );
}

export function WorkoutRowsSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="divide-y divide-line border-y border-line">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="grid grid-cols-[56px_1fr] gap-4 py-5 md:grid-cols-[72px_1fr_auto]">
          <div className="space-y-2">
            <Skel className="h-2.5 w-10" />
            <Skel className="h-6 w-8" />
          </div>
          <div className="space-y-3">
            <Skel className="h-3.5 w-44" />
            <div className="flex gap-6">
              <Skel className="h-2.5 w-14" />
              <Skel className="h-2.5 w-14" />
              <Skel className="h-2.5 w-14" />
            </div>
          </div>
          <Skel className="hidden h-8 w-28 rounded-full md:block" />
        </div>
      ))}
    </div>
  );
}

export function ListRowsSkeleton({ rows = 2 }: { rows?: number }) {
  return (
    <div className="divide-y divide-line">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center justify-between py-3.5">
          <div className="space-y-2">
            <Skel className="h-3 w-32" />
            <Skel className="h-2.5 w-44" />
          </div>
          <Skel className="h-7 w-16 rounded-full" />
        </div>
      ))}
    </div>
  );
}

export function SourcesSkeleton() {
  return (
    <div className="space-y-10" aria-busy="true" aria-label="Loading sources">
      <HeaderSkel aside={false} />
      <PanelSkel h={120} />
      <PanelSkel h={70} />
    </div>
  );
}

/** First paint before we know who you are: a quiet shell silhouette. */
export function BootSkeleton({ authedHint }: { authedHint: boolean }) {
  if (!authedHint) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-ink-0">
        <div className="w-40 space-y-4 text-center">
          <div className="font-serif text-[28px] text-paper/70">Health</div>
          <div className="loading-bar" data-active="true" />
        </div>
      </div>
    );
  }
  return (
    <div className="min-h-dvh bg-ink-0">
      <aside className="fixed inset-y-0 left-0 hidden w-[232px] space-y-3 border-r border-line px-6 pt-7 lg:block">
        <Skel className="h-6 w-24" />
        <div className="space-y-3 pt-10">
          {Array.from({ length: 6 }, (_, i) => (
            <Skel key={i} className="h-4 w-32" />
          ))}
        </div>
      </aside>
      <div className="h-[57px] border-b border-line lg:hidden" />
      <main className="lg:pl-[232px]">
        <div className="mx-auto max-w-[1120px] px-4 pt-7 sm:px-8 lg:px-12 lg:pt-12">
          <OverviewSkeleton />
        </div>
      </main>
    </div>
  );
}
