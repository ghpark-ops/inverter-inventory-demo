import { ChangeEvent, FormEvent, type ReactNode, type CSSProperties, useEffect, useId, useMemo, useRef, useState } from "react";
import { AnimatedIcon, Home, OperationForm, FirmwareManager, SerialFinder, HistoryPage, Toast } from "./InventoryUI";
import { statusLabels, statusOptions, firmwareComponents, firmwarePattern, firmwareInputPattern, statusDates, productionDateLabel, serialDates, nonemptyFirmware, mergeProductionDate, primeModelGroups, primeGroupForTypeName, primeModelsForGroup, primeProductModels, identifierLabels, groupLocationDevices, capacityKw, sumCapacityKw, formatCapacity, soldModelCount, type PrimeModelGroup, type Operation } from "./inventory";
import { createScreenHistory } from "./navigation";
import { InverterHistory } from "./InverterHistory";
import {
  House, Package, LogIn, ArrowDownUp, History, Compass, Database, Router, Signal, Component, Barcode,
  ChevronDown,
  CircuitBoard,
  Cpu,
  Edit3,
  FileText,
  Layers,
  Link2,
  LogOut,
  MapPin,
  PackagePlus,
  PlugZap,
  Plus,
  RadioTower,
  Search,
  Trash2,
  Upload,
  X,
  Zap,
  type LucideIcon
} from "lucide-react";
import {
  bulkDeleteInverters,
  bulkUpdateInverters,
  createInverter,
  createInverterType,
  createInvertersFromSerials,
  createLocation,
  deleteLocation,
  getInverters,
  getInverterTypes,
  getLocations,
  lookupSerialNumbers,
  recognizeSerialImages,
  updateInvertersStatusFromSerials,
  updateInverter,
  updateLocation,
  type BulkUpdatePayload,
  type SerialBatchPayload,
  type SerialStatusBatchPayload
} from "./api";
import { resetDemo } from "./demo-store";
import type { Inverter, InverterPayload, InverterType, RegisteredLocation } from "./types";

const inverterTypeOrder = [
  "샘플 50kW",
  "샘플 60kW",
  "샘플 125kW",
  "샘플 하이브리드 6kW",
  "샘플 하이브리드 12kW",
  "샘플 하이브리드 25kW",
  "샘플 하이브리드 30kW",
  "샘플 배터리 A",
  "샘플 배터리 B",
  "샘플 BMS",
  "샘플 하이브리드 11kW",
  "샘플 하이브리드 20kW",
  "DEMO-TX-01",
  "DEMO-OPT-01",
  "DEMO-RSD-01",
  "DEMO-RSD-02",
  "DEMO-GW-01",
  "DEMO-ARC-01",
  "DEMO-RTU-01",
  "DEMO-RTU-02",
  "DEMO-RTU-03",
  "DEMO-RTU-04"
];

const inverterTypeDisplayNames: Record<string, string> = {
  "샘플 50kW": "DEMO-STR-50",
  "샘플 60kW": "DEMO-STR-60",
  "샘플 125kW": "DEMO-STR-125",
  "샘플 하이브리드 6kW": "DEMO-HYB-06",
  "샘플 하이브리드 12kW": "DEMO-HYB-12",
  "샘플 하이브리드 25kW": "DEMO-HYB-25",
  "샘플 하이브리드 30kW": "DEMO-HYB-30",
  "샘플 하이브리드 11kW": "DEMO-HYB-11",
  "샘플 하이브리드 20kW": "DEMO-HYB-20",
  "샘플 배터리 B": "DEMO-BAT-B",
  "샘플 BMS": "DEMO-BMS-A"
};

const batteryModelSubtitles: Record<string, string> = {
  "샘플 배터리 A": "Single Phase Battery Pack",
  "DEMO-BAT-B": "Three Phase Battery Pack"
};

const rtuTypeNames = new Set(["DEMO-RTU-01", "DEMO-RTU-02", "DEMO-RTU-03", "DEMO-RTU-04"]);

function isRtuTypeName(typeName?: string) {
  return Boolean(typeName && rtuTypeNames.has(typeName));
}

function displayTypeName(typeName?: string) {
  if (!typeName) return "인버터";
  return inverterTypeDisplayNames[typeName] ?? typeName;
}

function legacyTypeName(typeName: string) {
  return inverterTypeDisplayNames[typeName] ? typeName : null;
}

type ProductCategoryId = "inverter" | "mlpe" | "rtu" | "router";
type ProductLineupId =
  | "string-inverter"
  | "hybrid-inverter"
  | "mlpe-transceiver"
  | "mlpe-optimizer"
  | "mlpe-rsd"
  | "mlpe-gateway"
  | "mlpe-arc-interrupter"
  | "rtu-series-a"
  | "rtu-series-b"
  | "router-series-a"
  | "router-series-b";
type AppView = Operation | "home" | "inventory" | "history" | "locations" | "data";
type AppScreen = {
  view: AppView;
  category: ProductCategoryId | null;
  lineup: ProductLineupId | null;
  group: PrimeModelGroup | null;
  model: string | null;
  location: string | null;
  detail: number | null;
  scan: boolean;
  locationRegister: boolean;
  bulkEdit: boolean;
  serialImport: boolean;
  registerType: number | null;
  form: { type: number; editing: number | null; expected: boolean } | null;
  formSerialList: boolean;
  firmwareType: string;
  firmwareSerial: string;
};

type ProductCategory = {
  id: ProductCategoryId;
  label: string;
  description: string;
  icon: LucideIcon;
};

type ProductLineup = {
  id: ProductLineupId;
  categoryId: ProductCategoryId;
  label: string;
  description: string;
  icon: LucideIcon;
  logo?: string;
  typeNames: string[];
};

const productCategories: ProductCategory[] = [
  { id: "inverter", label: "INVERTER", description: "스트링/하이브리드 발전 장비", icon: Zap },
  { id: "mlpe", label: "MLPE", description: "모듈 단위 전력전자 장비", icon: Component },
  { id: "rtu", label: "RTU", description: "현장 통신/제어 장비", icon: Router },
  { id: "router", label: "ROUTER", description: "통신사별 Router", icon: Signal }
];

const productLineups: ProductLineup[] = [
  { id: "router-series-a", categoryId: "router", label: "통신망 A", description: "통신망 A", icon: Signal, typeNames: ["DEMO-ROUTER-01", "DEMO-ROUTER-02"] },
  { id: "router-series-b", categoryId: "router", label: "통신망 B", description: "통신망 B", icon: Signal, typeNames: ["DEMO-ROUTER-03"] },
  {
    id: "string-inverter",
    categoryId: "inverter",
    label: "STRING",
    description: "스트링 인버터",
    icon: Zap,
    typeNames: ["샘플 50kW", "샘플 60kW", "샘플 125kW"]
  },
  {
    id: "hybrid-inverter",
    categoryId: "inverter",
    label: "HYBRID",
    description: "하이브리드 인버터",
    icon: PlugZap,
    typeNames: ["샘플 하이브리드 6kW", "샘플 하이브리드 12kW", "샘플 하이브리드 25kW", "샘플 하이브리드 30kW", "샘플 배터리 A", "샘플 배터리 B", "샘플 BMS", "샘플 하이브리드 11kW", "샘플 하이브리드 20kW"]
  },
  {
    id: "mlpe-transceiver",
    categoryId: "mlpe",
    label: "Transceiver",
    description: "Transceiver",
    icon: RadioTower,
    typeNames: ["DEMO-TX-01"]
  },
  {
    id: "mlpe-optimizer",
    categoryId: "mlpe",
    label: "Optimizer",
    description: "Optimizer",
    icon: CircuitBoard,
    typeNames: ["DEMO-OPT-01"]
  },
  {
    id: "mlpe-rsd",
    categoryId: "mlpe",
    label: "Rapid Shutdown",
    description: "Rapid Shutdown",
    icon: PlugZap,
    typeNames: ["DEMO-RSD-01", "DEMO-RSD-02"]
  },
  {
    id: "mlpe-gateway",
    categoryId: "mlpe",
    label: "Gateway",
    description: "Gateway",
    icon: Link2,
    typeNames: ["DEMO-GW-01"]
  },
  {
    id: "mlpe-arc-interrupter",
    categoryId: "mlpe",
    label: "Arc Interrupter",
    description: "Arc Interrupter",
    icon: Zap,
    typeNames: ["DEMO-ARC-01"]
  },
  {
    id: "rtu-series-a",
    categoryId: "rtu",
    label: "샘플 RTU A",
    description: "샘플 RTU A",
    icon: RadioTower,
    typeNames: ["DEMO-RTU-01", "DEMO-RTU-02", "DEMO-RTU-03"]
  },
  {
    id: "rtu-series-b",
    categoryId: "rtu",
    label: "샘플 RTU B",
    description: "샘플 RTU B",
    icon: Cpu,
    typeNames: ["DEMO-RTU-04"]
  }
];

function compareInverterTypes(a: Pick<InverterType, "name">, b: Pick<InverterType, "name">) {
  const aIndex = inverterTypeOrder.indexOf(a.name);
  const bIndex = inverterTypeOrder.indexOf(b.name);
  if (aIndex !== -1 && bIndex !== -1) return aIndex - bIndex;
  if (aIndex !== -1) return -1;
  if (bIndex !== -1) return 1;
  return a.name.localeCompare(b.name);
}

function sortInverterTypes(items: InverterType[]) {
  return [...items].sort(compareInverterTypes);
}

const hangulPattern = /[\uAC00-\uD7A3]/;
const leadingLocationPrefixPattern = /^(?:\s|\(\uC8FC\)|\uFF08\uC8FC\uFF09|\u323C|\uC8FC\uC2DD\uD68C\uC0AC)+/i;
const leadingSymbolPattern = /^[^\w\uAC00-\uD7A3]+/i;

function locationSortKey(name: string) {
  const normalized = name.trim().toLocaleLowerCase("ko-KR");
  const sortName = normalized.replace(leadingLocationPrefixPattern, "").replace(leadingSymbolPattern, "");

  if (hangulPattern.test(sortName)) return { group: 0, value: sortName };
  if (sortName) return { group: 1, value: sortName };
  return { group: 2, value: normalized };
}

function sortLocations(items: RegisteredLocation[]) {
  return [...items].sort((a, b) => {
    const aKey = locationSortKey(a.name);
    const bKey = locationSortKey(b.name);
    if (aKey.group !== bKey.group) return aKey.group - bKey.group;
    return (
      aKey.value.localeCompare(bKey.value, "ko-KR", { numeric: true, sensitivity: "base" }) ||
      a.name.localeCompare(b.name, "ko-KR", { numeric: true, sensitivity: "base" })
    );
  });
}

function lineageForType(type: Pick<InverterType, "name"> | null) {
  if (!type) return null;
  const lineup = productLineups.find((item) => item.typeNames.includes(type.name));
  if (!lineup) return null;
  return { categoryId: lineup.categoryId, lineupId: lineup.id };
}

function isSalesInverter(type: Pick<InverterType, "name">) {
  return lineageForType(type)?.categoryId === "inverter" && primeGroupForTypeName(type.name) !== "battery";
}

function sortLocationProducts(models: ReturnType<typeof groupLocationDevices>["models"]) {
  const categoryRank = (type: Pick<InverterType, "name">) => {
    const index = productCategories.findIndex(category => category.id === lineageForType(type)?.categoryId);
    return index < 0 ? productCategories.length : index;
  };
  return [...models].sort((a, b) => categoryRank(a.type) - categoryRank(b.type) || compareInverterTypes(a.type, b.type) || a.id - b.id);
}

function AnimatedCapacityKw({ value, animationKey }: { value: number; animationKey: string }) {
  const animate = typeof window !== "undefined" && typeof window.requestAnimationFrame === "function" && !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const [frame, setFrame] = useState(() => ({ key: animationKey, target: value, shown: animate ? 0 : value }));
  const shown = frame.key === animationKey && frame.target === value ? frame.shown : animate ? 0 : value;
  useEffect(() => {
    if (!animate || value === 0) {
      setFrame({ key: animationKey, target: value, shown: value });
      return;
    }
    let active = true;
    let handle: number;
    let start: number | undefined;
    setFrame({ key: animationKey, target: value, shown: 0 });
    const tick = (now: number) => {
      if (!active) return;
      start ??= now;
      const progress = Math.min(1, Math.max(0, (now - start) / 650));
      setFrame({ key: animationKey, target: value, shown: value * (1 - (1 - progress) ** 3) });
      if (progress < 1) handle = window.requestAnimationFrame(tick);
    };
    handle = window.requestAnimationFrame(tick);
    return () => { active = false; window.cancelAnimationFrame(handle); };
  }, [value, animationKey, animate]);
  return <output className="capacity-value" data-target-kw={value} data-complete={shown === value} aria-label={formatCapacity(value)} aria-live="off">{formatCapacity(shown, value)}</output>;
}

function CapacityAmount({ value, animationKey }: { value: number | null; animationKey: string }) {
  return value === null ? <span className="capacity-unavailable">용량 미등록</span> : <AnimatedCapacityKw value={value} animationKey={animationKey}/>;
}

function identifierForType(type?: Pick<InverterType, "name"> | null) {
  return identifierLabels(lineageForType(type ?? null)?.categoryId === "router");
}

const emptyPayload: InverterPayload = {
  inverter_type_id: 0,
  serial_number: "",
  location: "",
  location_address: "",
  status: "inventory",
  received_date: null,
  shipped_date: null,
  installed_date: null,
  removed_date: null,
  memo: "",
  firmware_versions: []
};

function formatDate(value: string | null) {
  return value ? value : "-";
}

type DateInputProps = {
  value?: string | null;
  disabled?: boolean;
  onChange: (value: string) => void;
};

type DateParts = {
  year: string;
  month: string;
  day: string;
};

function parseDateParts(value?: string | null): DateParts {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? "");
  if (!match) return { year: "", month: "", day: "" };
  return { year: match[1], month: match[2], day: match[3] };
}

function isValidDateParts({ year, month, day }: DateParts) {
  if (year.length !== 4 || month.length !== 2 || day.length !== 2) return false;
  const date = new Date(Number(year), Number(month) - 1, Number(day));
  return date.getFullYear() === Number(year) && date.getMonth() === Number(month) - 1 && date.getDate() === Number(day);
}

function DateInput({ value, disabled, onChange }: DateInputProps) {
  const id = useId();
  const [parts, setParts] = useState<DateParts>(() => parseDateParts(value));
  const focusedRef = useRef(false);
  const latestValueRef = useRef(value);
  const monthRef = useRef<HTMLInputElement>(null);
  const dayRef = useRef<HTMLInputElement>(null);

  latestValueRef.current = value;

  useEffect(() => {
    if (!focusedRef.current) setParts(parseDateParts(value));
  }, [value]);

  function commit(nextParts: DateParts) {
    setParts(nextParts);
    onChange(isValidDateParts(nextParts) ? `${nextParts.year}-${nextParts.month}-${nextParts.day}` : "");
  }

  function setYear(rawValue: string) {
    const digits = rawValue.replace(/\D/g, "");
    const nextParts = {
      year: digits.slice(0, 4),
      month: digits.length > 4 ? digits.slice(4, 6) : parts.month,
      day: digits.length > 6 ? digits.slice(6, 8) : parts.day
    };
    commit(nextParts);
    if (nextParts.year.length === 4) monthRef.current?.focus();
  }

  function setMonth(rawValue: string) {
    const digits = rawValue.replace(/\D/g, "");
    const nextParts = { ...parts, month: digits.slice(0, 2), day: digits.length > 2 ? digits.slice(2, 4) : parts.day };
    commit(nextParts);
    if (nextParts.month.length === 2) dayRef.current?.focus();
  }

  function setDay(rawValue: string) {
    commit({ ...parts, day: rawValue.replace(/\D/g, "").slice(0, 2) });
  }

  return (
    <div
      className="split-date-input"
      data-disabled={disabled ? "true" : undefined}
      onFocusCapture={() => {
        focusedRef.current = true;
      }}
      onBlurCapture={(event) => {
        const nextTarget = event.relatedTarget;
        if (nextTarget instanceof Node && event.currentTarget.contains(nextTarget)) return;
        window.setTimeout(() => {
          focusedRef.current = false;
          setParts(parseDateParts(latestValueRef.current));
        }, 0);
      }}
    >
      <input
        id={`${id}-year`}
        disabled={disabled}
        inputMode="numeric"
        maxLength={4}
        placeholder="연도"
        value={parts.year}
        aria-label="연도"
        onChange={(event) => setYear(event.target.value)}
      />
      <span>-</span>
      <input
        ref={monthRef}
        disabled={disabled}
        inputMode="numeric"
        maxLength={2}
        placeholder="월"
        value={parts.month}
        aria-label="월"
        onChange={(event) => setMonth(event.target.value)}
      />
      <span>-</span>
      <input
        ref={dayRef}
        disabled={disabled}
        inputMode="numeric"
        maxLength={2}
        placeholder="일"
        value={parts.day}
        aria-label="일"
        onChange={(event) => setDay(event.target.value)}
      />
    </div>
  );
}

function addressForLocation(locations: RegisteredLocation[], name?: string | null) {
  if (!name) return "";
  return locations.find((location) => location.name === name)?.address ?? "";
}

function fwMap(inverter: Inverter) {
  return Object.fromEntries(
    inverter.firmware_versions.map((fw) => [
      fw.component,
      fw.component === "LCD" && fw.version && /^\d+$/.test(fw.version) ? fw.version.padStart(6, "0") : fw.version || "-"
    ])
  );
}

type RtuMemoFields = {
  modemPhone: string;
  matches: RtuInverterMatch[];
  terminationEnabled: string;
  terminationSource: string;
  note: string;
};

type RtuInverterMatch = {
  id: string;
  inverter: string;
  distance: string;
};

function createRtuMatch(inverter = "", distance = ""): RtuInverterMatch {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    inverter,
    distance
  };
}

function createBlankRtuFields(): RtuMemoFields {
  return {
    modemPhone: "",
    matches: [createRtuMatch()],
    terminationEnabled: "",
    terminationSource: "",
    note: ""
  };
}

const emptyRtuMemoFields = createBlankRtuFields();

function parseRtuMemo(memo?: string | null): RtuMemoFields {
  const fields = createBlankRtuFields();
  const text = memo?.trim() ?? "";
  if (!text) return fields;
  if (!text.includes("[RTU 정보]")) return { ...fields, note: text };

  const noteLines: string[] = [];
  let inNote = false;
  const matchMap = new Map<number, RtuInverterMatch>();

  function getMatch(index: number) {
    const existing = matchMap.get(index);
    if (existing) return existing;
    const next = createRtuMatch();
    matchMap.set(index, next);
    return next;
  }

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line === "[RTU 정보]") continue;
    if (line === "[메모]") {
      inNote = true;
      continue;
    }
    if (inNote) {
      noteLines.push(rawLine);
      continue;
    }

    const separatorIndex = line.indexOf(":");
    if (separatorIndex === -1) continue;
    const key = line.slice(0, separatorIndex).trim();
    const value = line.slice(separatorIndex + 1).trim();
    if (key === "모뎀 유심 전화번호" || key === "모뎀 정보") fields.modemPhone = value;
    if (key === "종단저항 활성화") fields.terminationEnabled = value;
    if (key === "종단저항 설정 위치") fields.terminationSource = value;

    const matchKey = key.match(/^매칭 인버터(?:\s+(\d+))?$/);
    if (matchKey) {
      getMatch(Number(matchKey[1] ?? "1")).inverter = value;
      continue;
    }

    const distanceKey = key.match(/^(?:결선 거리|거리)(?:\s+(\d+))?$/);
    if (distanceKey) {
      getMatch(Number(distanceKey[1] ?? "1")).distance = value;
    }
  }

  fields.matches = Array.from(matchMap.entries())
    .sort(([a], [b]) => a - b)
    .map(([, match]) => match)
    .filter((match) => match.inverter.trim() || match.distance.trim());
  if (fields.matches.length === 0) fields.matches = [createRtuMatch()];
  fields.note = noteLines.join("\n").trim();
  return fields;
}

function formatRtuMemo(fields: RtuMemoFields) {
  const lines: string[] = ["[RTU 정보]"];
  if (fields.modemPhone.trim()) lines.push(`모뎀 유심 전화번호: ${fields.modemPhone.trim()}`);
  if (fields.terminationEnabled) lines.push(`종단저항 활성화: ${fields.terminationEnabled}`);
  if (fields.terminationSource) lines.push(`종단저항 설정 위치: ${fields.terminationSource}`);
  fields.matches
    .filter((match) => match.inverter.trim() || match.distance.trim())
    .forEach((match, index) => {
      const number = index + 1;
      if (match.inverter.trim()) lines.push(`매칭 인버터 ${number}: ${match.inverter.trim()}`);
      if (match.distance.trim()) lines.push(`결선 거리 ${number}: ${match.distance.trim()}`);
    });

  const note = fields.note.trim();
  if (note) lines.push("", "[메모]", note);
  return lines.length > 1 ? lines.join("\n") : note;
}

function normalizeSerialInput(value: string) {
  const extracted = extractSerialNumber(value);
  if (extracted) return extracted;
  return value.trim().toUpperCase().replace(/\s+/g, "");
}

function stripHangul(value: string) {
  return value.replace(/[\u1100-\u11ff\u3130-\u318f\ua960-\ua97f\uac00-\ud7af\ud7b0-\ud7ff]/g, "");
}

function buildPayloadFromInverter(inverter: Inverter, selectedType: InverterType): InverterPayload {
  const versions = fwMap(inverter);
  return {
    inverter_type_id: inverter.inverter_type_id,
    serial_number: inverter.serial_number,
    location: inverter.location ?? "",
    location_address: inverter.location_address ?? "",
    status: inverter.status,
    received_date: inverter.received_date,
    shipped_date: inverter.shipped_date,
    installed_date: inverter.installed_date,
    removed_date: inverter.removed_date,
    memo: inverter.memo ?? "",
    firmware_versions: firmwareComponents(selectedType.name).map((component) => ({
      component,
      version: versions[component] === "-" ? "" : versions[component] ?? ""
    }))
  };
}

function inverterMatchOptionLabel(inverter: Inverter) {
  const typeName = inverter.inverter_type.name;
  const displayName = displayTypeName(typeName);
  const typeLabel =
    typeName === "샘플 50kW"
      ? "50kW"
      : typeName === "샘플 125kW"
        ? "125kW"
        : typeName === "샘플 하이브리드 12kW"
          ? "하이브리드 12kW"
          : typeName === "샘플 하이브리드 25kW"
            ? "하이브리드 25kW"
            : typeName;
  const modelText = displayName === typeName ? typeLabel : `${typeLabel} (${displayName})`;
  return [inverter.serial_number, modelText, inverter.location].filter(Boolean).join(" / ");
}

function isRtuMatchCandidate(item: Inverter) {
  const type = item.inverter_type;
  const excludedLineup = productLineups.some(
    (lineup) => lineup.categoryId !== "inverter" && lineup.typeNames.includes(type.name)
  );
  return !excludedLineup && !/^(MLPE|RTU)(?:-|$)/i.test(type.model_code);
}

function sortRtuMatchCandidates(items: Inverter[], selectedLocation: string) {
  const preferredLocation = selectedLocation.trim();
  return [...items].sort((a, b) => {
    const aLocation = a.location?.trim() ?? "";
    const bLocation = b.location?.trim() ?? "";
    if (preferredLocation) {
      const priority = Number(bLocation === preferredLocation) - Number(aLocation === preferredLocation);
      if (priority) return priority;
    }
    const aKey = locationSortKey(aLocation);
    const bKey = locationSortKey(bLocation);
    return (
      aKey.group - bKey.group ||
      aKey.value.localeCompare(bKey.value, "ko-KR", { numeric: true, sensitivity: "base" }) ||
      aLocation.localeCompare(bLocation, "ko-KR", { numeric: true, sensitivity: "base" }) ||
      a.serial_number.localeCompare(b.serial_number, "ko-KR", { numeric: true, sensitivity: "base" })
    );
  });
}

function RtuMatchSelect({ items, value, selectedLocation, disabled, matchNumber, onChange }: {
  items: Inverter[];
  value: string;
  selectedLocation: string;
  disabled: boolean;
  matchNumber: number;
  onChange: (value: string) => void;
}) {
  const [typeFilter, setTypeFilter] = useState("");
  const candidates = useMemo(
    () => sortRtuMatchCandidates(items.filter(isRtuMatchCandidate), selectedLocation),
    [items, selectedLocation]
  );
  const types = useMemo(() => sortInverterTypes(Array.from(new Map(candidates.map((item) => [
    item.inverter_type_id,
    { ...item.inverter_type, id: item.inverter_type_id, inverter_count: 0 }
  ])).values())), [candidates]);
  const filtered = candidates.filter((item) => !typeFilter || String(item.inverter_type_id) === typeFilter);
  const currentIsVisible = filtered.some((item) => inverterMatchOptionLabel(item) === value);

  return (
    <div className="rtu-match-select">
      <label>
        품목 필터 {matchNumber}
        <select disabled={disabled} value={typeFilter} onChange={(event) => {
          const nextFilter = event.target.value;
          setTypeFilter(nextFilter);
          if (value && nextFilter && !candidates.some((item) =>
            String(item.inverter_type_id) === nextFilter && inverterMatchOptionLabel(item) === value
          )) onChange("");
        }}>
          <option value="">전체 품목</option>
          {types.map((type) => <option key={type.id} value={type.id}>{displayTypeName(type.name)}</option>)}
        </select>
      </label>
      <label>
        매칭 인버터 {matchNumber}
        <select disabled={disabled} value={value} onChange={(event) => onChange(event.target.value)}>
          <option value="">{filtered.length ? "설치된 인버터 선택" : "선택 가능한 인버터 없음"}</option>
          {filtered.map((item) => {
            const label = inverterMatchOptionLabel(item);
            return <option key={item.id} value={label}>{label}</option>;
          })}
          {value && !currentIsVisible && <option value={value} disabled>{value} (기존 매칭 · 선택 불가)</option>}
        </select>
      </label>
    </div>
  );
}

export default function App() {
  const [activeView, setActiveView] = useState<AppView>("home");
  const readOnly = false;
  const [operation, setOperation] = useState<Operation | null>(null);
  const [scanOpen, setScanOpen] = useState(false);
  const [revision, setRevision] = useState(0);
  const [modelInverters, setModelInverters] = useState<Inverter[]>([]);
  const [modelInvertersTypeId, setModelInvertersTypeId] = useState<number | null>(null);
  const [types, setTypes] = useState<InverterType[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<ProductCategoryId | null>(null);
  const [selectedLineup, setSelectedLineup] = useState<ProductLineupId | null>(null);
  const [selectedPrimeGroup, setSelectedPrimeGroup] = useState<PrimeModelGroup | null>(null);
  const [selectedStoredType, setSelectedType] = useState<InverterType | null>(null);
  const [selectedCatalogModel, setSelectedCatalogModel] = useState<string | null>(null);
  const [resolvingRegistrationType, setResolvingRegistrationType] = useState(false);
  // Resolve the latest catalog choice against newly arrived types on every render.
  const selectedType = selectedStoredType ?? types.find(type => type.name === selectedCatalogModel) ?? null;
  const [inverters, setInverters] = useState<Inverter[]>([]);
  const [installedInverterOptions, setInstalledInverterOptions] = useState<Inverter[]>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [locations, setLocations] = useState<RegisteredLocation[]>([]);
  const [selectedLocation, setSelectedLocation] = useState<RegisteredLocation | null>(null);
  const locationButtons = useRef(new Map<string, HTMLButtonElement>());
  const locationReturnFocus = useRef<string | null>(null);
  const [filterLocations, setFilterLocations] = useState<RegisteredLocation[]>([]);
  const [search, setSearch] = useState("");
  const [locationFilter, setLocationFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [showFirmwareColumn, setShowFirmwareColumn] = useState(false);
  const [loading, setLoading] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [formSerialListOpen, setFormSerialListOpen] = useState(false);
  const [registrationType, setRegistrationType] = useState<InverterType | null>(null);
  const [registrationExpected, setRegistrationExpected] = useState(false);
  const [locationRegisterOpen, setLocationRegisterOpen] = useState(false);
  const [bulkEditOpen, setBulkEditOpen] = useState(false);
  const [serialImportOpen, setSerialImportOpen] = useState(false);
  const [registerMenuOpen, setRegisterMenuOpen] = useState(false);
  const [registerTypeId, setRegisterTypeId] = useState<number | null>(null);
  const [editingInverter, setEditingInverter] = useState<Inverter | null>(null);
  const [detailInverter, setDetailInverter] = useState<Inverter | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [firmwareSelection, setFirmwareSelection] = useState({ typeId: "", serialId: "" });
  const registerMenuRef = useRef<HTMLDivElement>(null);
  const inventoryRequest = useRef(0);
  const locationRequest = useRef(0);
  const detailGeneration = useRef(0);
  const productionSaves = useRef(new Map<number, symbol>());
  const registrationAttempt = useRef(0);
  const registrationInFlight = useRef(false);
  const typeListRequest = useRef(0);
  const latestTypes = useRef<InverterType[]>([]);
  const createdTypes = useRef(new Map<number, InverterType>());
  const detailCache = useRef(new Map<number, Inverter>());
  const navigationEpoch = useRef(0);
  const renderedNavigationEpoch = navigationEpoch.current;
  const screenHistory = useRef<ReturnType<typeof createScreenHistory<AppScreen>> | null>(null);
  const screen: AppScreen = {
    view: activeView, category: selectedCategory, lineup: selectedLineup, group: selectedPrimeGroup,
    model: selectedType?.name ?? selectedCatalogModel, location: activeView === "locations" ? selectedLocation?.name ?? null : null,
    detail: detailInverter?.id ?? null, scan: scanOpen, locationRegister: locationRegisterOpen,
    bulkEdit: bulkEditOpen, serialImport: serialImportOpen, registerType: serialImportOpen ? registerTypeId : null,
    form: formOpen && (editingInverter ? selectedType : registrationType) ? { type: (editingInverter ? selectedType : registrationType)!.id, editing: editingInverter?.id ?? null, expected: registrationExpected } : null,
    formSerialList: formOpen && formSerialListOpen,
    firmwareType: activeView === "data" ? firmwareSelection.typeId : "", firmwareSerial: activeView === "data" ? firmwareSelection.serialId : "",
  };
  const currentScreen = useRef(screen);
  currentScreen.current = screen;
  const currentInventoryQuery = useRef({ search, location: locationFilter, status: statusFilter });
  currentInventoryQuery.current = { search, location: locationFilter, status: statusFilter };
  const restoreScreen = useRef<(value: AppScreen) => void>(() => {});
  restoreScreen.current = value => {
    navigationEpoch.current += 1;
    registrationAttempt.current += 1;
    const type = latestTypes.current.find(item => item.name === value.model) ?? null;
    if (value.model !== (selectedType?.name ?? selectedCatalogModel)) {
      inventoryRequest.current += 1;
      setInverters([]); setModelInverters([]); setModelInvertersTypeId(null); setLoading(false);
    }
    setActiveView(readOnly && ["receive", "ship", "move"].includes(value.view) ? "home" : value.view);
    setSelectedCategory(value.category); setSelectedLineup(value.lineup); setSelectedPrimeGroup(value.group);
    setSelectedType(type); setSelectedCatalogModel(!type && value.model === "샘플 배터리 A" ? value.model : null);
    locationReturnFocus.current = selectedLocation?.name ?? null;
    setSelectedLocation(value.view === "locations" ? locations.find(item => item.name === value.location) ?? null : null);
    detailGeneration.current += 1;
    setDetailInverter(value.detail === null ? null : detailCache.current.get(value.detail) ?? null);
    setScanOpen(value.scan); setLocationRegisterOpen(!readOnly && value.locationRegister);
    setBulkEditOpen(!readOnly && value.bulkEdit); setSerialImportOpen(!readOnly && value.serialImport);
    setRegisterTypeId(value.registerType);
    const formType = value.form ? latestTypes.current.find(item => item.id === value.form!.type) ?? null : null;
    const editing = value.form?.editing ? detailCache.current.get(value.form.editing) ?? null : null;
    setRegistrationType(formType); setEditingInverter(editing);
    setRegistrationExpected(value.form?.expected ?? false);
    setFormOpen(!readOnly && Boolean(formType) && (!value.form?.editing || Boolean(editing)));
    setFormSerialListOpen(!readOnly && Boolean(formType) && value.formSerialList);
    setRegisterMenuOpen(false);
    setFirmwareSelection({ typeId: value.firmwareType, serialId: value.firmwareSerial });
  };
  useEffect(() => {
    if (typeof window === "undefined" || !window.history || typeof window.addEventListener !== "function") return;
    const controller = createScreenHistory(window, currentScreen.current, value => restoreScreen.current(value));
    screenHistory.current = controller;
    return () => { controller.dispose(); screenHistory.current = null; };
  }, []);
  const screenKey = JSON.stringify(screen);
  useEffect(() => { screenHistory.current?.replace(currentScreen.current); }, [screenKey]);
  useEffect(() => { screenHistory.current?.reset(currentScreen.current); }, []);
  function navigate(change: Partial<AppScreen>, apply: () => void) {
    screenHistory.current?.replace(currentScreen.current);
    const next = { ...currentScreen.current, ...change };
    if (screenHistory.current && !screenHistory.current.push(next)) return;
    if (JSON.stringify(next) !== JSON.stringify(currentScreen.current)) navigationEpoch.current += 1;
    apply();
  }
  function dismissScreen(fallback: () => void) {
    if (!screenHistory.current?.back()) fallback();
  }
  function navigateView(view: AppView) {
    navigate({ view, location: null, detail: null, scan: false, locationRegister: false, bulkEdit: false, serialImport: false, registerType: null, form: null, formSerialList: false }, () => {
      setActiveView(view); setSelectedLocation(null); closeDetail(); setScanOpen(false);
      setLocationRegisterOpen(false); setBulkEditOpen(false); setSerialImportOpen(false);
      setFormOpen(false); setEditingInverter(null); setRegistrationType(null);
      setFormSerialListOpen(false);
      if (view !== "data") setFirmwareSelection({ typeId: "", serialId: "" });
    });
  }
  const detailSession = detailGeneration.current;

  useEffect(() => {
    if (activeView !== "locations") {
      setSelectedLocation(null);
      locationReturnFocus.current = null;
    }
  }, [activeView]);
  useEffect(() => {
    if (!selectedLocation && activeView === "locations" && locationReturnFocus.current) {
      locationButtons.current.get(locationReturnFocus.current)?.focus();
      locationReturnFocus.current = null;
    }
  }, [selectedLocation, activeView]);

  useEffect(() => () => { registrationAttempt.current += 1; }, [activeView, selectedCategory, selectedLineup, selectedPrimeGroup, selectedType?.name ?? selectedCatalogModel]);

  function openDetailState(item: Inverter) {
    detailCache.current.set(item.id, item);
    detailGeneration.current += 1;
    setDetailInverter(item);
  }

  function openDetail(item: Inverter) {
    navigate({ detail: item.id }, () => openDetailState(item));
  }

  function closeDetail() {
    detailGeneration.current += 1;
    setDetailInverter(null);
  }

  async function saveProductionDate(id: number, value: string|null, session: number) {
    const request = Symbol();
    productionSaves.current.set(id, request);
    try {
      const updated = await updateInverter(id, {production_date: value});
      if (productionSaves.current.get(id) !== request) return;
      // Production date does not affect list membership; preserve current filters and metadata.
      setInverters(current => current.map(item => mergeProductionDate(item, updated)));
      setModelInverters(current => current.map(item => mergeProductionDate(item, updated)));
      setDetailInverter(current => session === detailGeneration.current && current ? mergeProductionDate(current, updated) : current);
      const cached = detailCache.current.get(id);
      if (cached) detailCache.current.set(id, mergeProductionDate(cached, updated));
    } finally {
      if (productionSaves.current.get(id) === request) productionSaves.current.delete(id);
    }
  }

  useEffect(() => { if (!notice) return; const timer = setTimeout(() => setNotice(null), 4000); return () => clearTimeout(timer); }, [notice]);

  async function operationSaved(message: string) {
    setOperation(null);
    setNotice(message);
    setRevision(current => current + 1);
    await refreshCurrentLists();
  }
  function openSerial(item: Inverter) {
    if (renderedNavigationEpoch !== navigationEpoch.current) return;
    const type = types.find(type => type.id === item.inverter_type_id);
    if (!type) return;
    const lineage = lineageForType(type);
    navigate({ category: lineage?.categoryId ?? null, lineup: lineage?.lineupId ?? null, group: primeGroupForTypeName(type.name), model: type.name, detail: item.id, scan: false }, () => {
    setSelectedCategory(lineage?.categoryId ?? null);
    setSelectedLineup(lineage?.lineupId ?? null);
    setSelectedPrimeGroup(primeGroupForTypeName(type.name));
    setSelectedCatalogModel(null);
    setSelectedType(type);
    openDetailState(item);
    setScanOpen(false);
    });
  }

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const sortedLocations = useMemo(() => sortLocations(locations), [locations]);
  const sortedFilterLocations = useMemo(() => sortLocations(filterLocations), [filterLocations]);
  const allVisibleSelected = inverters.length > 0 && inverters.every((item) => selectedIdSet.has(item.id));
  const categoryLineups = selectedCategory
    ? productLineups.filter((lineup) => lineup.categoryId === selectedCategory)
    : [];
  const selectedLineupConfig = productLineups.find((lineup) => lineup.id === selectedLineup) ?? null;
  const lineupTypes = selectedCategory === "rtu"
    ? types.filter(type => categoryLineups.some(lineup => lineup.typeNames.includes(type.name)))
    : selectedLineup === "hybrid-inverter" ? primeModelsForGroup(types, selectedPrimeGroup)
    : selectedLineupConfig ? types.filter(type => selectedLineupConfig.typeNames.includes(type.name)) : [];
  const modelChoices = selectedLineup === "hybrid-inverter"
    ? primeProductModels(types, selectedPrimeGroup)
    : lineupTypes.map(type => ({ name: type.name, type }));
  const registerType = types.find(type => type.id === registerTypeId) ?? selectedType ?? types[0] ?? null;
  const formType = editingInverter ? selectedType : registrationType;
  const identifier = identifierForType(selectedType);
  const workflowInteractionBlocked = Boolean(formOpen || resolvingRegistrationType || scanOpen || locationRegisterOpen || bulkEditOpen || serialImportOpen || detailInverter);

  async function refreshTypes() {
    const request = ++typeListRequest.current;
    const receivedTypes = await getInverterTypes();
    if (request !== typeListRequest.current) return latestTypes.current;
    const byId = new Map(receivedTypes.map(type => [type.id, type]));
    // A successful POST is authoritative until a subsequent list includes it.
    for (const [id, type] of createdTypes.current) {
      if (byId.has(id)) createdTypes.current.delete(id);
      else byId.set(id, type);
    }
    const nextTypes = sortInverterTypes([...byId.values()]);
    latestTypes.current = nextTypes;
    setTypes(nextTypes);
    setSelectedType((current) => {
      if (!current) return null;
      return nextTypes.find((type) => type.id === current.id) ?? null;
    });
    return nextTypes;
  }

  async function refreshLocations(type = selectedType) {
    const request = ++locationRequest.current;
    if (!type) {
      const nextLocations = await getLocations();
      if (request !== locationRequest.current) return;
      setLocations(sortLocations(nextLocations));
      setFilterLocations([]);
      return;
    }
    const [nextLocations, nextFilterLocations] = await Promise.all([
      getLocations(),
      getLocations({ inverterTypeId: type.id, actualOnly: true })
    ]);
    if (request !== locationRequest.current) return;
    setLocations(sortLocations(nextLocations));
    setFilterLocations(sortLocations(nextFilterLocations));
  }

  async function refreshInverters(
    type = selectedType,
    keyword = search,
    location = locationFilter,
    status = statusFilter
  ) {
    const request = ++inventoryRequest.current;
    if (!type) {
      setInverters([]);
      setModelInverters([]);
      setModelInvertersTypeId(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const all = await getInverters({ inverterTypeId: type.id });
      const filtered = keyword || location || status ? await getInverters({ inverterTypeId: type.id, search: keyword, location, status }) : all;
      if (request !== inventoryRequest.current) return;
      setModelInverters(all);
      setModelInvertersTypeId(type.id);
      for (const item of all) if (detailCache.current.has(item.id)) detailCache.current.set(item.id, item);
      setInverters(filtered.filter(item => item.status !== "expected"));
    } catch (err) {
      if (request === inventoryRequest.current) setError(err instanceof Error ? err.message : "목록을 불러오지 못했습니다.");
    } finally {
      if (request === inventoryRequest.current) setLoading(false);
    }
  }

  async function refreshCurrentLists(catalog = true) {
    if (catalog) await refreshTypes();
    const type = latestTypes.current.find(item => item.name === currentScreen.current.model) ?? null;
    const query = currentInventoryQuery.current;
    await Promise.all([refreshLocations(type), refreshInverters(type, query.search, query.location, query.status)]);
  }

  useEffect(() => {
    refreshTypes().catch((err) => setError(err instanceof Error ? err.message : "초기 데이터를 불러오지 못했습니다."));
  }, []);

  useEffect(() => {
    setSelectedIds([]);
    setLocationFilter("");
    setStatusFilter("");
    setRegisterMenuOpen(false);
    refreshLocations().catch((err) => setError(err instanceof Error ? err.message : "위치 목록을 불러오지 못했습니다."));
    refreshInverters(selectedType, search, "", "").catch((err) => setError(err instanceof Error ? err.message : "목록을 불러오지 못했습니다."));
  }, [selectedType?.id]);

  useEffect(() => {
    if (!registerMenuOpen) return;

    function closeRegisterMenu(event: PointerEvent) {
      if (!registerMenuRef.current?.contains(event.target as Node)) {
        setRegisterMenuOpen(false);
      }
    }

    document.addEventListener("pointerdown", closeRegisterMenu);
    return () => document.removeEventListener("pointerdown", closeRegisterMenu);
  }, [registerMenuOpen]);

  useEffect(() => {
    if (!formOpen || !formType || !isRtuTypeName(formType.name)) {
      setInstalledInverterOptions([]);
      return;
    }

    getInverters({ status: "running" })
      .then((items) => setInstalledInverterOptions(items.filter(isRtuMatchCandidate)))
      .catch(() => setInstalledInverterOptions([]));
  }, [formOpen, formType?.id]);

  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSelectedIds([]);
    await refreshInverters();
  }

  async function handleLocationFilter(value: string) {
    setLocationFilter(value);
    setSelectedIds([]);
    await refreshInverters(selectedType, search, value, statusFilter);
  }

  async function handleStatusFilter(value: string) {
    setStatusFilter(value);
    setSelectedIds([]);
    await refreshInverters(selectedType, search, locationFilter, value);
  }

  async function toggleModelStatus(value: string) {
    const next = statusFilter === value ? "" : value;
    setStatusFilter(next);
    setSearch("");
    setLocationFilter("");
    setSelectedIds([]);
    await refreshInverters(selectedType, "", "", next);
  }

  function toggleAllVisible(checked: boolean) {
    setSelectedIds(current => checked ? inverters.map(item => item.id) : current.filter(id => !inverters.some(item => item.id === id)));
  }

  function toggleOne(id: number, checked: boolean) {
    setSelectedIds((current) => {
      if (checked) return Array.from(new Set([...current, id]));
      return current.filter((item) => item !== id);
    });
  }

  async function openCreateForm(expected = false) {
    if (readOnly || registrationInFlight.current) return;
    setRegistrationExpected(expected);
    setFormSerialListOpen(false);
    setEditingInverter(null);
    setRegistrationType(null);
    if (!selectedType && selectedCatalogModel) {
      const attempt = ++registrationAttempt.current;
      registrationInFlight.current = true;
      setResolvingRegistrationType(true);
      setError(null);
      try {
        const identity = await createInverterType({ name: selectedCatalogModel, model_code: "BATTERY", power_kw: null, description: batteryModelSubtitles[displayTypeName(selectedCatalogModel)] ?? null });
        if (attempt !== registrationAttempt.current) return;
        const type = latestTypes.current.find(item => item.id === identity.id)
          ?? (await refreshTypes()).find(item => item.id === identity.id);
        if (attempt !== registrationAttempt.current) return;
        if (!type) throw new Error("모델 정보를 확인하지 못했습니다. 다시 시도해 주세요.");
        createdTypes.current.set(type.id, type);
        const nextTypes = sortInverterTypes([...latestTypes.current.filter(item => item.id !== type.id && item.name !== type.name), type]);
        latestTypes.current = nextTypes;
        setTypes(nextTypes);
        setSelectedType(type);
        setSelectedCatalogModel(null);
        setRegisterTypeId(type.id);
        setRegistrationType(type);
        navigate({ model: type.name, form: { type: type.id, editing: null, expected } }, () => setFormOpen(true));
      } catch (err) {
        if (attempt === registrationAttempt.current) setError(err instanceof Error ? err.message : "모델 정보를 불러오지 못했습니다.");
      } finally {
        registrationInFlight.current = false;
        setResolvingRegistrationType(false);
      }
      return;
    }
    const type = selectedType ?? registerType;
    if (!type) {
      setError("모델을 선택해 주세요.");
      return;
    }
    setRegisterTypeId(type.id);
    setRegistrationType(type);
    navigate({ form: { type: type.id, editing: null, expected } }, () => setFormOpen(true));
  }

  function openBarcodeRegister() {
    setRegisterMenuOpen(false);
    navigate({ serialImport: true, registerType: registerType?.id ?? null }, () => setSerialImportOpen(true));
  }

  function openManualRegister() {
    setRegisterMenuOpen(false);
    openCreateForm();
  }

  function selectCategory(categoryId: ProductCategoryId) {
    navigate({ category: categoryId, lineup: null, group: null, model: null }, () => {
    setRegisterTypeId(null);
    setSelectedCategory(categoryId);
    setSelectedLineup(null);
    setSelectedPrimeGroup(null);
    setSelectedCatalogModel(null);
    setSelectedType(null);
    setInverters([]);
    setSelectedIds([]);
    setFilterLocations([]);
    setLocationFilter("");
    setStatusFilter("");
    setNotice(null);
    });
  }

  function selectLineup(lineupId: ProductLineupId) {
    navigate({ lineup: lineupId, group: null, model: null }, () => {
    setRegisterTypeId(null);
    setSelectedLineup(lineupId);
    setSelectedPrimeGroup(null);
    setSelectedCatalogModel(null);
    setSelectedType(null);
    setInverters([]);
    setSelectedIds([]);
    setFilterLocations([]);
    setLocationFilter("");
    setStatusFilter("");
    setNotice(null);
    });
  }

  function selectPrimeGroup(group: PrimeModelGroup) {
    navigate({ lineup: "hybrid-inverter", group, model: null }, () => {
      setRegisterTypeId(null); setSelectedLineup("hybrid-inverter"); setSelectedPrimeGroup(group);
      setSelectedCatalogModel(null); setSelectedType(null); setInverters([]); setSelectedIds([]);
      setFilterLocations([]); setLocationFilter(""); setStatusFilter(""); setNotice(null);
    });
  }

  function selectProductModel(choice: { name: string; type: InverterType | null }) {
    navigate({ model: choice.name }, () => {
    if (choice.type) {
      setSelectedCatalogModel(null);
      setSelectedType(choice.type);
      return;
    }
    // Catalog-only models have no database ID and never become registration targets.
    inventoryRequest.current += 1;
    setSelectedCatalogModel(choice.name);
    setSelectedType(null);
    setInverters([]);
    setModelInverters([]);
    setSelectedIds([]);
    setLoading(false);
    });
  }

  function openEditForm(inverter: Inverter) {
    navigate({ detail: null, form: { type: inverter.inverter_type_id, editing: inverter.id, expected: registrationExpected }, formSerialList: false }, () => {
    setEditingInverter(inverter);
    closeDetail();
    setFormOpen(true);
    setFormSerialListOpen(false);
    });
  }

  function openLocationRegister() {
    setRegisterMenuOpen(false);
    navigate({ locationRegister: true }, () => setLocationRegisterOpen(true));
  }

  function handleDemoReset() {
    resetDemo();
    window.location.reload();
  }

  async function handleSubmit(payload: InverterPayload | InverterPayload[]) {
    const epoch = navigationEpoch.current;
    if (editingInverter) {
      const updated = await updateInverter(editingInverter.id, Array.isArray(payload) ? payload[0] : payload);
      detailCache.current.set(updated.id, updated);
    } else {
      const payloads = Array.isArray(payload) ? payload : [payload];
      for (const item of payloads) {
        await createInverter(item);
      }
    }
    if (epoch === navigationEpoch.current) {
      setFormOpen(false);
      setEditingInverter(null);
      setRegistrationType(null);
    }
    setNotice("품목이 저장되었습니다.");
    setRevision(current => current + 1);
    await refreshCurrentLists();
  }

  async function handleBulkSubmit(payload: BulkUpdatePayload) {
      const epoch = navigationEpoch.current;
      await bulkUpdateInverters(payload);
      if (epoch === navigationEpoch.current) {
        setBulkEditOpen(false);
        setSelectedIds([]);
      }
      await refreshCurrentLists();
  }

  async function handleSerialBatchSubmit(payload: SerialBatchPayload) {
    const epoch = navigationEpoch.current;
    await createInvertersFromSerials(payload);
    if (epoch === navigationEpoch.current) setSerialImportOpen(false);
    await refreshCurrentLists();
  }

  async function handleUnifiedPhotoSubmit(payload: {
    createPayload?: SerialBatchPayload;
    statusPayload?: SerialStatusBatchPayload;
  }) {
    const epoch = navigationEpoch.current;
    if (payload.createPayload) {
      await createInvertersFromSerials(payload.createPayload);
    }
    if (payload.statusPayload) {
      await updateInvertersStatusFromSerials(payload.statusPayload);
    }
    if (epoch === navigationEpoch.current) setSerialImportOpen(false);
    await refreshCurrentLists();
  }

  async function handleBulkDelete() {
    if (selectedIds.length === 0) return;
    const ok = window.confirm(`선택한 ${selectedIds.length}대의 인버터 정보를 삭제할까요?`);
    if (!ok) return;
    const epoch = navigationEpoch.current;

    setLoading(true);
    setError(null);
    try {
      await bulkDeleteInverters(selectedIds);
      for (const id of selectedIds) detailCache.current.delete(id);
      if (epoch === navigationEpoch.current) setSelectedIds([]);
      await refreshCurrentLists();
    } catch (err) {
      if (epoch === navigationEpoch.current) setError(err instanceof Error ? err.message : "삭제하지 못했습니다.");
    } finally {
      if (epoch === navigationEpoch.current) setLoading(false);
    }
  }

  async function handleLocationSubmit(payload: { name: string; address?: string | null }) {
    const epoch = navigationEpoch.current;
    await createLocation(payload);
    setSelectedLocation(current => current?.name === payload.name.trim() ? null : current);
    if (epoch === navigationEpoch.current) setLocationRegisterOpen(false);
    await refreshCurrentLists(false);
  }

  async function handleLocationUpdate(
    location: RegisteredLocation,
    payload: { name: string; address?: string | null }
  ) {
    await updateLocation({ id: location.id, currentName: location.name }, payload);
    setSelectedLocation(current => current && (current.name === location.name || (location.id !== null && current.id === location.id)) ? null : current);
    await refreshCurrentLists(false);
  }

  async function handleLocationDelete(id: number) {
    await deleteLocation(id);
    setSelectedLocation(current => current?.id === id ? null : current);
    await refreshCurrentLists(false);
  }

  const productSalesCount = selectedType ? soldModelCount(modelInverters, selectedType.id) : 0;
  const productSalesCapacity = productSalesCount ? capacityKw(selectedType?.power_kw, productSalesCount) : 0;

  return (
    <main className={`app-shell ${readOnly ? "read-only" : ""}`}>
      <aside className="sidebar" aria-label="주 메뉴">
        <button className="sidebar-brand" onClick={() => navigateView("home")}><strong className="demo-wordmark">INVENTORY</strong><span className="app-title">Inventory Manager</span></button>
        <nav>{([{ view: "home", label: "홈", icon: House }, { view: "inventory", label: "제품", icon: Package },
          { op: "receive", label: "입고", icon: LogIn }, { op: "ship", label: "출고", icon: LogOut }, { op: "move", label: "이동", icon: ArrowDownUp },
          { view: "history", label: "이력", icon: History }, { view: "locations", label: "위치", icon: Compass }, { view: "data", label: "데이터", icon: Database }] as const).map(item =>
          <button key={item.label} disabled={"op" in item && readOnly} className={("view" in item ? activeView === item.view : activeView === item.op) ? "active" : ""} onClick={() => "op" in item ? navigateView(item.op) : navigateView(item.view)}><AnimatedIcon icon={item.icon} /><span>{item.label}</span></button>)}</nav>
        <div className="sidebar-session"><button className="secondary-button" onClick={handleDemoReset}><AnimatedIcon icon={LogOut} size={22} /><span>샘플 초기화</span></button></div>
      </aside>
      <header className="mobile-header glass"><button className="mobile-brand" onClick={() => navigateView("home")}><strong className="demo-wordmark">INVENTORY</strong></button><button className="secondary-button" onClick={handleDemoReset}><AnimatedIcon icon={LogOut} size={20} />샘플 초기화</button></header>
      <nav className="mobile-dock glass" aria-label="하단 메뉴">{([{view:"home",label:"홈",icon:House},{view:"inventory",label:"제품",icon:Package},{view:"receive",label:"입고",icon:LogIn},{view:"ship",label:"출고",icon:LogOut}] as const).map(item=><button key={item.view} className={activeView===item.view?"active":""} disabled={readOnly && ["receive","ship"].includes(item.view)} onClick={()=>navigateView(item.view)}><AnimatedIcon icon={item.icon} size={23}/><span>{item.label}</span></button>)}</nav>

      {error && (
        <div className="notice" role="alert">
          {error}
        </div>
      )}

      {notice && !error && <Toast key={notice} message={notice} />}

      {activeView === "home" ? <Home readOnly={readOnly} onOperation={navigateView} onScan={() => navigate({scan:true},()=>setScanOpen(true))} onNavigate={navigateView} revision={revision} /> : (["receive", "ship", "move"] as string[]).includes(activeView) && !readOnly ? <OperationForm key={activeView === "move" ? "move" : `${activeView}-${revision}`} mode="page" readOnly={readOnly} interactionBlocked={workflowInteractionBlocked} operation={activeView as Operation} types={types} locations={sortedLocations} onClose={() => dismissScreen(()=>navigateView("home"))} onSaved={operationSaved} onExpected={() => openCreateForm(true)} /> : activeView === "history" ? <HistoryPage onOpen={openSerial} revision={revision} /> : activeView === "locations" ? <section className="glass location-page"><div className="list-toolbar"><h1>위치</h1>{!readOnly && !selectedLocation && <button className="secondary-button" onClick={openLocationRegister}>위치 추가</button>}</div>{selectedLocation ? <LocationDetailView key={`${selectedLocation.id ?? "legacy"}:${selectedLocation.name}`} location={selectedLocation} revision={revision}/> : <ul className="location-list">{sortedLocations.map(l => <li key={l.name}><button className="location-name-link" type="button" disabled={!l.name.trim()} ref={node => { if (node) locationButtons.current.set(l.name, node); else locationButtons.current.delete(l.name); }} onClick={() => navigate({location:l.name},()=>setSelectedLocation(l))}><strong>{l.name}</strong></button><span>{l.address || "주소 미입력"}</span></li>)}</ul>}</section> : activeView === "data" ? <><div className="page-heading"><h1>데이터</h1></div><FirmwareManager types={types} readOnly={readOnly} onSaved={setNotice} selection={firmwareSelection} onSelectionChange={next=>navigate({firmwareType:next.typeId,firmwareSerial:next.serialId},()=>setFirmwareSelection(next))}/></> : activeView === "inventory" ? (
        <>
          <section className="product-category-grid" aria-label="제품군 선택">
            {productCategories.map((category) => {
              const Icon = category.icon;
              return (
                <button
                  key={category.id}
                  className={`product-category-card ${selectedCategory === category.id ? "active" : ""}`}
                  type="button"
                  onClick={() => selectCategory(category.id)}
                >
                  <span className="product-category-icon">
                    <AnimatedIcon icon={Icon} size={40} />
                  </span>
                  <span className="product-card-text">
                    <strong>{category.label}</strong>
                  </span>
                </button>
              );
            })}
          </section>

          <section className={`product-lineup-grid ${selectedCategory === "mlpe" ? "product-lineup-grid-mlpe" : ""} ${selectedCategory && selectedCategory !== "rtu" ? "" : "hidden-section"}`} aria-label="상세 제품군 선택">
            {categoryLineups.map((lineup) => {
              const Icon = lineup.icon;
              return (
                <button
                  key={lineup.id}
                  className={`product-lineup-card ${lineup.logo ? "logo-lineup-card" : ""} ${
                    selectedLineup === lineup.id ? "active" : ""
                  }`}
                  type="button"
                  onClick={() => selectLineup(lineup.id)}
                >
                  {lineup.logo ? (
                    <img className="lineup-logo" src={lineup.logo} alt={lineup.label} />
                  ) : (
                    <>
                      <span className="lineup-icon">
                        <AnimatedIcon icon={Icon} size={28} />
                      </span>
                      <span className="product-card-text">
                        <strong>{lineup.label}</strong>
                      </span>
                    </>
                  )}
                </button>
              );
            })}
          </section>

          {selectedLineup === "hybrid-inverter" && (
            <section className="prime-group-grid" aria-label="하이브리드 그룹 선택">
              {primeModelGroups.map(group => (
                <button key={group.id} type="button" className={`product-lineup-card prime-group-card ${selectedPrimeGroup === group.id ? "active" : ""}`} aria-pressed={selectedPrimeGroup === group.id} onClick={() => selectPrimeGroup(group.id)}>
                  <strong>{group.label}</strong>
                </button>
              ))}
            </section>
          )}

          <div className={selectedLineup === "hybrid-inverter" ? "prime-models" : undefined}>
          <section data-group={selectedPrimeGroup ?? undefined} style={{ "--model-count": Math.max(1, modelChoices.length) } as CSSProperties} className={`type-grid ${selectedCategory === "mlpe" ? "type-grid-mlpe" : ""} ${selectedLineup === "hybrid-inverter" ? "type-grid-prime" : ""} ${(selectedLineup && (selectedLineup !== "hybrid-inverter" || selectedPrimeGroup)) || selectedCategory === "rtu" ? "" : "hidden-section"}`} aria-label="스펙 선택">
            {modelChoices.length > 0 ? (
              modelChoices.map((choice) => (
                <button
                  key={choice.type?.id ?? choice.name}
                  className={`type-card ${choice.type ? selectedType?.id === choice.type.id ? "active" : "" : selectedCatalogModel === choice.name ? "active" : ""}`}
                  type="button"
                  onClick={() => selectProductModel(choice)}
                >
                  <span className="type-title">
                    <span className="type-name">{displayTypeName(choice.name)}</span>
                    {batteryModelSubtitles[displayTypeName(choice.name)]
                      ? <span className="type-subtitle">{batteryModelSubtitles[displayTypeName(choice.name)]}</span>
                      : legacyTypeName(choice.name) && <span className="type-legacy">{choice.name}</span>}
                  </span>
                  <span className="type-meta">{selectedCategory === "router" ? `${choice.name === "DEMO-ROUTER-03" ? "통신망 B" : "통신망 A"} · ` : ""}{choice.type?.product_count ?? choice.type?.inverter_count ?? 0}대</span>
                </button>
              ))
            ) : (
              <div className="empty-selection">등록된 스펙이 없습니다.</div>
            )}
          </section>
          </div>

          {(selectedType || selectedCatalogModel) && <section className="model-stock" aria-label="선택 모델 수량">{["inventory", "shipped", "installed", "running", "fault", "sample", "experiment", "removed"].map(status => <button type="button" className="glass" key={status} data-status={status} aria-pressed={statusFilter === status} aria-label={`${statusLabels[status]} 상태 필터`} onClick={() => void toggleModelStatus(status)}><span>{statusLabels[status]}</span><strong>{modelInverters.filter(item => (status === "inventory" && item.status === "stored") || (status === "fault" && ["as", "maintenance"].includes(item.status)) || item.status === status).length}</strong></button>)}</section>}
          <section className={`list-section product-serial-section ${selectedType || selectedCatalogModel ? "" : "hidden-section"}`}>
        <div className="list-toolbar">
          <div>
            <div className="serial-heading"><h2>{displayTypeName(selectedType?.name ?? selectedCatalogModel ?? undefined)}</h2>{selectedType && isSalesInverter(selectedType) && modelInvertersTypeId === selectedType.id && !loading && !error && productSalesCapacity !== 0 && <p className="model-sales-capacity" data-model-id={selectedType.id} data-sold-count={productSalesCount}><span>누적 판매용량</span><CapacityAmount value={productSalesCapacity} animationKey={`product:${selectedType.id}`}/></p>}</div>
            <p className="serial-list-count">{identifier.label === "회선번호" ? "회선번호 · " : ""}{selectedIds.length > 0 ? `${selectedIds.length}대 선택` : `${inverters.length}대`}</p>
          </div>
          <div className="toolbar-right">
            {!readOnly && selectedIds.length > 0 && (
              <div className="bulk-actions">
                <button className="secondary-button" type="button" disabled={loading} onClick={() => toggleAllVisible(!allVisibleSelected)}>
                  {allVisibleSelected ? "전체 해제" : "전체 선택"}
                </button>
                <button className="secondary-button" type="button" onClick={() => navigate({bulkEdit:true},()=>setBulkEditOpen(true))}>
                  일괄 수정
                </button>
                <button className="danger-button" type="button" onClick={handleBulkDelete}>
                  <Trash2 size={17} />
                  삭제
                </button>
              </div>
            )}
            <label className="toolbar-check">
              <input
                type="checkbox"
                checked={showFirmwareColumn}
                onChange={(event) => setShowFirmwareColumn(event.target.checked)}
              />
              펌웨어 표시
            </label>
            <div className="filter-controls">
              <select value={locationFilter} onChange={(event) => handleLocationFilter(event.target.value)} aria-label="위치 필터">
                <option value="">전체 위치</option>
                {sortedFilterLocations.map((location) => (
                  <option key={location.name} value={location.name}>
                    {location.name}
                  </option>
                ))}
              </select>
              <select value={statusFilter} onChange={(event) => handleStatusFilter(event.target.value)} aria-label="상태 필터">
                <option value="">전체 상태</option>
                {statusOptions.filter(option => option.value !== "expected").map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              {!readOnly && <button className="secondary-button product-inbound" type="button" disabled={resolvingRegistrationType} onClick={() => openCreateForm()}><Plus size={18}/>입고 등록</button>}
            </div>
            <form className="search-box" onSubmit={handleSearch}>
              <Search size={18} />
              <input value={search} onChange={(event) => setSearch(event.target.value)} aria-label={`${identifier.label} 검색`} placeholder={`${identifier.label}, 설치장소 검색`} />
            </form>
          </div>
        </div>

        <ul className="serial-cards" aria-label={`${identifier.label} 목록`}>
          {loading ? <li className="operation-empty">불러오는 중</li> : !inverters.length ? <li className="operation-empty">데이터 없음</li> : inverters.map(inverter => <li className={`serial-card ${selectedIdSet.has(inverter.id)?"selected":""}`} key={inverter.id}>
            <input type="checkbox" disabled={readOnly} checked={selectedIdSet.has(inverter.id)} onChange={e=>toggleOne(inverter.id,e.target.checked)} aria-label={`${inverter.serial_number} 선택`}/>
            <div className="serial-card-content"><div className="serial-item-heading"><button className="serial-link" aria-label={`${identifier.label}: ${inverter.serial_number}`} title={inverter.serial_number} onClick={()=>openDetail(inverter)}>{inverter.serial_number}</button><SerialStatusChip status={inverter.status}/></div>
              <p className="serial-item-support"><span className="serial-item-location">{inverter.location || "장소 미지정"}</span></p>
              <p className="serial-item-date-line">{serialDates(inverter).map(({field,label,value})=><span className="serial-item-date" key={field}><span className="serial-item-date-label">{label}</span><span className="serial-item-date-value" data-date-field={field}>{value}</span></span>)}</p>
              {showFirmwareColumn && <SerialFirmwareChips versions={inverter.firmware_versions}/>}
            </div>
          </li>)}
        </ul>
          </section>
        </>
      ) : (
        null
      )}


      {scanOpen && <SerialFinder onClose={() => dismissScreen(()=>setScanOpen(false))} onOpen={openSerial} />}
      {formOpen && formType && !readOnly && (
        <InverterForm
          key={`${formType.id}-${editingInverter?.id ?? "new"}`}
          selectedType={formType}
          types={types}
          expected={registrationExpected}
          serialListOpen={formSerialListOpen}
          onSerialListOpenChange={open => open ? navigate({formSerialList:true},()=>setFormSerialListOpen(true)) : dismissScreen(()=>setFormSerialListOpen(false))}
          onLocationCreated={async () => refreshLocations()}
          inverter={editingInverter}
          locations={sortedLocations}
          installedInverters={installedInverterOptions}
          onClose={() => dismissScreen(() => {
            setFormOpen(false);
            setEditingInverter(null);
            setRegistrationType(null);
          })}
          onSubmit={handleSubmit}
        />
      )}

      {locationRegisterOpen && !readOnly && (
        <LocationRegisterModal
          locations={sortedLocations}
          onClose={() => dismissScreen(()=>setLocationRegisterOpen(false))}
          onSubmit={handleLocationSubmit}
          onUpdate={handleLocationUpdate}
          onDelete={handleLocationDelete}
        />
      )}

      {detailInverter && selectedType && (
        <InverterDetailModal
          key={`${detailSession}-${detailInverter.id}`}
          inverter={detailInverter}
          selectedType={selectedType}
          readOnly={readOnly}
          onClose={() => dismissScreen(closeDetail)}
          onEdit={() => openEditForm(detailInverter)}
          onProductionDateSave={value => saveProductionDate(detailInverter.id, value, detailSession)}
        />
      )}

      {bulkEditOpen && selectedType && !readOnly && (
        <BulkEditFormSimple
          selectedType={selectedType}
          selectedIds={selectedIds}
          locations={sortedLocations}
          onClose={() => dismissScreen(()=>setBulkEditOpen(false))}
          onSubmit={handleBulkSubmit}
        />
      )}

      {serialImportOpen && registerType && !readOnly && (
        <SerialPhotoUnifiedForm
          selectedType={registerType}
          locations={sortedLocations}
          onClose={() => dismissScreen(()=>setSerialImportOpen(false))}
          onSubmit={handleUnifiedPhotoSubmit}
        />
      )}
    </main>
  );
}

function LocationDetailView({ location, revision }: { location: RegisteredLocation; revision: number }) {
  const [retry, setRetry] = useState(0);
  const [historyIds, setHistoryIds] = useState<Set<number>>(() => new Set());
  const requestKey = JSON.stringify([location.name, revision, retry]);
  const [result, setResult] = useState<{ key: string; rows: Inverter[]; loading: boolean; error: string | null } | null>(null);
  useEffect(() => {
    let active = true;
    if (!location.name.trim()) {
      setResult({ key: requestKey, rows: [], loading: false, error: "위치를 선택해 주세요." });
      return () => { active = false; };
    }
    setResult({ key: requestKey, rows: [], loading: true, error: null });
    getInverters({ location: location.name }).then(rows => {
      if (active) setResult({ key: requestKey, rows, loading: false, error: null });
    }).catch(error => {
      if (active) setResult({ key: requestKey, rows: [], loading: false, error: error instanceof Error ? error.message : "장비를 불러오지 못했습니다." });
    });
    return () => { active = false; };
  }, [requestKey]);
  const current = result?.key === requestKey ? result : null;
  const grouped = groupLocationDevices(current?.rows ?? [], location.name);
  const models = sortLocationProducts(grouped.models);
  const salesCapacity = sumCapacityKw(models.filter(model => isSalesInverter(model.type)).map(model => {
    const count = soldModelCount(model.statuses.flatMap(group => group.devices), model.id);
    return count ? capacityKw(model.type.power_kw, count) : 0;
  }));
  return <div className="location-detail">
    <div className="location-detail-heading"><div><h2>{location.name}</h2><p>{location.address || "주소 없음"}</p></div>{current && !current.loading && !current.error && salesCapacity !== 0 && <span className="location-total-capacity"><span>누적 판매용량</span><CapacityAmount value={salesCapacity} animationKey={`location:${requestKey}`}/></span>}</div>
    {!current || current.loading ? <p role="status">장비를 불러오는 중…</p> : current.error ? <div role="alert"><p>{current.error}</p><button type="button" className="secondary-button" onClick={() => setRetry(value => value + 1)}>다시 시도</button></div> : !grouped.total ? <p className="operation-empty">이 위치에 등록된 장비가 없습니다.</p> : <>
      <section className="location-install-summary" aria-label="설치 현황"><h2>설치 현황</h2><ul>{models.map(model => <li className="location-install-row" key={model.id} data-model-id={model.id} data-location-count={model.count}>
        <div className="location-install-product"><strong title={displayTypeName(model.type.name)}>{displayTypeName(model.type.name)}</strong><span className="location-product-count">{model.count}대</span></div>
      </li>)}</ul></section>
      <hr className="location-section-divider"/>
      <div className="location-serial-lists" aria-label="제품별 식별번호 목록">{models.map(model => <section className="location-model" key={model.id} data-model-id={model.id}>
      <div className="location-model-heading"><h2 title={displayTypeName(model.type.name)}>{displayTypeName(model.type.name)}</h2><span>{model.count}대</span></div>
      <p className="serial-item-support">{identifierForType(model.type).label}</p>
        <ul className="serial-cards" aria-label={`${displayTypeName(model.type.name)} ${identifierForType(model.type).label} 목록`}>{model.statuses.flatMap(group => group.devices).map(item => <li className="serial-card location-device" key={item.id}>
          <div className="serial-card-content"><div className="serial-item-heading"><strong className="location-device-serial" aria-label={`${identifierForType(model.type).label}: ${item.serial_number}`} title={item.serial_number}>{item.serial_number}</strong><SerialStatusChip status={item.status}/></div>
            <p className="serial-item-support"><span>{displayTypeName(item.inverter_type.name)}</span><span className="serial-item-location">설치 주소 {item.location_address || "-"}</span></p>
            <p className="serial-item-date-line">{serialDates(item).map(({field, label, value}) => <span className="serial-item-date" key={field}><span className="serial-item-date-label">{label}</span><span className="serial-item-date-value" data-date-field={field}>{value}</span></span>)}</p>
            <details className="location-device-extra"><summary>추가 정보</summary><dl><dt>설치일</dt><dd>{formatDate(item.installed_date)}</dd><dt>메모</dt><dd>{item.memo || "-"}</dd><dt>등록 시각</dt><dd>{item.created_at || "-"}</dd><dt>수정 시각</dt><dd>{item.updated_at || "-"}</dd></dl><SerialFirmwareChips versions={item.firmware_versions}/></details>
            <details className="location-device-extra" open={historyIds.has(item.id)} onToggle={event => {
              const open = event.currentTarget.open;
              setHistoryIds(current => { const next = new Set(current); if (open) next.add(item.id); else next.delete(item.id); return next; });
            }}><summary>수정 이력</summary>{historyIds.has(item.id) && <InverterHistory key={`${item.id}-${revision}`} inverterId={item.id} statusLabels={statusLabels} readOnly />}</details>
          </div>
        </li>)}</ul>
    </section>)}</div>
    </>}
  </div>;
}

function formatFileSize(value: number | null) {
  if (!value) return "-";
  if (value < 1024 * 1024) return `${Math.round(value / 1024)} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
}

function parseSerialText(value: string) {
  return Array.from(
    new Set(
      value
        .split(/[\n,;]+/)
        .map((item) => normalizeSerialInput(item))
        .filter(Boolean)
    )
  );
}

function LocationRegisterModal({
  locations,
  onClose,
  onSubmit,
  onUpdate,
  onDelete
}: {
  locations: RegisteredLocation[];
  onClose: () => void;
  onSubmit: (payload: { name: string; address?: string | null }) => Promise<void>;
  onUpdate: (location: RegisteredLocation, payload: { name: string; address?: string | null }) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [editingLocation, setEditingLocation] = useState<RegisteredLocation | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) {
      setError("설치장소를 입력해 주세요.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const payload = {
        name: name.trim(),
        address: address.trim() || null
      };
      if (editingLocation) {
        await onUpdate(editingLocation, payload);
        clearEditing();
      } else {
        await onSubmit(payload);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : editingLocation ? "위치를 수정하지 못했습니다." : "위치를 등록하지 못했습니다.");
    } finally {
      setSaving(false);
    }
  }

  function startEditing(location: RegisteredLocation) {
    setEditingLocation(location);
    setName(location.name);
    setAddress(location.address ?? "");
    setError(null);
  }

  function clearEditing() {
    setEditingLocation(null);
    setName("");
    setAddress("");
  }

  async function handleDelete(location: RegisteredLocation) {
    if (location.id === null) return;
    const ok = window.confirm(
      `"${location.name}" 위치를 삭제할까요?\n설치 기록에 남아 있는 위치명은 계속 표시됩니다.`
    );
    if (!ok) return;

    setDeletingId(location.id);
    setError(null);
    try {
      await onDelete(location.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "위치를 삭제하지 못했습니다.");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="modal-backdrop">
      <form className="modal-panel" onSubmit={handleSubmit}>
        <div className="modal-header">
          <div>
            <p className="eyebrow">{editingLocation ? "위치 수정" : "위치 등록"}</p>
            <h2>{editingLocation ? "설치장소 수정" : "설치장소 등록"}</h2>
          </div>
          <button className="icon-button" type="button" title="닫기" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {error && <div className="notice">{error}</div>}

        <label>
          설치장소
          <input required value={name} placeholder="예: 솔라라이즈 본사" onChange={(event) => setName(event.target.value)} />
        </label>
        <label>
          설치 주소
          <input value={address} placeholder="예: 서울특별시 ..." onChange={(event) => setAddress(event.target.value)} />
        </label>

        <section className="location-register-section">
          <div className="location-register-heading">
            <div>
              <strong>위치 리스트</strong>
              <span>{locations.length}개</span>
            </div>
          </div>

          <div className="location-register-list">
            {locations.length === 0 ? (
              <div className="empty-cell">등록되었거나 설치 기록에 있는 위치가 없습니다.</div>
            ) : (
              locations.map((location) => (
                <div className="location-register-row" key={`${location.id ?? "actual"}-${location.name}`}>
                  <div>
                    <strong>{location.name}</strong>
                    <span>{location.address || "주소 없음"}</span>
                  </div>
                  <span className="location-source-pill">{location.id === null ? "설치 기록" : "등록됨"}</span>
                  <button
                    className="row-action-button"
                    type="button"
                    title="수정"
                    onClick={() => startEditing(location)}
                  >
                    <Edit3 size={16} />
                  </button>
                  {location.id === null ? (
                    <button className="row-action-button" type="button" title="설치 기록 위치는 장비 정보에서 수정해 주세요." disabled>
                      <Trash2 size={16} />
                    </button>
                  ) : (
                    <button
                      className="row-action-button"
                      type="button"
                      title="삭제"
                      disabled={deletingId === location.id}
                      onClick={() => handleDelete(location)}
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </section>

        <div className="modal-actions">
          {editingLocation && (
            <button className="secondary-button" type="button" onClick={clearEditing}>
              수정 취소
            </button>
          )}
          <button className="secondary-button" type="button" onClick={onClose}>
            취소
          </button>
          <button className="primary-button" type="submit" disabled={saving}>
            {editingLocation ? "수정 저장" : "저장"}
          </button>
        </div>
      </form>
    </div>
  );
}

function LocationInput({
  label,
  value,
  address,
  locations,
  disabled,
  onChange,
  onAddressChange
}: {
  label: string;
  value: string;
  address: string;
  locations: RegisteredLocation[];
  disabled?: boolean;
  onChange: (value: string) => void;
  onAddressChange: (value: string) => void;
}) {
  const sortedLocations = useMemo(() => sortLocations(locations), [locations]);
  const hasCurrentLocation = !value || sortedLocations.some((location) => location.name === value);

  function handleLocationChange(nextValue: string) {
    onChange(nextValue);
    const registeredAddress = addressForLocation(locations, nextValue);
    onAddressChange(registeredAddress);
  }

  return (
    <div className="location-fields">
      <label>
        {label}
        <select
          disabled={disabled || sortedLocations.length === 0}
          value={value}
          onChange={(event) => handleLocationChange(event.target.value)}
        >
          <option value="">{sortedLocations.length === 0 ? "등록된 설치장소 없음" : "설치장소 선택"}</option>
          {!hasCurrentLocation && <option value={value}>{value}</option>}
          {sortedLocations.map((location) => (
            <option key={location.name} value={location.name}>
              {location.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        설치 주소
        <input disabled={disabled} readOnly value={address} placeholder="설치장소 선택 시 자동 입력" />
      </label>
    </div>
  );
}

function InverterForm({
  selectedType: initialType,
  types,
  expected = false,
  inverter,
  locations,
  installedInverters,
  onLocationCreated,
  onClose,
  onSubmit,
  serialListOpen,
  onSerialListOpenChange
}: {
  selectedType: InverterType;
  types: InverterType[];
  expected?: boolean;
  inverter: Inverter | null;
  locations: RegisteredLocation[];
  installedInverters?: Inverter[];
  onLocationCreated: () => Promise<void>;
  onClose: () => void;
  onSubmit: (payload: InverterPayload | InverterPayload[]) => Promise<void>;
  serialListOpen?: boolean;
  onSerialListOpenChange?: (open: boolean) => void;
}) {
  const [formTypeId, setFormTypeId] = useState(initialType.id);
  const [formLineup, setFormLineup] = useState(lineageForType(initialType)?.lineupId ?? "");
  const identifier = identifierLabels(productLineups.find(lineup => lineup.id === formLineup)?.categoryId === "router");
  const selectedType = types.find(type => type.id === formTypeId) ?? initialType;
  const availableTypes = types.filter(type => productLineups.find(lineup => lineup.id === formLineup)?.typeNames.includes(type.name));
  function chooseType(type: InverterType) {
    setFormTypeId(type.id);
    setRows(current => current.map(row => ({...row,payload:{...row.payload,inverter_type_id:type.id,firmware_versions:firmwareComponents(type.name).map(component=>({component,version:""}))}})));
  }
  function chooseLineup(id: string) {
    setFormLineup(id);
    const first=types.find(type=>productLineups.find(lineup=>lineup.id===id)?.typeNames.includes(type.name));
    if(first) chooseType(first);
  }
  const [inlineLocations, setInlineLocations] = useState<RegisteredLocation[]>([]);
  const [newLocationName, setNewLocationName] = useState("");
  const [newLocationAddress, setNewLocationAddress] = useState("");
  const [locationSaving, setLocationSaving] = useState(false);
  const availableLocations = sortLocations([...locations.filter(l => !inlineLocations.some(i => i.name === l.name)), ...inlineLocations]);
  async function addInlineLocation() {
    if (!newLocationName.trim()) return;
    setLocationSaving(true); setError(null);
    try { const created = await createLocation({ name: newLocationName.trim(), address: newLocationAddress.trim() || null }); setInlineLocations(current => [...current, created]); setField(0, "location", created.name); setField(0, "location_address", created.address || ""); setNewLocationName(""); setNewLocationAddress(""); await onLocationCreated(); } catch(e) { setError(e instanceof Error ? e.message : "위치를 등록하지 못했습니다."); } finally { setLocationSaving(false); }
  }
  const components = firmwareComponents(selectedType.name);
  const isRtu = isRtuTypeName(selectedType.name);
  const [rtuCandidates,setRtuCandidates]=useState<Inverter[]>([]);
  useEffect(()=>{let active=true;if(isRtu)getInverters({status:"running"}).then(items=>{if(active)setRtuCandidates(items.filter(isRtuMatchCandidate));}).catch(()=>{});return()=>{active=false;};},[isRtu]);
  type ManualRow = {
    id: string;
    payload: InverterPayload;
    rtuFields: RtuMemoFields;
    useFirstSharedFields: boolean;
  };
  type PayloadTextField =
    | "serial_number"
    | "location"
    | "location_address"
    | "received_date"
    | "shipped_date"
    | "installed_date"
    | "removed_date"
    | "memo";

  function createRowId() {
    return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }

  function createBlankPayload(): InverterPayload {
    return {
      ...emptyPayload,
      inverter_type_id: selectedType.id,
      serial_number: "",
      location: "",
      location_address: "",
      status: expected ? "expected" : "inventory",
      received_date: null,
      shipped_date: null,
      installed_date: null,
      removed_date: null,
      memo: "",
      firmware_versions: components.map((component) => ({ component, version: "" }))
    };
  }

  function createRow(useFirstSharedFields = false): ManualRow {
    return {
      id: createRowId(),
      payload: createBlankPayload(),
      rtuFields: createBlankRtuFields(),
      useFirstSharedFields
    };
  }

  function createInitialRow(): ManualRow {
    const payload = inverter ? buildPayloadFromInverter(inverter, selectedType) : createBlankPayload();
    const rtuFields = parseRtuMemo(payload.memo);
    return {
      id: "first",
      payload: {
        ...payload,
        memo: isRtu ? rtuFields.note : payload.memo
      },
      rtuFields,
      useFirstSharedFields: false
    };
  }

  const [rows, setRows] = useState<ManualRow[]>(() => [
    createInitialRow()
  ]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ownBatchSerialListOpen, setOwnBatchSerialListOpen] = useState(false);
  const batchSerialListOpen = serialListOpen ?? ownBatchSerialListOpen;
  const setBatchSerialListOpen = (open: boolean) => onSerialListOpenChange ? onSerialListOpenChange(open) : setOwnBatchSerialListOpen(open);
  const [batchSerialDraft, setBatchSerialDraft] = useState("");
  const [batchUseFirstSharedFields, setBatchUseFirstSharedFields] = useState(true);

  function updateManualRow(index: number, updater: (payload: InverterPayload) => InverterPayload) {
    setRows((current) =>
      current.map((row, rowIndex) => (rowIndex === index ? { ...row, payload: updater(row.payload) } : row))
    );
  }

  function setField(index: number, field: PayloadTextField, value: string) {
    updateManualRow(index, (current) => ({
      ...current,
      [field]: field === "serial_number" ? value : value || null
    }));
  }

  function setStatus(index: number, status: string) {
    updateManualRow(index, (current) => statusDates(current, status));
  }

  function setFirmware(index: number, component: string, version: string) {
    updateManualRow(index, (current) => ({
      ...current,
      firmware_versions: current.firmware_versions.map((item) =>
        item.component === component ? { ...item, version } : item
      )
    }));
  }

  function setRtuField(index: number, field: "modemPhone" | "terminationEnabled" | "terminationSource", value: string) {
    setRows((current) =>
      current.map((row, rowIndex) =>
        rowIndex === index ? { ...row, rtuFields: { ...row.rtuFields, [field]: value } } : row
      )
    );
  }

  function setRtuMatchField(index: number, matchId: string, field: "inverter" | "distance", value: string) {
    setRows((current) =>
      current.map((row, rowIndex) =>
        rowIndex === index
          ? {
              ...row,
              rtuFields: {
                ...row.rtuFields,
                matches: row.rtuFields.matches.map((match) =>
                  match.id === matchId ? { ...match, [field]: value } : match
                )
              }
            }
          : row
      )
    );
  }

  function addRtuMatch(index: number) {
    setRows((current) =>
      current.map((row, rowIndex) =>
        rowIndex === index
          ? { ...row, rtuFields: { ...row.rtuFields, matches: [...row.rtuFields.matches, createRtuMatch()] } }
          : row
      )
    );
  }

  function removeRtuMatch(index: number, matchId: string) {
    setRows((current) =>
      current.map((row, rowIndex) => {
        if (rowIndex !== index) return row;
        const matches = row.rtuFields.matches.filter((match) => match.id !== matchId);
        return { ...row, rtuFields: { ...row.rtuFields, matches: matches.length > 0 ? matches : [createRtuMatch()] } };
      })
    );
  }

  function toggleUseFirstSharedFields(index: number, checked: boolean) {
    setRows((current) =>
      current.map((row, rowIndex) => (rowIndex === index ? { ...row, useFirstSharedFields: checked } : row))
    );
  }

  function addRow() {
    setRows((current) => [...current, createRow(true)]);
  }

  function removeRow(index: number) {
    setRows((current) => current.filter((_, rowIndex) => rowIndex !== index));
  }

  function openBatchSerialListEditor() {
    setBatchSerialDraft(rows.map((row) => row.payload.serial_number).filter(Boolean).join("\n"));
    setBatchSerialListOpen(true);
  }

  function applyBatchSerialDraft() {
    const serialNumbers = parseSerialText(batchSerialDraft);
    if (batchSerialDraft.trim() && serialNumbers.length === 0) {
      setError(`반영할 수 있는 ${identifier.label}가 없습니다.`);
      return;
    }
    if (serialNumbers.length === 0) {
      setError(`등록할 ${identifier.label}를 입력해 주세요.`);
      return;
    }

    setRows((current) => {
      const firstRow = current[0] ?? createRow(false);
      return serialNumbers.map((serialNumber, index) => {
        const existingRow = current[index];
        const payload = index === 0 ? firstRow.payload : existingRow?.payload ?? createBlankPayload();
        return {
          id: index === 0 ? firstRow.id : existingRow?.id ?? createRowId(),
          payload: {
            ...payload,
            serial_number: serialNumber
          },
          rtuFields: existingRow?.rtuFields ?? (index === 0 ? firstRow.rtuFields : createBlankRtuFields()),
          useFirstSharedFields: index > 0 && batchUseFirstSharedFields
        };
      });
    });
    setBatchSerialDraft(serialNumbers.join("\n"));
    setBatchSerialListOpen(false);
    setError(null);
  }

  function effectivePayload(row: ManualRow, index: number) {
    if (index === 0 || !row.useFirstSharedFields) return row.payload;
    const first = rows[0].payload;
    return {
      ...row.payload,
      location: first.location,
      location_address: first.location_address,
      status: first.status,
      received_date: first.received_date,
      shipped_date: first.shipped_date,
      installed_date: first.installed_date,
      removed_date: first.removed_date,
      memo: first.memo,
      firmware_versions: first.firmware_versions.map((item) => ({ ...item }))
    };
  }

  function effectiveRtuFields(row: ManualRow, index: number) {
    if (index === 0 || !row.useFirstSharedFields) return row.rtuFields;
    return rows[0].rtuFields;
  }

  function normalizePayload(payload: InverterPayload, rtuFields: RtuMemoFields): InverterPayload {
    return {
      ...payload,
      serial_number: normalizeSerialInput(payload.serial_number),
      location: payload.location?.trim() || null,
      location_address: payload.location_address?.trim() || addressForLocation(locations, payload.location) || null,
      received_date: payload.received_date || null,
      shipped_date: payload.shipped_date || null,
      installed_date: payload.installed_date || null,
      removed_date: payload.removed_date || null,
      memo: isRtu ? formatRtuMemo({ ...rtuFields, note: payload.memo ?? "" }) || null : payload.memo?.trim() || null,
      firmware_versions: components.map((component) => {
        const version = payload.firmware_versions.find((item) => item.component === component)?.version;
        return { component, version: version?.trim() || null };
      })
    };
  }

  function renderSharedFields(row: ManualRow, index: number, disabled: boolean) {
    const currentPayload = effectivePayload(row, index);
    const currentRtuFields = effectiveRtuFields(row, index);
    return (
      <>
        <label className="form-full-row">상태<select disabled={disabled} value={currentPayload.status} onChange={e=>setStatus(index,e.target.value)}>{statusOptions.filter(option => option.value !== "expected" || expected || inverter?.status === "expected").map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
        <LocationInput label="장소명 선택" value={currentPayload.location??""} address={currentPayload.location_address??""} locations={availableLocations} disabled={disabled} onChange={value=>setField(index,"location",value)} onAddressChange={value=>setField(index,"location_address",value)}/>
        <section className="inline-location-add"><label>장소명<input disabled={disabled} value={newLocationName} onChange={e=>setNewLocationName(e.target.value)}/></label><label>주소<input disabled={disabled} value={newLocationAddress} onChange={e=>setNewLocationAddress(e.target.value)}/></label><button className="secondary-button" type="button" disabled={disabled||locationSaving||!newLocationName.trim()} onClick={()=>void addInlineLocation()}>장소 추가</button></section>
        {inverter && <div className="date-grid inverter-date-grid">
          <label>
            입고일
            <DateInput
              disabled={disabled}
              value={currentPayload.received_date ?? ""}
              onChange={(value) => setField(index, "received_date", value)}
            />
          </label>
          <label>
            출고일
            <DateInput
              disabled={disabled}
              value={currentPayload.shipped_date ?? ""}
              onChange={(value) => setField(index, "shipped_date", value)}
            />
          </label>
          <label>
            설치일
            <DateInput
              disabled={disabled}
              value={currentPayload.installed_date ?? ""}
              onChange={(value) => setField(index, "installed_date", value)}
            />
          </label>
          <label>
            탈거일
            <DateInput
              disabled={disabled}
              value={currentPayload.removed_date ?? ""}
              onChange={(value) => setField(index, "removed_date", value)}
            />
          </label>
        </div>}

        <section className="form-section firmware-section">
          <h3>펌웨어 정보</h3>
          <div className={`firmware-grid inverter-firmware-grid inverter-firmware-grid-${components.length}`}>
            {components.map((component) => (
              <label key={component}>
                {component}
                <input
                  disabled={disabled}
                  pattern={firmwareInputPattern(selectedType.name,
                    currentPayload.firmware_versions.find(fw => fw.component === component)?.version ?? "",
                    inverter?.firmware_versions.find(fw => fw.component === component)?.version)}
                  title={/RTU|ZEE/.test(selectedType.name) ? "V1.X.X" : "6자리 숫자"}
                  value={currentPayload.firmware_versions.find((item) => item.component === component)?.version ?? ""}
                  onChange={(event) => setFirmware(index, component, event.target.value)}
                />
              </label>
            ))}
          </div>
        </section>

        {isRtu && (
          <section className="form-section rtu-section">
            <div className="rtu-section-heading">
              <h3>RTU 정보</h3>
              <button className="secondary-button compact-button" type="button" disabled={disabled} onClick={() => addRtuMatch(index)}>
                <Plus size={15} />
                매칭 추가
              </button>
            </div>
            <div className="rtu-field-grid">
              <label>
                모뎀 유심 전화번호
                <input
                  disabled={disabled}
                  value={currentRtuFields.modemPhone}
                  inputMode="tel"
                  placeholder="예: DEMO-LINE-001"
                  onChange={(event) => setRtuField(index, "modemPhone", event.target.value)}
                />
              </label>
              <label>
                종단저항 활성화 여부
                <select
                  disabled={disabled}
                  value={currentRtuFields.terminationEnabled}
                  onChange={(event) => setRtuField(index, "terminationEnabled", event.target.value)}
                >
                  <option value="">선택</option>
                  <option value="O">O</option>
                  <option value="X">X</option>
                </select>
              </label>
              <label>
                종단저항 설정 위치
                <select
                  disabled={disabled}
                  value={currentRtuFields.terminationSource}
                  onChange={(event) => setRtuField(index, "terminationSource", event.target.value)}
                >
                  <option value="">선택</option>
                  <option value="인버터">인버터</option>
                  <option value="RTU">RTU</option>
                </select>
              </label>
            </div>
            <div className="rtu-match-list">
              {currentRtuFields.matches.map((match, matchIndex) => (
                <div className="rtu-match-row" key={match.id}>
                  <RtuMatchSelect
                    items={installedInverters?.length ? installedInverters : rtuCandidates}
                    selectedLocation={currentPayload.location ?? ""}
                    disabled={disabled}
                    value={match.inverter}
                    matchNumber={matchIndex + 1}
                    onChange={(value) => setRtuMatchField(index, match.id, "inverter", value)}
                  />
                  <label>
                    거리(m)
                    <input
                      disabled={disabled}
                      value={match.distance}
                      inputMode="decimal"
                      placeholder="예: 30"
                      onChange={(event) => setRtuMatchField(index, match.id, "distance", event.target.value)}
                    />
                  </label>
                  <button
                    className="row-action-button rtu-match-remove"
                    type="button"
                    disabled={disabled || currentRtuFields.matches.length <= 1}
                    title="매칭 삭제"
                    onClick={() => removeRtuMatch(index, match.id)}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}
      </>
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitPayloads = rows.map((row, index) =>
      normalizePayload(effectivePayload(row, index), effectiveRtuFields(row, index))
    );
    if (inverter && submitPayloads[0].installed_date === (inverter.installed_date ?? null)) {
      delete submitPayloads[0].installed_date;
    }
    const missingSerial = submitPayloads.some((item) => !item.serial_number);
    if (missingSerial) {
      setError(`${identifier.label}를 입력해 주세요.`);
      return;
    }
    const duplicateSerials = submitPayloads
      .map((item) => item.serial_number)
      .filter((serialNumber, index, all) => all.indexOf(serialNumber) !== index);
    if (!inverter && duplicateSerials.length > 0) {
      setError(`중복된 ${identifier.label}가 있습니다: ${Array.from(new Set(duplicateSerials)).join(", ")}`);
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSubmit(inverter ? submitPayloads[0] : submitPayloads);
    } catch (err) {
      setError(err instanceof Error ? err.message : "저장하지 못했습니다.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop">
      <form className="modal-panel manual-modal" data-mode={inverter?"edit":"create"} onSubmit={handleSubmit}>
        <div className="modal-header">
          <div>
            <h2>{inverter ? inverter.serial_number : expected ? "입고 예정" : "신규 입고"}</h2>
          </div>
          <button className="icon-button" type="button" title="닫기" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {error && <div className="notice">{error}</div>}


        {rows.map((row, index) => {
          const currentPayload = effectivePayload(row, index);
          const sharedDisabled = index > 0 && row.useFirstSharedFields;
          return (
            <section className="manual-item" key={row.id}>
              <div className="manual-item-header">
                {index > 0 && <strong>추가 항목 {index+1}</strong>}
                {index > 0 && (
                  <button className="row-action-button" type="button" title="항목 삭제" onClick={() => removeRow(index)}>
                    <Trash2 size={16} />
                  </button>
                )}
              </div>

              <label>
                {identifier.label}
                <input
                  required
                  value={row.payload.serial_number}
                  aria-label={identifier.label}
                  placeholder={identifier.placeholder}
                  onChange={(event) => setField(index, "serial_number", event.target.value)}
                />
              </label>

              {index > 0 && (
                <label className="inline-check manual-copy-check">
                  <input
                    type="checkbox"
                    checked={row.useFirstSharedFields}
                    onChange={(event) => toggleUseFirstSharedFields(index, event.target.checked)}
                  />
                  위치, 상태, 날짜, 펌웨어, 메모를 첫 항목과 동일하게 입력
                </label>
              )}

              {index===0 && <div className="registration-models"><label>라인업 선택<select aria-label="라인업 선택" value={formLineup} onChange={e=>chooseLineup(e.target.value)}>{productLineups.map(lineup=><option key={lineup.id} value={lineup.id}>{lineup.label}</option>)}</select></label><label>모델 선택<select aria-label="모델 선택" value={selectedType.id} onChange={e=>{const type=types.find(t=>t.id===Number(e.target.value));if(type)chooseType(type);}}>{availableTypes.map(type=><option key={type.id} value={type.id}>{displayTypeName(type.name)}</option>)}</select></label></div>}
              {renderSharedFields(row, index, sharedDisabled)}

              <label className="form-section memo-section">
                메모
                <textarea
                  disabled={sharedDisabled}
                  value={currentPayload.memo ?? ""}
                  onChange={(event) => setField(index, "memo", event.target.value)}
                  rows={3}
                />
              </label>
            </section>
          );
        })}

        {!inverter && (
          <div className="manual-add-actions">
            <button className="secondary-button manual-add-button" type="button" onClick={addRow}>
              <Plus size={17} />
              항목 추가
            </button>
            <button className="secondary-button manual-add-button" type="button" onClick={openBatchSerialListEditor}>
              <Plus size={17} />
              여러 항목 추가
            </button>
          </div>
        )}

        {!inverter && batchSerialListOpen && (
          <section className="serial-list-panel manual-batch-panel">
            <div className="serial-list-header">
              <div>
                <strong>여러 항목 추가</strong>
                <span>엑셀에서 세로 리스트로 복사한 {identifier.label}를 한 번에 입력합니다.</span>
              </div>
              <span className="match-pill complete">{parseSerialText(batchSerialDraft).length}대</span>
            </div>
            <div className="serial-list-editor">
              <textarea
                className="serial-textarea"
                value={batchSerialDraft}
                aria-label={`${identifier.label} 여러 항목`}
                placeholder={identifier.batchPlaceholder}
                onChange={(event) => setBatchSerialDraft(event.target.value)}
                rows={10}
              />
              <label className="inline-check manual-copy-check">
                <input
                  type="checkbox"
                  checked={batchUseFirstSharedFields}
                  onChange={(event) => setBatchUseFirstSharedFields(event.target.checked)}
                />
                {identifier.label}를 제외한 나머지 내용을 기본 항목과 동일하게 입력
              </label>
              <div className="serial-list-editor-actions">
                <button className="secondary-button" type="button" onClick={() => setBatchSerialListOpen(false)}>
                  닫기
                </button>
                <button className="primary-button" type="button" onClick={applyBatchSerialDraft}>
                  완료
                </button>
              </div>
            </div>
          </section>
        )}

        <div className="modal-actions">
          <button className="secondary-button" type="button" onClick={onClose}>
            취소
          </button>
          <button className="primary-button" type="submit" disabled={saving}>
            <PackagePlus size={18} />
            저장
          </button>
        </div>
      </form>
    </div>
  );
}

function SerialStatusChip({status}: {status: string}) {
  return <span className="inventory-status-chip" data-fault={["fault","as","maintenance"].includes(status)}><span className="inventory-status-dot" data-status={status} aria-hidden="true"/>{statusLabels[status] ?? status}</span>;
}

function SerialFirmwareChips({versions}: {versions: Inverter["firmware_versions"]}) {
  const filled = nonemptyFirmware(versions);
  return filled.length ? <div className="inventory-version-list">{filled.map(item => <span className="inventory-version-chip" title={`${item.component} ${item.version}`} key={item.component}><span className="inventory-version-slot">{item.component}</span><span className="inventory-version-value">{item.version}</span></span>)}</div> : null;
}

function ProductionDateEditor({inverter, onSave}: {inverter: Inverter; onSave: (value: string|null) => Promise<void>}) {
  const [value,setValue] = useState(inverter.production_date ?? "");
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState<string|null>(null);
  useEffect(()=>{ setValue(inverter.production_date ?? ""); },[inverter.id,inverter.production_date]);
  async function save(productionDate: string|null) {
    setSaving(true);setError(null);
    try { await onSave(productionDate); }
    catch(e) { setError(e instanceof Error ? e.message : "생산일자를 저장하지 못했습니다."); }
    finally { setSaving(false); }
  }
  return <form className="production-date-editor" onSubmit={e=>{e.preventDefault();void save(value || null);}}>
    <input type="date" aria-label="생산일자" value={value} disabled={saving} onChange={e=>setValue(e.target.value)}/>
    <button className="secondary-button" disabled={saving || value===(inverter.production_date ?? "")}>저장</button>
    <button className="secondary-button" type="button" disabled={saving || (!value && !inverter.production_date)} onClick={()=>{setValue("");void save(null);}}>비우기</button>
    {error && <p role="alert">{error}</p>}
  </form>;
}

function InverterDetailModal({
  readOnly = false,
  inverter,
  selectedType,
  onClose,
  onEdit,
  onProductionDateSave
}: {
  inverter: Inverter;
  readOnly?: boolean;
  selectedType: InverterType;
  onClose: () => void;
  onEdit: () => void;
  onProductionDateSave: (value: string|null) => Promise<void>;
}) {
  const versions = fwMap(inverter);
  const identifier = identifierForType(selectedType);
  const isRtu = isRtuTypeName(selectedType.name);
  const rtuFields = isRtu ? parseRtuMemo(inverter.memo) : emptyRtuMemoFields;
  const detailMemo = isRtu ? rtuFields.note : inverter.memo ?? "";

  return (
    <div className="modal-backdrop">
      <div className="modal-panel detail-panel serial-detail-panel">
        <div className="modal-header">
          <div>
            <p className="eyebrow">{selectedType.name} · {identifier.label}</p>
            <h2>{inverter.serial_number}</h2>
          </div>
          <button className="icon-button" type="button" title="닫기" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <section className="detail-section">
          <h3>기본 정보</h3>
          <dl className="detail-grid">
            <div>
              <dt>설치장소</dt>
              <dd>{inverter.location ?? "-"}</dd>
            </div>
            <div>
              <dt>설치 주소</dt>
              <dd>{inverter.location_address ?? "-"}</dd>
            </div>
            <div>
              <dt>상태</dt>
              <dd>
                <SerialStatusChip status={inverter.status}/>
              </dd>
            </div>
            <div>
              <dt>입고일</dt>
              <dd>{formatDate(inverter.received_date)}</dd>
            </div>
            <div>
              <dt>출고일</dt>
              <dd>{formatDate(inverter.shipped_date)}</dd>
            </div>
            <div>
              <dt>설치일</dt>
              <dd>{formatDate(inverter.installed_date)}</dd>
            </div>
            <div>
              <dt>탈거일</dt>
              <dd>{formatDate(inverter.removed_date)}</dd>
            </div>
          </dl>
        </section>

        <section className="detail-section production-date-section">
          <h3>생산일자</h3>
          <p className="serial-production-date">{productionDateLabel(inverter.production_date)}</p>
          {!readOnly && <ProductionDateEditor inverter={inverter} onSave={onProductionDateSave}/>}
        </section>

        <section className="detail-section">
          <h3>펌웨어 정보</h3>
          <SerialFirmwareChips versions={inverter.firmware_versions}/>
        </section>

        {isRtu && (
          <section className="detail-section">
            <h3>RTU 정보</h3>
            <dl className="detail-grid">
              <div>
                <dt>모뎀 유심 전화번호</dt>
                <dd>{rtuFields.modemPhone || "-"}</dd>
              </div>
              <div>
                <dt>종단저항 활성화</dt>
                <dd>{rtuFields.terminationEnabled || "-"}</dd>
              </div>
              <div>
                <dt>종단저항 설정 위치</dt>
                <dd>{rtuFields.terminationSource || "-"}</dd>
              </div>
            </dl>
            <div className="rtu-detail-match-list">
              {rtuFields.matches.filter((match) => match.inverter || match.distance).length > 0 ? (
                rtuFields.matches
                  .filter((match) => match.inverter || match.distance)
                  .map((match, index) => (
                    <div className="rtu-detail-match" key={match.id}>
                      <strong>매칭 인버터 {index + 1}</strong>
                      <span>{match.inverter || "-"}</span>
                      <span>거리: {match.distance || "-"}m</span>
                    </div>
                  ))
              ) : (
                <p className="detail-memo">매칭 인버터 없음</p>
              )}
            </div>
          </section>
        )}

        {inverter.import_lots.length > 0 && (
          <section className="detail-section">
            <h3>LOT / 인보이스</h3>
            <div className="lot-link-list">
              {inverter.import_lots.map((lot) => (
                <span key={lot.id} className="lot-link-pill">
                  <Link2 size={14} />
                  {lot.issue_number || lot.lot_number}
                  {lot.invoice_number ? ` · ${lot.invoice_number}` : ""}
                </span>
              ))}
            </div>
          </section>
        )}

        {detailMemo && (
          <section className="detail-section">
            <h3>메모</h3>
            <p className="detail-memo">{detailMemo}</p>
          </section>
        )}

        <InverterHistory key={`${inverter.id}-${inverter.updated_at}-${inverter.production_date}`} inverterId={inverter.id} statusLabels={statusLabels} readOnly={readOnly} />

        <div className="modal-actions">
          <button className="secondary-button" type="button" onClick={onClose}>
            닫기
          </button>
          <button className="primary-button write-action" type="button" onClick={onEdit}>
            수정
          </button>
        </div>
      </div>
    </div>
  );
}

type ScannedSerialRow = {
  id: string;
  fileName: string;
  serialNumber: string;
  source: string;
  error?: string | null;
  elapsedMs?: number | null;
  exists?: boolean;
};

function extractSerialNumber(text: string) {
  const normalized = text.toUpperCase().replace(/\s+/g, " ");
  const preferred = normalized.match(/S\/?N\s*[:：]?\s*([0-9][0-9A-Z\s-]{8,24}[A-Z])/);
  if (preferred) return formatSerialCandidate(preferred[1]);

  const candidates = normalized.match(/[0-9][0-9A-Z\s-]{8,24}[A-Z]/g) ?? [];
  for (const candidate of candidates) {
    const serialNumber = formatSerialCandidate(candidate);
    if (serialNumber) return serialNumber;
  }
  return "";
}

function formatSerialCandidate(value: string) {
  const compact = value.toUpperCase().replace(/[^0-9A-Z]/g, "");
  if (!/^\d{12}P[A-Z]?$/.test(compact) && !/^\d{8}N\d{3}B$/.test(compact)) return "";
  return `${compact.slice(0, 4)}-${compact.slice(4)}`;
}

function recognitionSourceLabel(source: string) {
  if (source === "processing") return "업로드/인식 중";
  if (source === "barcode") return "바코드 인식";
  if (source === "ocr") return "OCR 보정";
  if (source === "filename") return "파일명 인식";
  return "확인 필요";
}

function recognitionMeta(row: ScannedSerialRow) {
  const seconds =
    typeof row.elapsedMs === "number" && row.elapsedMs >= 0 ? ` · ${(row.elapsedMs / 1000).toFixed(1)}초` : "";
  return `${recognitionSourceLabel(row.source)}${seconds}`;
}

async function detectSerialFromImage(file: File) {
  const fromName = extractSerialNumber(file.name);
  try {
    const response = await recognizeSerialImages([file]);
    const detected = response.results[0];
    if (detected?.serial_number) {
      return {
        serialNumber: detected.serial_number,
        source: detected.source,
        error: detected.error,
        elapsedMs: detected.elapsed_ms
      };
    }
    if (detected?.error) {
      return {
        serialNumber: fromName,
        source: fromName ? "filename" : "manual",
        error: detected.error,
        elapsedMs: detected.elapsed_ms
      };
    }
  } catch (err) {
    return {
      serialNumber: fromName,
      source: fromName ? "filename" : "manual",
      error: err instanceof Error ? err.message : "사진을 처리하지 못했습니다."
    };
  }

  return { serialNumber: fromName, source: fromName ? "filename" : "manual" };
}

function SerialPhotoUnifiedForm({
  selectedType,
  locations,
  onClose,
  onSubmit
}: {
  selectedType: InverterType;
  locations: RegisteredLocation[];
  onClose: () => void;
  onSubmit: (payload: { createPayload?: SerialBatchPayload; statusPayload?: SerialStatusBatchPayload }) => Promise<void>;
}) {
  const [rows, setRows] = useState<ScannedSerialRow[]>([]);
  const [newLocation, setNewLocation] = useState("");
  const [newLocationAddress, setNewLocationAddress] = useState("");
  const [newReceivedDate, setNewReceivedDate] = useState("");
  const [newMemo, setNewMemo] = useState("");
  const [updateLocation, setUpdateLocation] = useState("");
  const [updateLocationAddress, setUpdateLocationAddress] = useState("");
  const [updateStatus, setUpdateStatus] = useState("shipped");
  const [updateShippedDate, setUpdateShippedDate] = useState("");
  const [updateInstalledDate, setUpdateInstalledDate] = useState<string | undefined>(undefined);
  const [updateRemovedDate, setUpdateRemovedDate] = useState("");
  const [updateMemo, setUpdateMemo] = useState("");
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const statusUpdateOptions = statusOptions.filter((option) => option.value !== "expected" && option.value !== "inventory" && option.value !== "stored");
  const existingCount = rows.filter((row) => row.exists).length;
  const newCount = rows.filter((row) => row.exists === false).length;

  async function classifyRows(nextRows: ScannedSerialRow[]) {
    const serialNumbers = Array.from(
      new Set(nextRows.map((row) => normalizeSerialInput(row.serialNumber)).filter(Boolean))
    );
    if (serialNumbers.length === 0) return nextRows;

    const lookup = await lookupSerialNumbers(serialNumbers);
    const existing = new Set(lookup.existing_serial_numbers);
    const newer = new Set(lookup.new_serial_numbers);
    return nextRows.map((row) => {
      const serialNumber = normalizeSerialInput(row.serialNumber);
      if (!serialNumber) return { ...row, exists: undefined };
      return { ...row, serialNumber, exists: existing.has(serialNumber) ? true : newer.has(serialNumber) ? false : undefined };
    });
  }

  async function handleFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    if (files.length === 0) return;

    setScanning(true);
    setError(null);
    const pendingRows: ScannedSerialRow[] = files.map((file, index) => ({
      id: `${file.name}-${file.lastModified}-${index}`,
      fileName: file.name,
      serialNumber: "",
      source: "processing"
    }));
    setRows((current) => [...current, ...pendingRows]);
    try {
      for (const [index, file] of files.entries()) {
        const pendingRow = pendingRows[index];
        try {
          const recognition = await recognizeSerialImages([file]);
          const detected = recognition.results[0];
          const detectedRow: ScannedSerialRow = {
            id: pendingRow.id,
            fileName: detected?.file_name || file.name,
            serialNumber: detected?.serial_number ?? "",
            source: detected?.source ?? "manual",
            error: detected?.error,
            elapsedMs: detected?.elapsed_ms
          };
          const [classified] = await classifyRows([detectedRow]);
          setRows((current) => current.map((row) => (row.id === pendingRow.id ? classified : row)));
        } catch (err) {
          const message = err instanceof Error ? err.message : "사진을 처리하지 못했습니다.";
          setRows((current) =>
            current.map((row) =>
              row.id === pendingRow.id ? { ...row, source: "manual", error: message } : row
            )
          );
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "사진을 처리하지 못했습니다.");
    } finally {
      setScanning(false);
      event.target.value = "";
    }
  }

  async function updateRow(id: string, serialNumber: string) {
    setRows((current) => current.map((row) => (row.id === id ? { ...row, serialNumber, exists: undefined } : row)));
  }

  async function recheckRows() {
    setScanning(true);
    setError(null);
    try {
      setRows((current) => current);
      const classified = await classifyRows(rows);
      setRows(classified);
    } catch (err) {
      setError(err instanceof Error ? err.message : "시리얼 조회를 실패했습니다.");
    } finally {
      setScanning(false);
    }
  }

  function removeRow(id: string) {
    setRows((current) => current.filter((row) => row.id !== id));
  }

  function addManualRow() {
    setRows((current) => [
      ...current,
      {
        id: `manual-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        fileName: "직접 입력",
        serialNumber: "",
        source: "manual"
      }
    ]);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalizedRows = await classifyRows(rows);
    setRows(normalizedRows);

    const newSerials = Array.from(
      new Set(normalizedRows.filter((row) => row.exists === false).map((row) => normalizeSerialInput(row.serialNumber)).filter(Boolean))
    );
    const existingSerials = Array.from(
      new Set(normalizedRows.filter((row) => row.exists === true).map((row) => normalizeSerialInput(row.serialNumber)).filter(Boolean))
    );

    if (newSerials.length === 0 && existingSerials.length === 0) {
      setError("처리할 시리얼 넘버가 없습니다.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        createPayload:
          newSerials.length > 0
            ? {
                inverter_type_id: selectedType.id,
                serial_numbers: newSerials,
                location: newLocation.trim() || null,
                location_address: newLocationAddress.trim() || addressForLocation(locations, newLocation) || null,
                status: "inventory",
                received_date: newReceivedDate || null,
                memo: newMemo.trim() || null
              }
            : undefined,
        statusPayload:
          existingSerials.length > 0
            ? {
                serial_numbers: existingSerials,
                location: updateLocation.trim() || null,
                location_address: updateLocationAddress.trim() || addressForLocation(locations, updateLocation) || null,
                status: updateStatus,
                shipped_date: updateShippedDate || null,
                ...(updateInstalledDate !== undefined ? { installed_date: updateInstalledDate || null } : {}),
                removed_date: updateRemovedDate || null,
                memo: updateMemo.trim() || null
              }
            : undefined
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "사진에서 인식한 시리얼을 처리하지 못했습니다.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop">
      <form className="modal-panel wide-modal" onSubmit={handleSubmit}>
        <div className="modal-header">
          <div>
            <p className="eyebrow">{selectedType.name}</p>
            <h2>사진으로 등록/상태 변경</h2>
          </div>
          <button className="icon-button" type="button" title="닫기" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {error && <div className="notice">{error}</div>}

        <label className="file-drop">
          <AnimatedIcon icon={Barcode} size={26} />
          <span>바코드 사진 여러 장 선택</span>
          <input type="file" accept="image/*" multiple onChange={handleFiles} />
        </label>

        <div className="photo-mode-grid">
          <section className="photo-mode-panel">
            <h3>신규 등록 {newCount > 0 ? `${newCount}대` : ""}</h3>
            <p>기존 DB에 없는 시리얼은 재고로 등록됩니다.</p>
            <LocationInput
              label="설치장소"
              value={newLocation}
              address={newLocationAddress}
              locations={locations}
              onChange={setNewLocation}
              onAddressChange={setNewLocationAddress}
            />
            <label>
              입고일
              <DateInput value={newReceivedDate} onChange={setNewReceivedDate} />
            </label>
            <label>
              메모
              <textarea value={newMemo} onChange={(event) => setNewMemo(event.target.value)} rows={2} />
            </label>
          </section>

          <section className="photo-mode-panel">
            <h3>기존 상태 변경 {existingCount > 0 ? `${existingCount}대` : ""}</h3>
            <p>이미 등록된 시리얼은 재고로 변경할 수 없습니다.</p>
            <label>
              상태
              <select value={updateStatus} onChange={(event) => setUpdateStatus(event.target.value)}>
                {statusUpdateOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <LocationInput
              label="설치장소"
              value={updateLocation}
              address={updateLocationAddress}
              locations={locations}
              onChange={setUpdateLocation}
              onAddressChange={setUpdateLocationAddress}
            />
            <div className="date-grid">
              <label>
                출고일
                <DateInput value={updateShippedDate} onChange={setUpdateShippedDate} />
              </label>
              <label>
                설치일
                <DateInput value={updateInstalledDate ?? ""} onChange={setUpdateInstalledDate} />
              </label>
              <label>
                탈거일
                <DateInput value={updateRemovedDate} onChange={setUpdateRemovedDate} />
              </label>
            </div>
            <label>
              메모
              <textarea value={updateMemo} onChange={(event) => setUpdateMemo(event.target.value)} rows={2} />
            </label>
          </section>
        </div>

        <div className="scan-results">
          <div className="scan-results-header">
            <strong>인식 결과</strong>
            <div className="scan-results-actions">
              <button className="secondary-button" type="button" onClick={addManualRow} disabled={scanning}>
                직접 추가
              </button>
              <button className="secondary-button" type="button" onClick={recheckRows} disabled={scanning || rows.length === 0}>
                다시 조회
              </button>
            </div>
          </div>
          <div className="scan-results-list">
            {rows.length === 0 ? (
              <div className="empty-cell">사진을 선택하면 신규/기존 여부가 자동 분류됩니다.</div>
            ) : (
              rows.map((row) => (
                <div className="scan-row" key={row.id}>
                  <div>
                    <strong>{row.fileName}</strong>
                    <span className={row.exists ? "scan-existing" : row.exists === false ? "scan-new" : ""}>
                      {row.exists ? "기존 상태 변경" : row.exists === false ? "신규 등록" : "확인 필요"} ·{" "}
                      {recognitionMeta(row)}
                      {row.error ? ` · ${row.error}` : ""}
                    </span>
                  </div>
                  <input
                    value={row.serialNumber}
                    aria-label={identifierForType(selectedType).label}
                    placeholder={identifierForType(selectedType).placeholder}
                    disabled={row.source === "processing"}
                    onChange={(event) => updateRow(row.id, event.target.value)}
                  />
                  <button className="row-action-button" type="button" title="제외" onClick={() => removeRow(row.id)}>
                    <X size={16} />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="modal-actions">
          <button className="secondary-button" type="button" onClick={onClose}>
            취소
          </button>
          <button className="primary-button" type="submit" disabled={saving || scanning}>
            처리
          </button>
        </div>
      </form>
    </div>
  );
}

function SerialPhotoImportFormV2({
  selectedType,
  mode,
  onClose,
  onSubmit
}: {
  selectedType: InverterType;
  mode: "create" | "status";
  onClose: () => void;
  onSubmit: (payload: any) => Promise<void>;
}) {
  const isStatusMode = mode === "status";
  const selectableStatusOptions = isStatusMode
    ? statusOptions.filter((option) => option.value !== "expected" && option.value !== "inventory" && option.value !== "stored")
    : statusOptions.filter(option => option.value !== "expected");
  const [rows, setRows] = useState<ScannedSerialRow[]>([]);
  const [location, setLocation] = useState("");
  const [status, setStatus] = useState(isStatusMode ? "shipped" : "inventory");
  const [receivedDate, setReceivedDate] = useState("");
  const [shippedDate, setShippedDate] = useState("");
  const [installedDate, setInstalledDate] = useState<string | undefined>(undefined);
  const [removedDate, setRemovedDate] = useState("");
  const [memo, setMemo] = useState("");
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    if (files.length === 0) return;

    setScanning(true);
    setError(null);
    try {
      const detectedRows: ScannedSerialRow[] = [];
      for (const [index, file] of files.entries()) {
        const detected = await detectSerialFromImage(file);
        detectedRows.push({
          id: `${file.name}-${file.lastModified}-${index}`,
          fileName: file.name,
          serialNumber: detected.serialNumber,
          source: detected.source,
          error: detected.error,
          elapsedMs: detected.elapsedMs
        });
      }
      setRows((current) => [...current, ...detectedRows]);
    } finally {
      setScanning(false);
      event.target.value = "";
    }
  }

  function updateRow(id: string, serialNumber: string) {
    setRows((current) => current.map((row) => (row.id === id ? { ...row, serialNumber } : row)));
  }

  function removeRow(id: string) {
    setRows((current) => current.filter((row) => row.id !== id));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const serialNumbers = Array.from(
      new Set(rows.map((row) => row.serialNumber.trim().toUpperCase()).filter(Boolean))
    );
    if (serialNumbers.length === 0) {
      setError("처리할 시리얼 넘버가 없습니다.");
      return;
    }
    if (isStatusMode && status === "inventory") {
      setError("이미 등록된 인버터의 사진 상태변경에서는 재고를 선택할 수 없습니다.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      if (isStatusMode) {
        await onSubmit({
          serial_numbers: serialNumbers,
          location: location.trim() || null,
          status,
          shipped_date: shippedDate || null,
          ...(installedDate !== undefined ? { installed_date: installedDate || null } : {}),
          removed_date: removedDate || null,
          memo: memo.trim() || null
        });
      } else {
        await onSubmit({
          inverter_type_id: selectedType.id,
          serial_numbers: serialNumbers,
          location: location.trim() || null,
          status,
          received_date: receivedDate || null,
          memo: memo.trim() || null
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "사진에서 인식한 시리얼을 처리하지 못했습니다.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop">
      <form className="modal-panel wide-modal" onSubmit={handleSubmit}>
        <div className="modal-header">
          <div>
            <p className="eyebrow">{selectedType.name}</p>
            <h2>{isStatusMode ? "사진으로 상태 변경" : "사진으로 일괄 등록"}</h2>
          </div>
          <button className="icon-button" type="button" title="닫기" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {error && <div className="notice">{error}</div>}

        <label className="file-drop">
          <AnimatedIcon icon={Barcode} size={26} />
          <span>바코드 사진 여러 장 선택</span>
          <input type="file" accept="image/*" multiple onChange={handleFiles} />
        </label>

        <div className="date-grid">
          <label>
            위치
            <input value={location} onChange={(event) => setLocation(event.target.value)} />
          </label>
          <label>
            상태
            <select value={status} onChange={(event) => setStatus(event.target.value)}>
              {selectableStatusOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          {isStatusMode ? (
            <>
              <label>
                출고일
                <DateInput value={shippedDate} onChange={setShippedDate} />
              </label>
              <label>
                설치일
                <DateInput value={installedDate ?? ""} onChange={setInstalledDate} />
              </label>
              <label>
                탈거일
                <DateInput value={removedDate} onChange={setRemovedDate} />
              </label>
            </>
          ) : (
            <label>
              입고일
              <DateInput value={receivedDate} onChange={setReceivedDate} />
            </label>
          )}
        </div>

        <label>
          메모
          <textarea value={memo} onChange={(event) => setMemo(event.target.value)} rows={2} />
        </label>

        <div className="scan-results">
          {scanning ? (
            <div className="empty-cell">사진을 인식하는 중</div>
          ) : rows.length === 0 ? (
            <div className="empty-cell">사진을 선택하면 인식 결과가 여기에 표시됩니다.</div>
          ) : (
            rows.map((row) => (
              <div className="scan-row" key={row.id}>
                <div>
                  <strong>{row.fileName}</strong>
                  <span>
                    {recognitionMeta(row)}
                    {row.error ? ` · ${row.error}` : ""}
                  </span>
                </div>
                <input
                  value={row.serialNumber}
                  aria-label={identifierForType(selectedType).label}
                    placeholder={identifierForType(selectedType).placeholder}
                  onChange={(event) => updateRow(row.id, event.target.value)}
                />
                <button className="row-action-button" type="button" title="제외" onClick={() => removeRow(row.id)}>
                  <X size={16} />
                </button>
              </div>
            ))
          )}
        </div>

        <div className="modal-actions">
          <button className="secondary-button" type="button" onClick={onClose}>
            취소
          </button>
          <button className="primary-button" type="submit" disabled={saving || scanning}>
            {isStatusMode ? "변경" : "등록"}
          </button>
        </div>
      </form>
    </div>
  );
}

function SerialPhotoImportForm({
  selectedType,
  onClose,
  onSubmit
}: {
  selectedType: InverterType;
  onClose: () => void;
  onSubmit: (payload: SerialBatchPayload) => Promise<void>;
}) {
  const [rows, setRows] = useState<ScannedSerialRow[]>([]);
  const [location, setLocation] = useState("");
  const [status, setStatus] = useState("inventory");
  const [receivedDate, setReceivedDate] = useState("");
  const [memo, setMemo] = useState("");
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    if (files.length === 0) return;

    setScanning(true);
    setError(null);
    try {
      const detectedRows: ScannedSerialRow[] = [];
      for (const [index, file] of files.entries()) {
        const detected = await detectSerialFromImage(file);
        detectedRows.push({
          id: `${file.name}-${file.lastModified}-${index}`,
          fileName: file.name,
          serialNumber: detected.serialNumber,
          source: detected.source,
          error: detected.error,
          elapsedMs: detected.elapsedMs
        });
      }
      setRows((current) => [...current, ...detectedRows]);
    } finally {
      setScanning(false);
      event.target.value = "";
    }
  }

  function updateRow(id: string, serialNumber: string) {
    setRows((current) => current.map((row) => (row.id === id ? { ...row, serialNumber } : row)));
  }

  function removeRow(id: string) {
    setRows((current) => current.filter((row) => row.id !== id));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const serialNumbers = Array.from(
      new Set(rows.map((row) => row.serialNumber.trim().toUpperCase()).filter(Boolean))
    );
    if (serialNumbers.length === 0) {
      setError("등록할 시리얼 넘버가 없습니다.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        inverter_type_id: selectedType.id,
        serial_numbers: serialNumbers,
        location: location.trim() || null,
        status,
        received_date: receivedDate || null,
        memo: memo.trim() || null
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "사진에서 인식한 시리얼을 등록하지 못했습니다.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop">
      <form className="modal-panel wide-modal" onSubmit={handleSubmit}>
        <div className="modal-header">
          <div>
            <p className="eyebrow">{selectedType.name}</p>
            <h2>사진으로 일괄 등록</h2>
          </div>
          <button className="icon-button" type="button" title="닫기" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {error && <div className="notice">{error}</div>}

        <label className="file-drop">
          <AnimatedIcon icon={Barcode} size={26} />
          <span>바코드 사진 여러 장 선택</span>
          <input type="file" accept="image/*" multiple onChange={handleFiles} />
        </label>

        <div className="date-grid">
          <label>
            위치
            <input value={location} onChange={(event) => setLocation(event.target.value)} />
          </label>
          <label>
            상태
            <select value={status} onChange={(event) => setStatus(event.target.value)}>
              {statusOptions.filter(option => option.value !== "expected").map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            입고일
            <DateInput value={receivedDate} onChange={setReceivedDate} />
          </label>
        </div>

        <label>
          메모
          <textarea value={memo} onChange={(event) => setMemo(event.target.value)} rows={2} />
        </label>

        <div className="scan-results">
          {scanning ? (
            <div className="empty-cell">사진을 인식하는 중</div>
          ) : rows.length === 0 ? (
            <div className="empty-cell">사진을 선택하면 인식 결과가 여기에 표시됩니다.</div>
          ) : (
            rows.map((row) => (
              <div className="scan-row" key={row.id}>
                <div>
                  <strong>{row.fileName}</strong>
                  <span>
                    {recognitionMeta(row)}
                    {row.error ? ` · ${row.error}` : ""}
                  </span>
                </div>
                <input
                  value={row.serialNumber}
                  aria-label={identifierForType(selectedType).label}
                    placeholder={identifierForType(selectedType).placeholder}
                  onChange={(event) => updateRow(row.id, event.target.value)}
                />
                <button className="row-action-button" type="button" title="제외" onClick={() => removeRow(row.id)}>
                  <X size={16} />
                </button>
              </div>
            ))
          )}
        </div>

        <div className="modal-actions">
          <button className="secondary-button" type="button" onClick={onClose}>
            취소
          </button>
          <button className="primary-button" type="submit" disabled={saving || scanning}>
            등록
          </button>
        </div>
      </form>
    </div>
  );
}

function BulkEditFormSimple({
  selectedType,
  selectedIds,
  locations,
  onClose,
  onSubmit
}: {
  selectedType: InverterType;
  selectedIds: number[];
  locations: RegisteredLocation[];
  onClose: () => void;
  onSubmit: (payload: BulkUpdatePayload) => Promise<void>;
}) {
  const components = firmwareComponents(selectedType.name);
  const [values, setValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function setValue(field: string, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const payload: BulkUpdatePayload = { ids: selectedIds };

    if (values.location?.trim()) payload.location = values.location.trim();
    if (values.location_address?.trim() || values.location?.trim()) {
      payload.location_address = values.location_address?.trim() || addressForLocation(locations, values.location) || null;
    }
    if (values.status) payload.status = values.status;
    if (values.production_date) payload.production_date = values.production_date;
    if (values.received_date) payload.received_date = values.received_date;
    if (values.shipped_date) payload.shipped_date = values.shipped_date;
    if ("installed_date" in values) payload.installed_date = values.installed_date || null;
    if (values.removed_date) payload.removed_date = values.removed_date;
    if (values.memo?.trim()) payload.memo = values.memo.trim();

    const firmware_versions = components
      .filter((component) => values[`fw_${component}`]?.trim())
      .map((component) => ({
        component,
        version: values[`fw_${component}`].trim()
      }));
    if (firmware_versions.length > 0) payload.firmware_versions = firmware_versions;

    if (Object.keys(payload).length === 1) {
      setError("수정할 값을 하나 이상 입력해주세요.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSubmit(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : "일괄 수정하지 못했습니다.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop">
      <form className="modal-panel" onSubmit={handleSubmit}>
        <div className="modal-header">
          <div>
            <p className="eyebrow">{selectedIds.length}대 선택</p>
            <h2>일괄 수정</h2>
          </div>
          <button className="icon-button" type="button" title="닫기" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {error && <div className="notice">{error}</div>}

        <div className="bulk-field enabled">
          <LocationInput
            label="설치장소"
            value={values.location ?? ""}
            address={values.location_address ?? ""}
            locations={locations}
            onChange={(value) => setValue("location", value)}
            onAddressChange={(value) => setValue("location_address", value)}
          />
        </div>

        <label className="bulk-field enabled">
          상태
          <select value={values.status ?? ""} onChange={(event) => setValue("status", event.target.value)}>
            <option value="">변경 안함</option>
            {statusOptions.filter(option => option.value !== "expected").map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <div className="date-grid bulk-date-grid">
          <label className="bulk-field enabled">
            생산일자
            <DateInput value={values.production_date ?? ""} onChange={(value) => setValue("production_date", value)} />
          </label>
          <label className="bulk-field enabled">
            입고일
            <DateInput value={values.received_date ?? ""} onChange={(value) => setValue("received_date", value)} />
          </label>
          <label className="bulk-field enabled">
            출고일
            <DateInput value={values.shipped_date ?? ""} onChange={(value) => setValue("shipped_date", value)} />
          </label>
          <label className="bulk-field enabled">
            설치일
            <DateInput value={values.installed_date ?? ""} onChange={(value) => setValue("installed_date", value)} />
          </label>
          <label className="bulk-field enabled">
            탈거일
            <DateInput value={values.removed_date ?? ""} onChange={(value) => setValue("removed_date", value)} />
          </label>
        </div>

        <div className="firmware-grid">
          {components.map((component) => (
            <label className="bulk-field enabled" key={component}>
              {component}
              <input pattern={firmwarePattern(selectedType.name)} title={/RTU|ZEE/.test(selectedType.name) ? "V1.X.X" : "6자리 숫자"} value={values[`fw_${component}`] ?? ""} onChange={(event) => setValue(`fw_${component}`, event.target.value)} />
            </label>
          ))}
        </div>

        <label className="bulk-field enabled">
          메모
          <textarea value={values.memo ?? ""} onChange={(event) => setValue("memo", event.target.value)} rows={3} />
        </label>

        <div className="modal-actions">
          <button className="secondary-button" type="button" onClick={onClose}>
            취소
          </button>
          <button className="primary-button" type="submit" disabled={saving}>
            저장
          </button>
        </div>
      </form>
    </div>
  );
}

function BulkEditForm({
  selectedType,
  selectedIds,
  onClose,
  onSubmit
}: {
  selectedType: InverterType;
  selectedIds: number[];
  onClose: () => void;
  onSubmit: (payload: BulkUpdatePayload) => Promise<void>;
}) {
  const components = firmwareComponents(selectedType.name);
  const [apply, setApply] = useState<Record<string, boolean>>({});
  const [values, setValues] = useState<Record<string, string>>({
    status: "inventory"
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function setApplyField(field: string, checked: boolean) {
    setApply((current) => ({ ...current, [field]: checked }));
  }

  function setValue(field: string, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const payload: BulkUpdatePayload = { ids: selectedIds };

    if (apply.location) payload.location = values.location || null;
    if (apply.status) payload.status = values.status || "inventory";
    if (apply.received_date) payload.received_date = values.received_date || null;
    if (apply.shipped_date) payload.shipped_date = values.shipped_date || null;
    if (apply.installed_date) payload.installed_date = values.installed_date || null;
    if (apply.removed_date) payload.removed_date = values.removed_date || null;
    if (apply.memo) payload.memo = values.memo || null;

    const firmware_versions = components
      .filter((component) => apply[`fw_${component}`])
      .map((component) => ({
        component,
        version: values[`fw_${component}`] || null
      }));
    if (firmware_versions.length > 0) payload.firmware_versions = firmware_versions;

    if (Object.keys(payload).length === 1) {
      setError("적용할 항목을 선택해주세요.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSubmit(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : "일괄 수정하지 못했습니다.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop">
      <form className="modal-panel" onSubmit={handleSubmit}>
        <div className="modal-header">
          <div>
            <p className="eyebrow">{selectedIds.length}대 선택</p>
            <h2>일괄 수정</h2>
          </div>
          <button className="icon-button" type="button" title="닫기" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {error && <div className="notice">{error}</div>}

        <BulkField enabled={!!apply.location} label="보관/설치 위치" onToggle={(checked) => setApplyField("location", checked)}>
          <input value={values.location ?? ""} onChange={(event) => setValue("location", event.target.value)} />
        </BulkField>

        <BulkField enabled={!!apply.status} label="상태" onToggle={(checked) => setApplyField("status", checked)}>
          <select value={values.status ?? "inventory"} onChange={(event) => setValue("status", event.target.value)}>
            {statusOptions.filter(option => option.value !== "expected").map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </BulkField>

        <div className="date-grid bulk-date-grid">
          <BulkField enabled={!!apply.received_date} label="입고일" onToggle={(checked) => setApplyField("received_date", checked)}>
            <DateInput value={values.received_date ?? ""} onChange={(value) => setValue("received_date", value)} />
          </BulkField>
          <BulkField enabled={!!apply.shipped_date} label="출고일" onToggle={(checked) => setApplyField("shipped_date", checked)}>
            <DateInput value={values.shipped_date ?? ""} onChange={(value) => setValue("shipped_date", value)} />
          </BulkField>
          <BulkField enabled={!!apply.installed_date} label="설치일" onToggle={(checked) => setApplyField("installed_date", checked)}>
            <DateInput value={values.installed_date ?? ""} onChange={(value) => setValue("installed_date", value)} />
          </BulkField>
          <BulkField enabled={!!apply.removed_date} label="탈거일" onToggle={(checked) => setApplyField("removed_date", checked)}>
            <DateInput value={values.removed_date ?? ""} onChange={(value) => setValue("removed_date", value)} />
          </BulkField>
        </div>

        <div className="firmware-grid">
          {components.map((component) => (
            <BulkField
              key={component}
              enabled={!!apply[`fw_${component}`]}
              label={component}
              onToggle={(checked) => setApplyField(`fw_${component}`, checked)}
            >
              <input pattern={firmwarePattern(selectedType.name)} title={/RTU|ZEE/.test(selectedType.name) ? "V1.X.X" : "6자리 숫자"} value={values[`fw_${component}`] ?? ""} onChange={(event) => setValue(`fw_${component}`, event.target.value)} />
            </BulkField>
          ))}
        </div>

        <BulkField enabled={!!apply.memo} label="메모" onToggle={(checked) => setApplyField("memo", checked)}>
          <textarea value={values.memo ?? ""} onChange={(event) => setValue("memo", event.target.value)} rows={3} />
        </BulkField>

        <div className="modal-actions">
          <button className="secondary-button" type="button" onClick={onClose}>
            취소
          </button>
          <button className="primary-button" type="submit" disabled={saving}>
            저장
          </button>
        </div>
      </form>
    </div>
  );
}

function BulkField({
  enabled,
  label,
  children,
  onToggle
}: {
  enabled: boolean;
  label: string;
  children: ReactNode;
  onToggle: (checked: boolean) => void;
}) {
  return (
    <label className={`bulk-field ${enabled ? "enabled" : ""}`}>
      <span className="bulk-field-label">
        <input type="checkbox" checked={enabled} onChange={(event) => onToggle(event.target.checked)} />
        {label}
      </span>
      <div className="bulk-field-control">{children}</div>
    </label>
  );
}
