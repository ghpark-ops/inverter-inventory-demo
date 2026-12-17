// Browser entries contain only an opaque marker. Screen snapshots stay in this app instance.
type BrowserPort = Pick<Window, "history" | "addEventListener" | "removeEventListener">;
const markerKey = "inventoryScreen";

export function createScreenHistory<T>(browser: BrowserPort, initial: T, restore: (screen: T) => void) {
  let owner = "";
  let sequence = 0;
  let current = 0;
  let waiting = false;
  let enabled = true;
  const entries = new Map<number, { key: string; value: T; parent: number | null }>();
  const copy = (value: T) => JSON.parse(JSON.stringify(value)) as T;
  const marker = (state: unknown) => state && typeof state === "object" ? (state as Record<string, unknown>)[markerKey] as { owner?: string; id?: number } | undefined : undefined;
  const own = () => {
    const value = marker(browser.history.state);
    return value?.owner === owner && value.id === current;
  };
  function write(method: "pushState" | "replaceState", id: number) {
    try {
      const state = browser.history.state;
      browser.history[method]({ ...(state && typeof state === "object" ? state : {}), [markerKey]: { owner, id } }, "");
      return true;
    } catch {
      enabled = false;
      return false;
    }
  }
  function reset(value: T) {
    owner = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}:${Math.random()}`;
    sequence = current = 0;
    waiting = false;
    entries.clear();
    entries.set(0, { key: JSON.stringify(value), value: copy(value), parent: null });
    write("replaceState", 0);
  }
  function replace(value: T) {
    if (!enabled || waiting) return;
    if (!own()) { reset(value); return; }
    const old = entries.get(current)!;
    const key = JSON.stringify(value);
    // A successful save/automatic dismissal can return to a screen already below us.
    // Consume those closed screen entries instead of rewriting them as duplicate lists.
    if (old.key !== key) {
      let ancestor = old.parent;
      let distance = 1;
      while (ancestor !== null) {
        const entry = entries.get(ancestor);
        if (!entry) break;
        if (entry.key === key) {
          waiting = true;
          if (distance === 1) browser.history.back();
          else browser.history.go(-distance);
          return;
        }
        ancestor = entry.parent;
        distance += 1;
      }
    }
    entries.set(current, { ...old, key, value: copy(value) });
  }
  function push(value: T) {
    if (waiting) return false;
    if (!enabled) return true; // The UI still works if the browser denies History API access.
    const key = JSON.stringify(value);
    if (entries.get(current)?.key === key) return true;
    const id = ++sequence;
    if (!write("pushState", id)) return true;
    entries.set(id, { key, value: copy(value), parent: current });
    current = id;
    return true;
  }
  function back() {
    if (waiting) return true;
    if (!enabled || !own() || entries.get(current)?.parent == null) return false;
    waiting = true;
    browser.history.back();
    return true;
  }
  const pop = (event: PopStateEvent) => {
    waiting = false;
    const target = marker(event.state);
    if (!enabled || target?.owner !== owner || typeof target.id !== "number") return;
    const entry = entries.get(target.id);
    if (!entry) return;
    current = target.id;
    restore(copy(entry.value));
  };
  reset(initial);
  browser.addEventListener("popstate", pop);
  return { push, replace, back, reset, dispose() { browser.removeEventListener("popstate", pop); entries.clear(); } };
}
