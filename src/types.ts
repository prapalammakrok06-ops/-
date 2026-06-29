export interface SystemConfig {
  org_name: string;
  current_billing: string;
  current_deposit_date: string;
}

export interface User {
  username: string;
  fullname: string;
  role: "Admin" | "Collector";
  assigned_route: string;
  status: "Active" | "Inactive";
  phone: string;
  password?: string;
}

export interface ArrearsDetail {
  period: string;
  amount: number;
  previous_reading: number;
  current_reading: number;
  units_used: number;
  water_amount: number;
  service_fee: number;
  other_fee: number;
  recorded_by: string;
}

export interface HistoryItem {
  bill_id: string;
  period: string;
  previous_reading: number;
  current_reading: number;
  units_used: number;
  water_amount: number;
  service_fee: number;
  other_fee: number;
  total_amount: number;
  payment_status: "ค้างชำระ" | "ชำระแล้ว" | "ผ่อนชำระ";
  reading_remark?: string;
  recorded_by: string;
  past_paid_accumulated?: number;
  cash_received_this_time?: number;
  final_remaining_debt?: number;
  original_full_total?: number;
}

export interface RecordedData {
  bill_id: string;
  period?: string;
  previous_reading: number;
  current_reading: number;
  units_used: number;
  water_amount: number;
  service_fee: number;
  other_fee: number;
  vat_amount: number;
  total_amount: number;
  payment_status: "ค้างชำระ" | "ชำระแล้ว";
  reading_remark: string;
  print_count: number;
  recorded_at?: string;
  recorder_by?: string;
}

export interface Customer {
  customer_id: string;
  fullname: string;
  house_number: string;
  village_no: string;
  route_name: string;
  status: "ใช้น้ำ" | "ไม่ใช้น้ำ" | "งดการใช้น้ำ";
  customer_type: string;
  maintenance_fee: number;
  is_recorded: boolean;
  recorded_data: RecordedData | null;
  previous_reading: number;
  arrears_amount: number;
  arrears_details: ArrearsDetail[];
  full_history: HistoryItem[];
  print_count: number;
}

export interface FinanceRecord {
  timestamp: string;
  period: string;
  type: "รายรับ" | "รายจ่าย";
  category: string;
  amount: number;
  details: string;
  recorder: string;
}

export interface RouteStat {
  units: number;
  total: number;
  collected_current: number;
  collected_arrears: number;
  total_cash: number;
  pendingAmt: number;
  paidCount: number;
  pendingCount: number;
  oldArrearsUnpaid?: number;
}

export type RouteStats = Record<string, RouteStat>;
