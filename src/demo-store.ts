import { matchesStatusFilter, operationLabels, operationStates, statusDates, todayKorea, type Operation } from "./inventory";
import type { HistoryListEntry, Inverter, InverterChange, InverterPayload, InverterType, RegisteredLocation } from "./types";

type Store = {
  types: InverterType[];
  items: Inverter[];
  locations: RegisteredLocation[];
  changes: Record<number, InverterChange[]>;
};
type Submission = Partial<InverterPayload> & { ids?: number[]; serial_numbers?: string[] };
type OperationInput = { operation: Operation; ids: number[]; location?: string | null; event_date?: string | null; status?: string | null };

const storageKey = "inventory-manager.demo.v2:" + location.pathname;
const seedDate = "2026-12-01";
const seedTime = seedDate + "T04:00:00Z";
const initialTypes: InverterType[] = [
  { id: 1, name: "샘플 50kW", model_code: "DEMO-STR-50", power_kw: 50, description: "스트링 인버터", inverter_count: 0 },
  { id: 2, name: "샘플 하이브리드 12kW", model_code: "DEMO-HYB-12", power_kw: 12, description: "하이브리드 인버터", inverter_count: 0 },
  { id: 3, name: "DEMO-RTU-01", model_code: "DEMO-RTU-01", power_kw: null, description: "현장 통신 장비", inverter_count: 0 },
  { id: 4, name: "DEMO-OPT-01", model_code: "DEMO-OPT-01", power_kw: null, description: "모듈 최적화 장비", inverter_count: 0 },
  { id: 5, name: "DEMO-ROUTER-01", model_code: "DEMO-ROUTER-01", power_kw: null, description: "통신 라우터", inverter_count: 0 },
];
const initialLocations: RegisteredLocation[] = [
  { id: 1, name: "샘플 창고", address: null },
  { id: 2, name: "샘플 발전소 A", address: null },
  { id: 3, name: "샘플 발전소 B", address: null },
];

function createDevice(id: number, type: InverterType, input: InverterPayload, time: string): Inverter {
  return {
    id,
    inverter_type_id: type.id,
    inverter_type: type,
    serial_number: input.serial_number.trim(),
    status: input.status,
    location: input.location ?? null,
    location_address: input.location_address ?? null,
    production_date: input.production_date ?? null,
    received_date: input.received_date ?? null,
    shipped_date: input.shipped_date ?? null,
    installed_date: input.installed_date ?? null,
    removed_date: input.removed_date ?? null,
    memo: input.memo ?? null,
    firmware_versions: (input.firmware_versions ?? []).map((item, index) => ({
      id: index + 1, component: item.component, version: item.version ?? null,
    })),
    events: [],
    import_lots: [],
    created_at: time,
    updated_at: time,
  };
}

function initialState(): Store {
  const fixtures = [
    { serial: "DEMO-0501", type: 0, status: "inventory", location: 0 },
    { serial: "DEMO-0502", type: 0, status: "inventory", location: 0 },
    { serial: "DEMO-0503", type: 0, status: "shipped", location: 1 },
    { serial: "DEMO-0504", type: 0, status: "expected", location: 0 },
    { serial: "DEMO-1201", type: 1, status: "inventory", location: 0 },
    { serial: "DEMO-1202", type: 1, status: "installed", location: 2 },
    { serial: "DEMO-RTU-01", type: 2, status: "inventory", location: 0 },
    { serial: "DEMO-OPT-01", type: 3, status: "inventory", location: 0 },
    { serial: "DEMO-ROUTER-01", type: 4, status: "inventory", location: 0 },
  ];
  const items = fixtures.map((entry, index) => {
    const site = initialLocations[entry.location];
    const item = createDevice(index + 1, initialTypes[entry.type], {
      inverter_type_id: initialTypes[entry.type].id,
      serial_number: entry.serial,
      status: entry.status,
      location: site.name,
      production_date: "2026-11-20",
      received_date: entry.status === "expected" ? null : seedDate,
      shipped_date: entry.status === "shipped" || entry.status === "installed" ? seedDate : null,
      installed_date: entry.status === "installed" ? seedDate : null,
      firmware_versions: entry.type < 2
        ? [{ component: "MDSP", version: "261101" }, { component: "LCD", version: "261103" }]
        : entry.type === 2 ? [{ component: "APP", version: "V1.2.0" }] : [],
    }, seedTime);
    if (entry.status !== "expected") {
      item.events.push({ id: item.id, event_type: "receive", event_date: seedDate, location: initialLocations[0].name, notes: null, created_at: seedTime });
    }
    if (item.shipped_date) {
      item.events.push({ id: item.id + 100, event_type: "ship", event_date: seedDate, location: site.name, notes: null, created_at: seedTime });
    }
    return item;
  });
  return { items, types: structuredClone(initialTypes), locations: structuredClone(initialLocations), changes: {} };
}

function loadStore(): Store {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? "null");
    if (saved && Array.isArray(saved.items) && Array.isArray(saved.types) && Array.isArray(saved.locations) && saved.changes) return saved;
  } catch { /* Storage may be blocked in an embedded preview. */ }
  return initialState();
}

let store = loadStore();

export function resetDemo() {
  store = initialState();
  try { localStorage.removeItem(storageKey); } catch { /* The current page is reset in memory. */ }
}

function mutate<T>(apply: (draft: Store) => T): T {
  const draft = structuredClone(store);
  const result = apply(draft);
  store = draft;
  try { localStorage.setItem(storageKey, JSON.stringify(store)); } catch { /* Keep the current session usable. */ }
  return structuredClone(result);
}

function requireItem(items: Inverter[], id: number) {
  const item = items.find((row) => row.id === id);
  if (!item) throw new Error("샘플 장비를 찾을 수 없습니다.");
  return item;
}

function requireType(types: InverterType[], id: number) {
  const type = types.find((row) => row.id === id);
  if (!type) throw new Error("모델을 선택해 주세요.");
  return type;
}

function indexId(rows: { id: number | null }[]) {
  return Math.max(0, ...rows.map((row) => row.id ?? 0)) + 1;
}

function filterDevices(params: URLSearchParams) {
  const model = params.get("inverter_type_id");
  const site = params.get("location");
  const status = params.get("status_filter") ?? "";
  const search = (params.get("search") ?? params.get("q") ?? "").trim().toLowerCase();
  return store.items.filter((item) => (!model || item.inverter_type_id === Number(model))
    && (!site || item.location === site) && matchesStatusFilter(item.status, status)
    && (item.serial_number.toLowerCase().includes(search) || (item.location ?? "").toLowerCase().includes(search)));
}

function addDevice(draft: Store, data: InverterPayload) {
  if (!data.serial_number?.trim()) throw new Error("시리얼 번호를 입력해 주세요.");
  if (draft.items.some((item) => item.serial_number.toLowerCase() === data.serial_number.trim().toLowerCase())) {
    throw new Error("이미 등록된 시리얼 번호입니다.");
  }
  const item = createDevice(indexId(draft.items), requireType(draft.types, data.inverter_type_id), data, new Date().toISOString());
  draft.items.push(item);
  return item;
}

function updateDevice(draft: Store, id: number, patch: Partial<InverterPayload>, source = "manual") {
  const item = requireItem(draft.items, id);
  const before = { ...item, firmware_versions: [...item.firmware_versions] };
  if (patch.inverter_type_id !== undefined) item.inverter_type = requireType(draft.types, patch.inverter_type_id);
  const { firmware_versions: firmware, ...fields } = patch;
  Object.assign(item, fields);
  if (firmware) {
    const versions = new Map(item.firmware_versions.map((version) => [version.component, version]));
    for (const entry of firmware) {
      versions.set(entry.component, { id: versions.get(entry.component)?.id ?? indexId([...versions.values()]), component: entry.component, version: entry.version ?? null });
    }
    item.firmware_versions = [...versions.values()];
  }
  item.updated_at = new Date().toISOString();
  const changed = Object.keys(patch).filter((key) => {
    const field = key as keyof Inverter;
    return JSON.stringify(before[field]) !== JSON.stringify(item[field]);
  });
  function label(value: unknown) {
    return value == null ? null : typeof value === "object" ? JSON.stringify(value) : String(value);
  }
  if (changed.length) {
    const history = draft.changes[id] ?? [];
    history.unshift({
      id: indexId(history), serial_number: item.serial_number, source, created_at: item.updated_at,
      changes: changed.map((field) => ({ field, before: label(before[field as keyof Inverter]), after: label(item[field as keyof Inverter]) })),
      backup_context: null,
    });
    draft.changes[id] = history;
  }
  return item;
}

function processOperation(data: OperationInput) {
  return mutate((draft) => {
    const items = [...new Set(data.ids ?? [])].map((id) => requireItem(draft.items, id));
    const allowed = operationStates[data.operation];
    if (!items.length || !allowed || items.some((item) => !allowed.includes(item.status) || (data.operation === "receive" && item.received_date))) {
      throw new Error("처리할 수 있는 샘플 장비를 선택해 주세요.");
    }
    const site = draft.locations.find((location) => location.name === data.location);
    if ((data.operation !== "receive" || data.location) && !site) throw new Error("등록된 샘플 위치를 선택해 주세요.");
    const date = data.event_date || todayKorea();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) {
      throw new Error("올바른 날짜를 입력해 주세요.");
    }
    let eventId = indexId(draft.items.flatMap((item) => item.events));
    for (const row of items) {
      const patch: Partial<InverterPayload> = site ? { location: site.name, location_address: site.address } : {};
      if (data.operation === "receive") Object.assign(patch, statusDates({ received_date: date }, "inventory"));
      if (data.operation === "ship") Object.assign(patch, statusDates({ shipped_date: date }, "shipped"));
      if (data.operation === "move" && data.status && data.status !== row.status) Object.assign(patch, statusDates({}, data.status));
      const item = updateDevice(draft, row.id, patch, data.operation);
      item.events.push({ id: eventId++, event_type: data.operation, event_date: date, location: item.location, notes: null, created_at: item.updated_at });
    }
    return { affected: items.length };
  });
}

function allEvents() {
  return store.items.flatMap((item) => item.events.map((event) => ({
    ...event, serial_number: item.serial_number, inverter_id: item.id,
  }))).sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id);
}

function historyResults(query: string): HistoryListEntry[] {
  const terms = query.trim().toLowerCase();
  return allEvents().map((event) => ({
    id: event.id, inverter_id: event.inverter_id, serial_number: event.serial_number,
    content: [operationLabels[event.event_type as Operation], event.location].filter(Boolean).join(" · "),
    created_at: event.created_at,
  })).filter((row) => (row.serial_number + " " + row.content).toLowerCase().includes(terms));
}

function route(path: string, options: RequestInit) {
  const [name, query = ""] = path.split("?", 2);
  const params = new URLSearchParams(query);
  const method = options.method ?? "GET";
  const input = typeof options.body === "string" ? JSON.parse(options.body) : {};
  switch (method + " " + name) {
    case "GET /inverters": return filterDevices(params);
    case "GET /inverter-types": return store.types.map((type) => ({
      ...type, inverter_count: store.items.filter((item) => item.inverter_type_id === type.id).length,
      product_count: store.items.filter((item) => item.inverter_type_id === type.id && item.status !== "expected").length,
    }));
    case "GET /locations": {
      const model = params.get("inverter_type_id");
      const used = new Set(store.items.filter((item) => !model || item.inverter_type_id === Number(model)).map((item) => item.location));
      return model || params.get("actual_only") === "true" ? store.locations.filter((site) => used.has(site.name)) : store.locations;
    }
    case "GET /history": return historyResults(params.get("q") ?? "");
    case "GET /inventory/recent": return allEvents().slice(0, 12);
    case "POST /inventory/operations": return processOperation(input);
    case "POST /inverters": return mutate((draft) => addDevice(draft, input));
    case "POST /inverter-types": return mutate((draft) => {
      const type: InverterType = { ...input, id: indexId(draft.types), inverter_count: 0 };
      draft.types.push(type);
      return type;
    });
    case "POST /inverters/serial-lookup": {
      const existing = new Set(store.items.map((item) => item.serial_number));
      const serials: string[] = input.serial_numbers ?? [];
      return { existing_serial_numbers: serials.filter((serial) => existing.has(serial)), new_serial_numbers: serials.filter((serial) => !existing.has(serial)) };
    }
    case "POST /inverters/serial-batch": return mutate((draft) => {
      const serials: string[] = [...new Set<string>(input.serial_numbers ?? [])];
      const skipped = serials.filter((serial) => draft.items.some((item) => item.serial_number === serial));
      const added = serials.filter((serial) => !skipped.includes(serial));
      for (const serial of added) addDevice(draft, { ...input, serial_number: serial, firmware_versions: [] });
      return { created: added.length, skipped: skipped.length, serial_numbers: added, skipped_serial_numbers: skipped };
    });
    case "PATCH /inverters/serial-status-batch": return mutate((draft) => {
      const { serial_numbers: serials = [], ...fields }: Submission = input;
      const items = draft.items.filter((item) => serials.includes(item.serial_number));
      for (const item of items) updateDevice(draft, item.id, fields);
      const updated = items.map((item) => item.serial_number);
      const missing = serials.filter((serial) => !updated.includes(serial));
      return { updated: updated.length, missing: missing.length, serial_numbers: updated, missing_serial_numbers: missing };
    });
    case "PATCH /inverters/bulk": return mutate((draft) => {
      const { ids = [], ...fields }: Submission = input;
      for (const id of ids) updateDevice(draft, id, fields);
      return { affected: ids.length };
    });
    case "POST /inverters/bulk-delete": return mutate((draft) => {
      const removed = new Set<number>(input.ids ?? []);
      const affected = draft.items.filter((item) => removed.has(item.id)).length;
      draft.items = draft.items.filter((item) => !removed.has(item.id));
      for (const id of removed) delete draft.changes[id];
      return { affected };
    });
    case "POST /locations": return mutate((draft) => {
      const name: string = input.name?.trim() ?? "";
      if (!name || draft.locations.some((site) => site.name === name)) throw new Error("사용할 샘플 위치를 확인해 주세요.");
      const site: RegisteredLocation = { id: indexId(draft.locations), name, address: input.address || null };
      draft.locations.push(site);
      return site;
    });
  }
  const item = /^\/inverters\/(\d+)(\/history)?$/.exec(name);
  if (item) {
    const id = Number(item[1]);
    if (method === "GET") return item[2] ? store.changes[id] ?? [] : requireItem(store.items, id);
    if (method === "PATCH" && !item[2]) return mutate((draft) => updateDevice(draft, id, input));
  }
  const locationId = /^\/locations\/(\d+|by-name)$/.exec(name)?.[1];
  if (locationId && (method === "PATCH" || method === "DELETE")) return mutate((draft) => {
    const site = draft.locations.find((row) => locationId === "by-name" ? row.name === input.current_name : row.id === Number(locationId));
    if (!site) throw new Error("샘플 위치를 찾을 수 없습니다.");
    if (method === "DELETE") {
      draft.locations = draft.locations.filter((row) => row !== site);
      return { affected: 1 };
    }
    const oldName = site.name;
    const newName = input.name?.trim();
    if (!newName) throw new Error("위치 이름을 입력해 주세요.");
    site.name = newName;
    site.address = input.address || null;
    for (const item of draft.items.filter((row) => row.location === oldName)) {
      item.location = site.name;
      item.location_address = site.address;
    }
    return site;
  });
  throw new Error("이 기능은 샘플 체험 범위에 포함되지 않습니다.");
}

export async function demoRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  return structuredClone(route(path, options)) as T;
}
