import type { Inverter, InverterPayload, InverterType } from "./types";

// Presentation only: every category still stores its identifier in serial_number.
export function identifierLabels(router: boolean) {
  return {
    label: router ? "회선번호" : "시리얼 번호",
    placeholder: router ? "유심 회선번호" : "예: DEMO-0501",
    batchPlaceholder: router ? "유심 회선번호" : "DEMO-0501\nDEMO-0502\nDEMO-0503",
  };
}

// Product grouping does not create stored types or inventory records.
export const primeModelGroups = [
  { id: "single-phase", label: "단상 인버터", typeNames: ["샘플 하이브리드 6kW"] },
  { id: "three-phase", label: "삼상 인버터", typeNames: ["샘플 하이브리드 11kW", "샘플 하이브리드 12kW", "샘플 하이브리드 20kW", "샘플 하이브리드 25kW", "샘플 하이브리드 30kW"] },
  { id: "battery", label: "배터리 팩", typeNames: ["샘플 배터리 A", "샘플 배터리 B", "샘플 BMS"] },
] as const;
export type PrimeModelGroup = typeof primeModelGroups[number]["id"];

export function primeGroupForTypeName(name: string) {
  return primeModelGroups.find(group => group.typeNames.some(typeName => typeName === name))?.id ?? null;
}

export function primeModelsForGroup<T extends { name: string }>(types: T[], group: PrimeModelGroup | null): T[] {
  const names = primeModelGroups.find(item => item.id === group)?.typeNames ?? [];
  return names.flatMap(name => types.filter(type => type.name === name));
}

export function primeProductModels<T extends { name: string }>(types: T[], group: PrimeModelGroup | null): Array<{ name: string; type: T | null }> {
  const names = primeModelGroups.find(item => item.id === group)?.typeNames ?? [];
  return names.flatMap((name): Array<{ name: string; type: T | null }> => {
    const stored = types.filter(type => type.name === name);
    return stored.length ? stored.map(type => ({ name, type })) : name === "샘플 배터리 A" ? [{ name, type: null }] : [];
  });
}

export const statusLabels: Record<string, string> = {
  expected: "입고예정", inventory: "재고", stored: "재고", shipped: "출고", installed: "설치",
  running: "동작중", fault: "고장", as: "고장", maintenance: "고장", removed: "탈거", experiment: "실험용", sample: "시료"
};

// The stored model power is Numeric(8, 2); missing power is not zero capacity.
export function capacityKw(power: InverterType["power_kw"] | undefined, count: number) {
  if (power === null || power === undefined || (typeof power === "string" && !power.trim())) return null;
  const kw = Number(power);
  if (!Number.isFinite(kw) || kw < 0 || !Number.isSafeInteger(count) || count < 0) return null;
  const hundredths = Math.round(kw * 100) * count;
  return Number.isSafeInteger(hundredths) ? hundredths / 100 : null;
}

export function sumCapacityKw(values: Array<number | null>) {
  let hundredths = 0;
  for (const value of values) {
    if (value === null || !Number.isFinite(value) || value < 0) return null;
    hundredths += Math.round(value * 100);
    if (!Number.isSafeInteger(hundredths)) return null;
  }
  return hundredths / 100;
}

const kwFormatter = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 2 });
const mwFormatter = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 5 });
export function formatCapacity(kw: number, targetKw = kw) {
  return targetKw > 1000 ? `${mwFormatter.format(kw / 1000)} MW` : `${kwFormatter.format(kw)} kW`;
}

export function soldModelCount(rows: Inverter[], modelId: number) {
  return new Set(rows.filter(row => row.inverter_type_id === modelId && ["shipped", "installed", "running", "removed"].includes(row.status)).map(row => row.id)).size;
}

// Counts belong to this exact current location, never the global type catalog.
export function groupLocationDevices(rows: Inverter[], location: string) {
  const models = new Map<number, { id: number; type: Inverter["inverter_type"]; count: number; statuses: Map<string, Inverter[]> }>();
  const seen = new Set<number>();
  if (location.trim()) for (const row of rows) {
    if (row.location !== location || seen.has(row.id)) continue;
    seen.add(row.id);
    let model = models.get(row.inverter_type_id);
    if (!model) {
      model = { id: row.inverter_type_id, type: row.inverter_type, count: 0, statuses: new Map() };
      models.set(model.id, model);
    }
    model.count += 1;
    const devices = model.statuses.get(row.status) ?? [];
    devices.push(row);
    model.statuses.set(row.status, devices);
  }
  const order = Object.keys(statusLabels);
  const rank = (status: string) => { const index = order.indexOf(status); return index < 0 ? order.length : index; };
  return {
    total: seen.size,
    models: [...models.values()].sort((a, b) => a.type.name.localeCompare(b.type.name, "ko-KR", { numeric: true }) || a.id - b.id).map(model => ({
      id: model.id, type: model.type, count: model.count,
      statuses: [...model.statuses].sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b)).map(([status, devices]) => ({ status, devices })),
    })),
  };
}

export function productionDateLabel(value?: string | null) {
  return value ? `생산 ${value}` : "생산일 없음";
}

export function serialDates(item: Partial<Pick<Inverter, "production_date" | "received_date" | "shipped_date" | "removed_date">>) {
  return ([
    ["production_date", "생산 일자"],
    ["received_date", "입고 일자"],
    ["shipped_date", "출고 일자"],
    ["removed_date", "탈거 일자"],
  ] as const).map(([field, label]) => ({field, label, value: item[field] || "-"}));
}

export function nonemptyFirmware(versions: Inverter["firmware_versions"]) {
  return versions.filter(item => item.version?.trim() && item.version.trim() !== "-");
}

export function mergeProductionDate(current: Inverter, updated: Inverter): Inverter {
  if (current.id !== updated.id || Date.parse(current.updated_at) > Date.parse(updated.updated_at)) return current;
  return { ...current, production_date: updated.production_date, updated_at: updated.updated_at };
}
export const statusOptions = ["expected", "inventory", "shipped", "installed", "running", "fault", "removed", "experiment", "sample"]
  .map(value => ({ value, label: statusLabels[value] }));
export type Operation = "receive" | "ship" | "move";
export const operationLabels: Record<Operation, string> = { receive: "입고", ship: "출고", move: "이동" };
export const operationStates: Record<Operation, string[]> = {
  receive: ["expected"], ship: ["inventory", "stored", "experiment", "sample", "removed"],
  move: ["inventory", "stored", "experiment", "sample", "installed", "running", "fault", "as", "maintenance", "removed"]
};
export function formatSeoulClock(value: Date) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Seoul", hourCycle: "h23", hour: "2-digit", minute: "2-digit", second: "2-digit"
  }).formatToParts(value).map(part => [part.type, part.value]));
  return {
    time: `${parts.hour}:${parts.minute}`, seconds: parts.second,
    date: new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "long", day: "numeric", weekday: "long" }).format(value)
  };
}
export function weatherKind(code?: number) {
  if (code === 45 || code === 48) return "fog";
  if ((code !== undefined && code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
  if (code !== undefined && ((code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95)) return "rain";
  if (code === 0 || code === 1) return "sun";
  return "cloud";
}
export function firmwareComponents(name = ""): string[] {
  if (name === "샘플 BMS" || name === "DEMO-BMS-A") return ["BMS"];
  if (name.includes("50kW") || name === "DEMO-STR-50" || name === "샘플 60kW" || name === "DEMO-STR-60") return ["MDSP", "SDSP", "LCD"];
  if (name.includes("125kW") || name === "DEMO-STR-125") return ["MDSP", "SDSP", "CSB", "LCD"];
  if (/^샘플 하이브리드/.test(name)) return ["MDSP", "SDSP", "EMS", "LCD"];
  if (/RTU/.test(name)) return ["APP"];
  if (/^DEMO-(TX|OPT|RSD|ARC)/.test(name) || name === "DEMO-GW-01") return ["MCU"];
  return [];
}
export function firmwarePattern(name: string) {
  return /RTU/.test(name) ? "V1\\.[0-9]+\\.[0-9]+" : "[0-9]{6}";
}
// Historical values are valid until the user changes them. New values keep the model's format.
export function firmwareInputPattern(name: string, value: string, original?: string | null) {
  return original !== undefined && value === (original ?? "") ? undefined : firmwarePattern(name);
}

// A firmware editor must not resend a cached status, serial, model, or untouched memo/version.
export function firmwareOnlyPatch(
  original: Pick<Inverter, "firmware_versions" | "memo">,
  components: string[],
  versions: Record<string, string>,
  memo: string
): Partial<InverterPayload> {
  const patch: Partial<InverterPayload> = {};
  if (memo !== (original.memo ?? "")) patch.memo = memo || null;
  const changes = components.filter(component =>
    (versions[component] ?? "") !== (original.firmware_versions.find(fw => fw.component === component)?.version ?? "")
  ).map(component => ({ component, version: versions[component]?.trim() || null }));
  if (changes.length) patch.firmware_versions = changes;
  return patch;
}

export function matchesStatusFilter(status: string, filter: string) {
  if (!filter) return true;
  const faults = ["fault", "as", "maintenance"];
  if (faults.includes(filter)) return faults.includes(status);
  if (filter === "inventory") return status === "inventory" || status === "stored";
  return status === filter;
}

export function todayKorea() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
export function statusDates<T extends Partial<InverterPayload>>(payload: T, status: string): T {
  const shipping = ["shipped", "installed", "running"].includes(status);
  const removed = ["fault", "as", "maintenance", "removed"].includes(status);
  return { ...payload, status, shipped_date: shipping ? payload.shipped_date || todayKorea() : null,
    installed_date: status === "shipped" ? payload.installed_date || null : shipping ? payload.installed_date || todayKorea() : null,
    removed_date: removed ? payload.removed_date || todayKorea() : null };
}
export function operationNotice(operation: Operation, count: number) {
  if (operation === "move") return "이동이 완료되었습니다";
  return `${count === 1 ? "시리얼" : `${count}대`} ${operationLabels[operation]}가 완료되었습니다`;
}
