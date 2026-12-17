import type { HistoryListEntry, Inverter, InverterChange, InverterPayload, InverterType, RegisteredLocation } from "./types";
import { demoRequest as request } from "./demo-store";

export function getInverterTypes() {
  return request<InverterType[]>("/inverter-types");
}

export function createInverterType(payload: Pick<InverterType, "name" | "model_code" | "power_kw" | "description">) {
  // The POST resolves identity; product counts are provided by the counted GET.
  return request<Pick<InverterType, "id" | "name" | "model_code" | "power_kw" | "description">>("/inverter-types", { method: "POST", body: JSON.stringify(payload) });
}

export function getInverter(id: number) {
  return request<Inverter>(`/inverters/${id}`);
}

export function getHistoryEntries(search = "") {
  return request<HistoryListEntry[]>(`/history?${new URLSearchParams({ q: search })}`);
}

export function getLocations(params: { inverterTypeId?: number; actualOnly?: boolean } = {}) {
  const searchParams = new URLSearchParams();
  if (params.inverterTypeId) searchParams.set("inverter_type_id", String(params.inverterTypeId));
  if (params.actualOnly) searchParams.set("actual_only", "true");
  const query = searchParams.toString();
  return request<RegisteredLocation[]>(`/locations${query ? `?${query}` : ""}`);
}

export function createLocation(payload: { name: string; address?: string | null }) {
  return request<RegisteredLocation>("/locations", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function updateLocation(
  location: { id: number | null; currentName: string },
  payload: { name: string; address?: string | null }
) {
  if (location.id !== null) {
    return request<RegisteredLocation>(`/locations/${location.id}`, {
      method: "PATCH",
      body: JSON.stringify(payload)
    });
  }

  return request<RegisteredLocation>("/locations/by-name", {
    method: "PATCH",
    body: JSON.stringify({ current_name: location.currentName, ...payload })
  });
}

export function deleteLocation(id: number) {
  return request<{ affected: number }>(`/locations/${id}`, {
    method: "DELETE"
  });
}

export function getInverters(params: { inverterTypeId?: number; search?: string; location?: string; status?: string }) {
  const searchParams = new URLSearchParams();
  if (params.inverterTypeId) searchParams.set("inverter_type_id", String(params.inverterTypeId));
  if (params.search) searchParams.set("search", params.search);
  if (params.location) searchParams.set("location", params.location);
  if (params.status) searchParams.set("status_filter", params.status);
  const query = searchParams.toString();
  return request<Inverter[]>(`/inverters${query ? `?${query}` : ""}`);
}

export function getInverterHistory(id: number) {
  return request<InverterChange[]>(`/inverters/${id}/history`);
}

export function createInverter(payload: InverterPayload) {
  return request<Inverter>("/inverters", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export type SerialBatchPayload = {
  inverter_type_id: number;
  serial_numbers: string[];
  location?: string | null;
  location_address?: string | null;
  status: string;
  received_date?: string | null;
  memo?: string | null;
};

export function createInvertersFromSerials(payload: SerialBatchPayload) {
  return request<{
    created: number;
    skipped: number;
    serial_numbers: string[];
    skipped_serial_numbers: string[];
  }>("/inverters/serial-batch", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export type SerialStatusBatchPayload = {
  serial_numbers: string[];
  status: string;
  location?: string | null;
  location_address?: string | null;
  shipped_date?: string | null;
  installed_date?: string | null;
  removed_date?: string | null;
  memo?: string | null;
};

export function updateInvertersStatusFromSerials(payload: SerialStatusBatchPayload) {
  return request<{
    updated: number;
    missing: number;
    serial_numbers: string[];
    missing_serial_numbers: string[];
  }>("/inverters/serial-status-batch", {
    method: "PATCH",
    body: JSON.stringify(payload)
  });
}

export function lookupSerialNumbers(serialNumbers: string[]) {
  return request<{
    existing_serial_numbers: string[];
    new_serial_numbers: string[];
  }>("/inverters/serial-lookup", {
    method: "POST",
    body: JSON.stringify({ serial_numbers: serialNumbers })
  });
}

export type SerialImageRecognitionResult = {
  results: Array<{
    file_name: string;
    serial_number: string;
    source: string;
    raw_value?: string | null;
    error?: string | null;
    elapsed_ms?: number | null;
  }>;
};

export async function recognizeSerialImages(files: File[]) {
  const formData = new FormData();
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 15000);
  files.forEach((file) => formData.append("files", file));
  try {
    return await request<SerialImageRecognitionResult>("/inverters/serial-image-recognition", {
      method: "POST",
      body: formData,
      signal: controller.signal
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new Error("서버 인식 요청 시간이 초과되었습니다. 잠시 후 다시 시도하거나 직접 입력해 주세요.");
    }
    throw err;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export function updateInverter(id: number, payload: Partial<InverterPayload>) {
  return request<Inverter>(`/inverters/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload)
  });
}

export type BulkUpdatePayload = {
  ids: number[];
  location?: string | null;
  location_address?: string | null;
  status?: string | null;
  production_date?: string | null;
  received_date?: string | null;
  shipped_date?: string | null;
  installed_date?: string | null;
  removed_date?: string | null;
  memo?: string | null;
  firmware_versions?: Array<{
    component: string;
    version?: string | null;
  }>;
};

export function bulkUpdateInverters(payload: BulkUpdatePayload) {
  return request<{ affected: number }>("/inverters/bulk", {
    method: "PATCH",
    body: JSON.stringify(payload)
  });
}

export function bulkDeleteInverters(ids: number[]) {
  return request<{ affected: number }>("/inverters/bulk-delete", {
    method: "POST",
    body: JSON.stringify({ ids })
  });
}

export function inventoryOperation(payload: {
  operation: import("./inventory").Operation; ids: number[]; location?: string | null;
  event_date?: string | null; status?: string | null;
}) {
  return request<{ affected: number }>("/inventory/operations", { method: "POST", body: JSON.stringify(payload) });
}
export type RecentEvent = { id: number; serial_number: string; event_type: string; event_date: string; location: string | null };
export function getRecentInventory() {
  return request<RecentEvent[]>("/inventory/recent");
}
