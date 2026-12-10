import { BrandMark } from "./BrandMark.tsx";
import { Skel } from "./ui.tsx";

function HeaderSkel({ aside = true, wide = false }: { aside?: boolean; wide?: boolean }) {
  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div className="space-y-2.5">
        <Skel className={`h-8 sm:h-9 ${wide ? "w-72 max-w-full" : "w-52"}`} />
        <Skel className="h-3.5 w-44" />
      </div>
      {aside && <Skel className="h-9 w-52 rounded-lg" />}
    </div>
  );
}

function StripSkel({ cols = 4 }: { cols?: number }) {
  return (
    <div className={`grid overflow-hidden rounded-2xl border border-line bg-ink-1 ${cols === 4 ? "grid-cols-2 lg:grid-cols-4" : "grid-cols-3"}`}>
      {Array.from({ length: cols }, (_, i) => (
        <div key={i} className="space-y-3 border-line px-4 py-4.5 sm:px-5 [&:not(:first-child)]:lg:border-l">
          <Skel className="h-3 w-16" />
          <Skel className="h-8 w-24" />
          <Skel className="h-3 w-28" />
        </div>
      ))}
    </div>
  );
}

function PanelSkel({ h = 210 }: { h?: number }) {
  return (
    <div className="panel space-y-4 p-5 sm:p-6">
      <div className="flex items-center justify-between">
        <Skel className="h-4 w-40" />
        <Skel className="h-3 w-24" />
      </div>
      <Skel className="w-full rounded-xl" style={{ height: h }} />
    </div>
  );
}

function RowsSkel({ rows = 4 }: { rows?: number }) {
  return (
    <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-ink-1">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center justify-between gap-4 px-5 py-4">
          <div className="space-y-2">
            <Skel className="h-3.5 w-36" />
            <Skel className="h-3 w-24" />
          </div>
          <Skel className="h-3.5 w-28" />
        </div>
      ))}
    </div>
  );
}

export function OverviewSkeleton() {
  return (
    <div className="space-y-9" aria-busy="true" aria-label="Loading today">
      <HeaderSkel wide />
      <StripSkel />
      <div className="grid gap-6 lg:grid-cols-[1fr_290px]">
        <PanelSkel h={180} />
        <PanelSkel h={180} />
      </div>
      <RowsSkel rows={3} />
    </div>
  );
}

export function DayInspectorSkeleton() {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="Loading day">
      <HeaderSkel />
      <div className="flex gap-1.5 overflow-hidden">
        {Array.from({ length: 14 }, (_, i) => (
          <Skel key={i} className="h-13 w-12 shrink-0 rounded-lg" />
        ))}
      </div>
      <DayBodySkeleton />
    </div>
  );
}

export function DayBodySkeleton() {
  return (
    <div className="space-y-8">
      <StripSkel />
      <PanelSkel h={250} />
      <PanelSkel h={170} />
    </div>
  );
}

export function TrendsSkeleton() {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="Loading trends">
      <HeaderSkel />
      <div className="flex flex-wrap gap-1.5">
        {Array.from({ length: 9 }, (_, i) => (
          <Skel key={i} className="h-8 w-20 rounded-lg" />
        ))}
      </div>
      <TrendsBodySkeleton />
    </div>
  );
}

export function TrendsBodySkeleton() {
  return (
    <div className="space-y-8">
      <StripSkel cols={3} />
      <PanelSkel h={240} />
    </div>
  );
}

export function WorkoutsSkeleton() {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="Loading workouts">
      <HeaderSkel />
      <div className="flex gap-1.5">
        {Array.from({ length: 4 }, (_, i) => (
          <Skel key={i} className="h-8 w-24 rounded-lg" />
        ))}
      </div>
      <WorkoutRowsSkeleton />
    </div>
  );
}

export function WorkoutRowsSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-ink-1">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="grid grid-cols-[56px_1fr] gap-4 px-5 py-4.5 md:grid-cols-[72px_1fr_auto]">
          <div className="space-y-2">
            <Skel className="h-3 w-10" />
            <Skel className="h-6 w-8" />
          </div>
          <div className="space-y-2.5">
            <Skel className="h-4 w-44" />
            <div className="flex gap-6">
              <Skel className="h-3 w-14" />
              <Skel className="h-3 w-14" />
              <Skel className="h-3 w-14" />
            </div>
          </div>
          <Skel className="hidden h-8 w-28 rounded-lg md:block" />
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
            <Skel className="h-3.5 w-32" />
            <Skel className="h-3 w-44" />
          </div>
          <Skel className="h-7 w-16 rounded-lg" />
        </div>
      ))}
    </div>
  );
}

export function SourcesSkeleton() {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="Loading devices">
      <HeaderSkel aside={false} />
      <PanelSkel h={120} />
      <PanelSkel h={80} />
    </div>
  );
}

export function LeaderboardSkeleton() {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="Loading leaderboard">
      <HeaderSkel />
      <div className="flex gap-1.5">
        {Array.from({ length: 4 }, (_, i) => (
          <Skel key={i} className="h-8 w-24 rounded-lg" />
        ))}
      </div>
      <StripSkel cols={3} />
      <RowsSkel rows={4} />
    </div>
  );
}

export function BootSkeleton({ authedHint }: { authedHint: boolean }) {
  if (!authedHint) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-ink-0">
        <div className="flex w-44 flex-col items-center gap-4">
          <BrandMark className="h-10 w-10" />
          <div className="loading-bar w-full" data-active="true" />
        </div>
      </div>
    );
  }
  return (
    <div className="min-h-dvh bg-ink-0">
      <aside className="fixed inset-y-0 left-0 hidden w-[236px] space-y-4 border-r border-line bg-ink-0 px-5 pt-6 lg:block">
        <div className="h-7 w-28 rounded-md bg-ink-2" />
        <div className="space-y-2.5 pt-8">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="h-9 w-full rounded-lg bg-ink-1" />
          ))}
        </div>
      </aside>
      <div className="h-14 border-b border-line bg-ink-0 lg:hidden" />
      <main className="lg:pl-[236px]">
        <div className="mx-auto max-w-[1100px] px-4 pt-7 sm:px-8 lg:px-12 lg:pt-10">
          <OverviewSkeleton />
        </div>
      </main>
    </div>
  );
}
