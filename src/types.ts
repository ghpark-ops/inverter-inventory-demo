export type InverterType = {
  id: number;
  name: string;
  model_code: string;
  power_kw: string | number | null;
  description: string | null;
  inverter_count: number;
  product_count?: number;
};

export type FirmwareVersion = {
  id: number;
  component: string;
  version: string | null;
};

export type InverterChange = {
  id: number;
  serial_number: string;
  source: string;
  created_at: string;
  changes: Array<{ field: string; before: string | null; after: string | null }>;
  backup_context: { from_time: string; from_file: string; to_file: string } | null;
};

export type HistoryListEntry = {
  id: number;
  inverter_id: number;
  serial_number: string;
  content: string;
  created_at: string;
};

export type BackupHistoryResult = {
  backup_count: number;
  first_backup_at: string | null;
  last_backup_at: string | null;
  candidates: number;
  imported: number;
  duplicates: number;
  unmatched: number;
  skipped_live: number;
  invalid_files: string[];
  dry_run: boolean;
};

export type InventoryEvent = {
  id: number;
  event_type: string;
  event_date: string;
  location: string | null;
  notes: string | null;
  created_at: string;
};

export type RegisteredLocation = {
  id: number | null;
  name: string;
  address: string | null;
};

export type Inverter = {
  id: number;
  inverter_type_id: number;
  inverter_type: Omit<InverterType, "id" | "inverter_count">;
  serial_number: string;
  location: string | null;
  location_address: string | null;
  status: string;
  production_date: string | null;
  received_date: string | null;
  shipped_date: string | null;
  installed_date: string | null;
  removed_date: string | null;
  memo: string | null;
  firmware_versions: FirmwareVersion[];
  events: InventoryEvent[];
  import_lots: ImportLotReference[];
  created_at: string;
  updated_at: string;
};

export type InverterPayload = {
  inverter_type_id: number;
  serial_number: string;
  location?: string | null;
  location_address?: string | null;
  status: string;
  production_date?: string | null;
  received_date?: string | null;
  shipped_date?: string | null;
  installed_date?: string | null;
  removed_date?: string | null;
  memo?: string | null;
  firmware_versions: Array<{
    component: string;
    version?: string | null;
  }>;
};

export type ImportLotReference = {
  id: number;
  lot_number: string;
  issue_number: string | null;
  invoice_number: string | null;
  invoice_date: string | null;
  supplier: string | null;
  product_name: string | null;
  invoice_original_filename: string | null;
};

export type ImportLotSerial = {
  id: number;
  serial_number: string;
  inverter_id: number | null;
  matched: boolean;
  model_matched: boolean;
  inventory_reflected: boolean;
  inverter_type_name: string | null;
  location: string | null;
  location_address: string | null;
  status: string | null;
};

export type ImportLot = {
  id: number;
  lot_number: string;
  issue_number: string | null;
  effective_date: string | null;
  progress_status: string | null;
  import_purpose: string | null;
  representative_item_code: string | null;
  closing_date: string | null;
  assigned_person: string | null;
  inverter_type_id: number | null;
  inverter_type_name: string | null;
  invoice_number: string | null;
  invoice_date: string | null;
  supplier: string | null;
  product_name: string | null;
  quantity: number | null;
  memo: string | null;
  invoice_original_filename: string | null;
  invoice_content_type: string | null;
  invoice_size_bytes: number | null;
  documents: ImportLotDocument[];
  serial_count: number;
  matched_count: number;
  serials: ImportLotSerial[];
  created_at: string;
  updated_at: string;
};

export type ImportLotDocument = {
  id: number;
  original_filename: string;
  content_type: string | null;
  size_bytes: number | null;
  created_at: string;
};

export type ImportLotPayload = {
  lot_number: string;
  issue_number?: string | null;
  effective_date?: string | null;
  progress_status?: string | null;
  import_purpose?: string | null;
  representative_item_code?: string | null;
  closing_date?: string | null;
  assigned_person?: string | null;
  inverter_type_id?: number | null;
  invoice_number?: string | null;
  invoice_date?: string | null;
  supplier?: string | null;
  product_name?: string | null;
  quantity?: number | null;
  memo?: string | null;
  serial_numbers: string[];
  invoice_file?: File | null;
  import_documents?: File[];
};
