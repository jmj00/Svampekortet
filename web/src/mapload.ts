// Loading MapLibre robustly. The library (JS chunk + stylesheet) is fetched
// on start, after the app itself. On a weak signal, or in a tab left open
// across a deploy (the old hashed files are gone), that fetch can fail, and
// without this the map simply never appeared. So: retry a couple of times,
// then reload the page once (a fresh index.html names the current files), and
// if that does not help either, say so on the map with a "Prøv igen" button.

/** Wait between attempts; one attempt more than there are delays. */
export const RETRY_DELAYS_MS = [1000, 3000];

/** Run `attempt` until it resolves, waiting `delays[i]` after failure i. */
export async function withRetry<T>(
  attempt: (n: number) => Promise<T>,
  delays: readonly number[] = RETRY_DELAYS_MS,
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((done) => setTimeout(done, ms)),
): Promise<T> {
  for (let n = 0; ; n++) {
    try {
      return await attempt(n);
    } catch (err) {
      if (n >= delays.length) throw err;
      await sleep(delays[n]);
    }
  }
}

/**
 * Add the stylesheet at `url`, resolving once it has loaded. A retry asks for
 * a fresh copy (`?retry=n`), past any failed response a cache may hold.
 */
export function loadStylesheet(url: string, retry = 0): Promise<void> {
  return new Promise((resolve, reject) => {
    const href = retry === 0 ? url : `${url}${url.includes("?") ? "&" : "?"}retry=${retry}`;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.onload = () => resolve();
    link.onerror = () => {
      link.remove();
      reject(new Error(`Unable to load the map stylesheet ${href}`));
    };
    document.head.append(link);
  });
}

const RELOAD_KEY = "svampekortet.mapReload";
/** At most one automatic reload in this long, so a lasting fault cannot loop. */
export const RELOAD_WINDOW_MS = 5 * 60 * 1000;

interface ReloadStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/**
 * Whether to reload the page after the map failed to load, and if so note the
 * time. Only online (offline a reload cannot help), and only once per window.
 */
export function claimAutoReload(
  storage: ReloadStorage | null,
  online: boolean,
  now: number = Date.now(),
): boolean {
  if (!online || storage === null) return false;
  try {
    const last = Number(storage.getItem(RELOAD_KEY));
    if (Number.isFinite(last) && last > 0 && now - last < RELOAD_WINDOW_MS) return false;
    storage.setItem(RELOAD_KEY, String(now));
    return true;
  } catch {
    return false; // storage blocked: never reload blindly
  }
}

function sessionStore(): ReloadStorage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

/** The map could not load: reload once if that may help, else tell the user. */
export function handleMapLoadFailure(containerId: string): void {
  if (claimAutoReload(sessionStore(), navigator.onLine)) {
    window.location.reload();
    return;
  }
  const container = document.getElementById(containerId);
  if (!container || container.querySelector(".map-error")) return;
  const box = document.createElement("div");
  box.className = "map-error";
  box.setAttribute("role", "alert");
  const title = document.createElement("p");
  title.className = "map-error__title";
  title.textContent = "Kortet kunne ikke indlæses";
  const text = document.createElement("p");
  text.className = "map-error__text";
  text.textContent = navigator.onLine
    ? "Det skyldes som regel en ustabil forbindelse."
    : "Du ser ud til at være offline. Listen virker stadig.";
  const retry = document.createElement("button");
  retry.type = "button";
  retry.className = "map-error__retry";
  retry.textContent = "Prøv igen";
  retry.addEventListener("click", () => window.location.reload());
  box.append(title, text, retry);
  container.append(box);
}
