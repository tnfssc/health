export type NavTab = "overview" | "day" | "trends" | "workouts" | "leaderboard" | "mcp" | "sources";

export type Route = { tab: NavTab; date?: string };

const SLUGS: Record<NavTab, string> = {
  overview: "",
  day: "day",
  trends: "trends",
  workouts: "workouts",
  leaderboard: "leaderboard",
  mcp: "mcp",
  sources: "sources",
};

const BY_SLUG = new Map<string, NavTab>(Object.entries(SLUGS).map(([tab, slug]) => [slug, tab as NavTab]));

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function parsePath(path: string): Route {
  const [slug = "", maybeDate] = path.replace(/^\/+/, "").split("/");
  const tab = BY_SLUG.get(slug) ?? (slug === "today" ? "overview" : "overview");
  if (tab === "day" && maybeDate && ISO_DATE.test(maybeDate)) return { tab, date: maybeDate };
  return { tab };
}

/** Hash routing keeps the SPA clear of Worker-first paths like `/sources/*` and `/mcp`. */
export function readRoute(loc: Location = window.location): Route {
  const hash = loc.hash.replace(/^#/, "");
  if (hash) return parsePath(hash);
  // Server redirects (e.g. `/sources?error=...`) land on a real path; honour it once.
  return parsePath(loc.pathname);
}

export function routeHref(route: Route): string {
  const slug = SLUGS[route.tab];
  if (route.tab === "day" && route.date) return `#/day/${route.date}`;
  return `#/${slug}`;
}

export function sameRoute(a: Route, b: Route): boolean {
  return a.tab === b.tab && (a.date ?? "") === (b.date ?? "");
}
