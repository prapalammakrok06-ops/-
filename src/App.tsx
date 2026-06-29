import React, { useState, useEffect, startTransition } from "react";
import { User, Customer, SystemConfig, RouteStats } from "./types";
import { callRPC } from "./lib/rpc";
import { formatThaiMonthYear } from "./lib/utils";
import Login from "./components/Login";
import MeterModal from "./components/MeterModal";
import InvoiceModal from "./components/InvoiceModal";
import ReceiptModal from "./components/ReceiptModal";
import AdminConfig from "./components/AdminConfig";
import AdminUsers from "./components/AdminUsers";
import AdminCustomers from "./components/AdminCustomers";
import AdminFinances from "./components/AdminFinances";
import { motion, AnimatePresence } from "motion/react";
import {
  Droplet,
  ClipboardList,
  UserCheck,
  Search,
  Camera,
  Layers,
  ChevronDown,
  LogOut,
  Settings,
  X,
  CreditCard,
  Edit,
  History,
  FileCheck,
  AlertTriangle,
  FileText,
  BadgeAlert,
  HelpCircle,
} from "lucide-react";

export default function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [config, setConfig] = useState<SystemConfig>({
    org_name: "การประปาหมู่บ้านลำมะโกรก",
    current_billing: "2569-06",
    current_deposit_date: "30/06/2569",
  });

  // Core Data
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<"home" | "admin">("home");
  const [adminSubTab, setAdminSubTab] = useState<"config" | "routes" | "members" | "finances">("config");

  // Filtering & Search
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [showSearchSuggestions, setShowSearchSuggestions] = useState(false);

  // Dropdowns & Toggles
  const [showStatsDropdown, setShowStatsDropdown] = useState(false);

  // Modals
  const [selectedMeterCustomer, setSelectedMeterCustomer] = useState<Customer | null>(null);
  const [selectedInvoiceCustomer, setSelectedInvoiceCustomer] = useState<Customer | null>(null);
  const [selectedReceiptCustomer, setSelectedReceiptCustomer] = useState<Customer | null>(null);
  const [lastPaymentAmount, setPaymentAmount] = useState(0);

  // Installment/Payment modal
  const [payModalDetails, setPayModalDetails] = useState<{
    billId: string;
    totalAmount: number;
    custId: string;
    fullname: string;
  } | null>(null);
  const [payAmountInput, setPayAmountInput] = useState("");
  const [payRemaining, setPayRemaining] = useState(0);

  // Scanner Simulator modal
  const [showScannerSimulator, setShowScannerSimulator] = useState(false);

  // Load configuration on startup
  useEffect(() => {
    loadConfig();
    const storedUser = localStorage.getItem("water_app_user");
    if (storedUser) {
      setCurrentUser(JSON.parse(storedUser));
    }
  }, []);

  useEffect(() => {
    if (currentUser) {
      loadCustomerData();
    }
  }, [currentUser, config.current_billing]);

  const loadConfig = async () => {
    try {
      const res = await callRPC<SystemConfig>("adminGetSystemConfig");
      setConfig(res);
    } catch (err) {
      console.error("Failed to load config", err);
    }
  };

  const loadCustomerData = async () => {
    if (!currentUser) return;
    setLoading(true);
    try {
      const route = currentUser.role === "Admin" ? "All" : currentUser.assigned_route;
      const res = await callRPC<{ current_billing: string; customers: Customer[] }>("getCustomerList", route);
      setCustomers(res.customers || []);
    } catch (err) {
      console.error("Failed to load customer list", err);
    } finally {
      setLoading(false);
    }
  };

  const handleLoginSuccess = (user: User) => {
    setCurrentUser(user);
    localStorage.setItem("water_app_user", JSON.stringify(user));
  };

  const handleLogout = () => {
    setCurrentUser(null);
    localStorage.removeItem("water_app_user");
  };

  // Navigations for Left/Right in Meter Reading Modal
  const handleNavigateCustomer = (direction: number) => {
    if (!selectedMeterCustomer) return;
    const currentIndex = filteredCustomers.findIndex(
      (c) => c.customer_id === selectedMeterCustomer.customer_id
    );
    const nextIndex = currentIndex + direction;
    if (nextIndex >= 0 && nextIndex < filteredCustomers.length) {
      setSelectedMeterCustomer(filteredCustomers[nextIndex]);
    }
  };

  // Computations for route statistics
  const currentRoute = currentUser?.role === "Admin" ? "All" : currentUser?.assigned_route || "All";
  
  let totalUnitsUsed = 0;
  let totalExpectedBilling = 0;
  let cashCurrentCollected = 0;
  let cashArrearsCollected = 0;
  let unpaidCurrentMonthCount = 0;
  let paidCurrentMonthCount = 0;
  let unpaidCurrentMonthAmt = 0;
  let oldArrearsUnpaidTotal = 0;

  customers.forEach((cust) => {
    // Current Period Billing Data
    if (cust.is_recorded && cust.recorded_data) {
      const uUsed = cust.recorded_data.units_used || 0;
      totalUnitsUsed += uUsed;

      const waterPrice = uUsed * 10;
      const serviceFee = 20;
      const otherFee = cust.recorded_data.other_fee || 0;
      const billExpected = waterPrice + serviceFee + otherFee;
      totalExpectedBilling += billExpected;

      const remark = cust.recorded_data.reading_remark || "";
      let parsed = false;
      if (remark.startsWith("{")) {
        try {
          const json = JSON.parse(remark);
          if (json.cash_details) {
            parsed = true;
            if (json.paid_in_period === config.current_billing || !json.paid_in_period) {
              cashCurrentCollected += json.cash_details.current_month_paid || 0;
              cashArrearsCollected += json.cash_details.arrears_collected_paid || 0;
            }
          }
        } catch (e) {}
      }

      if (cust.recorded_data.payment_status === "ชำระแล้ว") {
        paidCurrentMonthCount++;
        if (!parsed) {
          cashCurrentCollected += billExpected;
        }
      } else {
        unpaidCurrentMonthCount++;
        unpaidCurrentMonthAmt += cust.recorded_data.total_amount || 0;
        if (!parsed && billExpected > cust.recorded_data.total_amount) {
          cashCurrentCollected += (billExpected - cust.recorded_data.total_amount);
        }
      }
    } else {
      unpaidCurrentMonthCount++;
    }

    // Unpaid Historic Arrears
    if (cust.full_history) {
      cust.full_history.forEach((past) => {
        const pastAmt = past.amount || past.total_amount || 0;
        const pastStatus = past.payment_status || "ค้างชำระ";

        if (past.reading_remark?.startsWith("{")) {
          try {
            const json = JSON.parse(past.reading_remark);
            if (json.paid_in_period === config.current_billing && json.cash_details) {
              cashArrearsCollected += json.cash_details.arrears_collected_paid || 0;
            }
          } catch (e) {}
        }

        if (pastStatus !== "ชำระแล้ว" && pastAmt > 0) {
          oldArrearsUnpaidTotal += pastAmt;
        }
      });
    }
  });

  const grandTotalCashCollected = cashCurrentCollected + cashArrearsCollected;
  const netTotalDebtPending = unpaidCurrentMonthAmt + oldArrearsUnpaidTotal;

  // Search Suggestion filtering
  const suggestions = searchQuery.trim()
    ? customers.filter(
        (c) =>
          c.fullname.toLowerCase().includes(searchQuery.toLowerCase()) ||
          c.customer_id.toLowerCase().includes(searchQuery.toLowerCase())
      ).slice(0, 5)
    : [];

  // Filter main Customer cards
  const filteredCustomers = customers.filter((c) => {
    // Text search match
    const matchSearch =
      searchQuery.trim() === "" ||
      c.fullname.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.customer_id.toLowerCase().includes(searchQuery.toLowerCase());

    // Status filter match
    let matchStatus = true;
    if (statusFilter === "recorded") {
      matchStatus = c.is_recorded;
    } else if (statusFilter === "not_recorded") {
      matchStatus = !c.is_recorded;
    } else if (statusFilter === "unpaid") {
      matchStatus = c.is_recorded && c.recorded_data?.payment_status === "ค้างชำระ";
    } else if (statusFilter === "paid") {
      matchStatus = c.is_recorded && c.recorded_data?.payment_status === "ชำระแล้ว";
    }

    return matchSearch && matchStatus;
  });

  // Trigger payment / collection overlay
  const handleOpenPaymentModal = (billId: string, amount: number, custId: string, fullname: string) => {
    setPayModalDetails({ billId, totalAmount: amount, custId, fullname });
    setPayAmountInput("");
    setPayRemaining(amount);
  };

  const handlePayAmountChange = (val: string) => {
    setPayAmountInput(val);
    const valNum = parseFloat(val) || 0;
    if (payModalDetails) {
      const rem = payModalDetails.totalAmount - valNum;
      setPayRemaining(rem < 0 ? 0 : rem);
    }
  };

  const submitPayment = async () => {
    if (!payModalDetails) return;
    const amountNum = parseFloat(payAmountInput) || payModalDetails.totalAmount; // Empty means pay fully

    if (amountNum <= 0) {
      alert("⚠️ กรุณากรอกจำนวนเงินรับที่ถูกต้อง");
      return;
    }

    if (amountNum > payModalDetails.totalAmount) {
      alert(`⚠️ จำนวนเงินเกินกว่ายอดเรียกเก็บจริง (${payModalDetails.totalAmount.toFixed(2)} บ.)`);
      return;
    }

    const isPartial = amountNum < payModalDetails.totalAmount;

    setLoading(true);
    try {
      const res = await callRPC<{ success: boolean; paidAmount: number; message?: string }>("processPayment", {
        bill_id: payModalDetails.billId,
        customer_id: payModalDetails.custId,
        is_single_period: true,
        is_partial_payment: isPartial,
        partial_amount: amountNum,
      });

      if (res.success) {
        alert(isPartial ? "🟡 บันทึกผ่อนชำระสำเร็จ!" : "✅ ตัดยอดชำระเงินเต็มจำนวนสำเร็จ!");
        
        // Find matching customer to trigger receipt print modal
        const targetCust = customers.find((c) => c.customer_id === payModalDetails.custId);
        if (targetCust) {
          // Construct simulated updated recorded_data on-the-fly for modal print
          const updatedCust = {
            ...targetCust,
            recorded_data: {
              ...(targetCust.recorded_data || {
                bill_id: payModalDetails.billId,
                previous_reading: targetCust.previous_reading,
                current_reading: targetCust.previous_reading,
                units_used: 0,
                water_amount: 0,
                service_fee: 20,
                other_fee: 0,
                vat_amount: 0,
                total_amount: isPartial ? payModalDetails.totalAmount - amountNum : 0,
                payment_status: isPartial ? "ค้างชำระ" as const : "ชำระแล้ว" as const,
                reading_remark: JSON.stringify({
                  note: isPartial ? "ผ่อนสะสม" : "",
                  cash_details: { remaining_balance: payModalDetails.totalAmount - amountNum }
                }),
                print_count: 0
              }),
              total_amount: isPartial ? payModalDetails.totalAmount - amountNum : 0,
              payment_status: isPartial ? "ค้างชำระ" as const : "ชำระแล้ว" as const,
            }
          };
          
          setPaymentAmount(amountNum);
          setSelectedReceiptCustomer(updatedCust);
        }
        
        setPayModalDetails(null);
        loadCustomerData();
      } else {
        alert("ข้อผิดพลาด: " + res.message);
      }
    } catch (err) {
      alert("ไม่สามารถบันทึกธุรกรรมรับชำระได้");
    } finally {
      setLoading(false);
    }
  };

  const handleRevertPayment = async (billId: string) => {
    if (!confirm("⚠️ ต้องการยกเลิกสถานะบิลนี้เป็น 'ค้างชำระ' ใช่หรือไม่?\n\nค่าน้ำจะกลับมารอเก็บเงินสดอีกครั้ง")) {
      return;
    }

    setLoading(true);
    try {
      const res = await callRPC<{ success: boolean; message?: string }>("revertPayment", billId);
      if (res.success) {
        alert("⚠️ ยกเลิกยอดบิลชำระคืนสู่หนี้ค้างชำระเรียบร้อย!");
        loadCustomerData();
      } else {
        alert("ผิดพลาด: " + res.message);
      }
    } catch (err) {
      alert("ระบบขัดข้องขณะประมวลผลยกเลิกบิล");
    } finally {
      setLoading(false);
    }
  };

  // Barcode / QR Camera stream simulation success callback
  const handleScannerSimulatorScan = (id: string) => {
    const matched = customers.find((c) => c.customer_id === id);
    if (matched) {
      setShowScannerSimulator(false);
      setSelectedMeterCustomer(matched);
    } else {
      alert(`🔍 ไม่พบรหัสผู้ใช้น้ำ: "${id}" ในระบบ`);
    }
  };

  if (!currentUser) {
    return <Login onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col font-sans select-none text-slate-800 pb-20">
      
      {/* Header Profile Navigation Bar */}
      <header className="bg-slate-900 text-white px-4 py-3.5 shadow-md flex justify-between items-center sticky top-0 z-40">
        <div className="flex items-center gap-2">
          <div className="bg-blue-600 p-2 rounded-xl text-white">
            <Droplet className="w-5 h-5 fill-blue-100 animate-pulse" />
          </div>
          <div>
            <h2 className="font-black text-sm tracking-wider text-blue-400 flex items-center gap-1 uppercase m-0 leading-tight">
              METER WATER BY NU
            </h2>
            <p className="text-[10px] text-slate-400 font-mono m-0 mt-0.5">
              คุณ: <b>{currentUser.fullname}</b> | สิทธิ์: <span className="bg-amber-500/20 text-amber-300 px-1.5 py-0.5 rounded font-black text-[9px] uppercase">{currentUser.role}</span>
            </p>
          </div>
        </div>
        <button
          onClick={handleLogout}
          className="text-[10px] bg-slate-800 border border-slate-700 px-3 py-2 rounded-xl font-black hover:bg-rose-600 hover:text-white transition-all cursor-pointer flex items-center gap-1"
        >
          <LogOut className="w-3 h-3" />
          <span>ออกระบบ</span>
        </button>
      </header>

      {/* Main Container */}
      <main className="flex-1 p-3.5 max-w-md w-full mx-auto space-y-4">
        
        {/* ========================================================
            TAB 1: METER RECORDING & QUICK BILLING (HOME)
            ======================================================== */}
        {activeTab === "home" && (
          <div className="space-y-4 animate-[fade-in_0.2s_ease-out]">
            
            {/* Quick Stats Panel Dropdown */}
            <div
              onClick={() => setShowStatsDropdown(!showStatsDropdown)}
              className="bg-white rounded-3xl p-4 shadow-sm border border-slate-200 flex flex-col cursor-pointer select-none active:scale-[0.99] transition-all"
            >
              <div className="flex justify-between items-center w-full">
                <div>
                  <span className="text-[9px] text-slate-400 font-black uppercase tracking-wider block">รอบจัดเก็บประจำเดือน</span>
                  <h3 className="text-lg font-black text-blue-600 mt-0.5 m-0 font-sans">
                    {formatThaiMonthYear(config.current_billing)}
                  </h3>
                </div>
                <div className="text-[10px] bg-slate-50 border border-slate-200/80 px-2.5 py-1.5 rounded-xl text-slate-500 font-black flex items-center gap-1 shadow-2xs">
                  <span>📊 ดูภาพรวมเงินสด</span>
                  <ChevronDown className={`w-3 h-3 text-slate-400 transform transition-transform duration-200 ${showStatsDropdown ? "rotate-180" : ""}`} />
                </div>
              </div>

              {showStatsDropdown && (
                <div className="mt-3 pt-3 border-t border-slate-100 space-y-3">
                  <div className="w-full bg-slate-900 text-slate-100 p-4 rounded-2xl shadow-inner border border-slate-800 space-y-3">
                    <div>
                      <span className="text-[10px] text-emerald-400 font-black uppercase tracking-wider flex items-center gap-1">
                        💵 ยอดเงินสดรวมที่เก็บได้จริง (สายนี้)
                      </span>
                      <div className="text-xl font-black text-white font-mono mt-1 border-b border-slate-850 pb-2 mb-2 flex justify-between items-baseline">
                        <span className="text-emerald-400">{grandTotalCashCollected.toLocaleString(undefined, {minimumFractionDigits: 2})}</span>
                        <span className="text-[10px] font-bold text-slate-400">บาท</span>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 text-[10px] font-bold gap-2">
                      <div className="bg-slate-950/60 p-2.5 rounded-xl border border-slate-800/85 flex flex-col justify-between">
                        <span className="text-slate-400"><i className="fa-solid fa-money-bill-wave text-blue-400"></i> เก็บเดือนปัจจุบัน</span>
                        <span className="text-white font-mono font-black mt-1">{cashCurrentCollected.toFixed(2)} บ.</span>
                      </div>
                      <div className="bg-slate-950/60 p-2.5 rounded-xl border border-slate-800/85 flex flex-col justify-between">
                        <span className="text-slate-400"><i className="fa-solid fa-clock-rotate-left text-amber-400"></i> เก็บจากหนี้ค้างเก่า</span>
                        <span className="text-amber-400 font-mono font-black mt-1">{cashArrearsCollected.toFixed(2)} บ.</span>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-x-3 gap-y-2 text-[11px] font-bold text-slate-600 bg-slate-50/60 border border-slate-200 p-3 rounded-2xl">
                    <div className="flex justify-between border-b border-slate-100 pb-1.5">
                      <span>ปริมาตรใช้รวม:</span>
                      <span className="text-slate-900 font-mono">{totalUnitsUsed} หน่วย</span>
                    </div>
                    <div className="flex justify-between border-b border-slate-100 pb-1.5">
                      <span>ยอดบิลตั้งเรียกเก็บ:</span>
                      <span className="text-slate-900 font-mono">{totalExpectedBilling.toFixed(2)} บ.</span>
                    </div>
                    <div className="flex justify-between text-emerald-600">
                      <span>✅ ชำระแล้ว:</span>
                      <span className="font-mono text-slate-900 font-black">{paidCurrentMonthCount} ราย</span>
                    </div>
                    <div className="flex justify-between text-rose-500">
                      <span>⏳ ค้างบิลปัจจุบัน:</span>
                      <span className="font-mono text-slate-900 font-black">{unpaidCurrentMonthCount} ราย</span>
                    </div>
                  </div>

                  <div className="text-[11px] bg-rose-50/80 border border-rose-100 p-3 rounded-2xl space-y-1.5 text-slate-700">
                    <div className="flex justify-between items-center text-rose-600 font-bold">
                      <span>🚫 ยอดค้างบิลเดือนนี้:</span>
                      <span className="font-mono text-slate-900 font-black">{unpaidCurrentMonthAmt.toFixed(2)} บ.</span>
                    </div>
                    <div className="flex justify-between items-center text-amber-600 font-bold border-t border-rose-200/40 pt-1.5">
                      <span>⚠️ หนี้ค้างสะสมก่อนหน้า:</span>
                      <span className="font-mono text-slate-900 font-black">{oldArrearsUnpaidTotal.toFixed(2)} บ.</span>
                    </div>
                    <div className="flex justify-between items-center text-rose-700 font-black border-t border-rose-200 pt-2 text-xs bg-white/50 p-1.5 rounded-xl px-2">
                      <span>🛑 รวมหนี้ค้างส่งแอดมินสุทธิ:</span>
                      <span className="font-mono text-rose-600 font-black">{netTotalDebtPending.toFixed(2)} บ.</span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Sticky Search and Filters */}
            <div className="sticky top-[70px] z-30 bg-slate-100/95 backdrop-blur-md pb-2 pt-0.5 space-y-2">
              <div className="flex gap-2">
                <div className="relative flex-1 flex items-center">
                  <span className="absolute left-3 text-slate-400">
                    <Search className="w-4 h-4" />
                  </span>
                  
                  <input
                    type="text"
                    placeholder="พิมพ์ค้นหาชื่อ หรือ บ้านเลขที่..."
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setShowSearchSuggestions(true);
                    }}
                    onFocus={() => setShowSearchSuggestions(true)}
                    className="w-full bg-white rounded-2xl pl-9 pr-10 py-3 text-xs border-2 border-slate-200 focus:outline-none focus:border-blue-500 shadow-xs font-bold text-slate-800"
                  />
                  
                  <button
                    onClick={() => setShowScannerSimulator(true)}
                    className="absolute right-3 text-slate-400 hover:text-blue-500 p-1 text-sm cursor-pointer"
                  >
                    <Camera className="w-4 h-4 text-blue-600" />
                  </button>

                  {/* Search Autocomplete Suggestion Dropdown */}
                  {showSearchSuggestions && suggestions.length > 0 && (
                    <div className="absolute top-full left-0 right-0 bg-white mt-1.5 rounded-2xl border border-slate-200 shadow-xl overflow-hidden z-50">
                      {suggestions.map((s) => (
                        <div
                          key={s.customer_id}
                          onClick={() => {
                            setSearchQuery(s.fullname);
                            setShowSearchSuggestions(false);
                            setSelectedMeterCustomer(s);
                          }}
                          className="px-4 py-3 hover:bg-blue-50 cursor-pointer border-b border-slate-100 last:border-b-0 flex justify-between items-center transition-colors text-xs font-bold"
                        >
                          <div>
                            <span className="block text-slate-800 text-xs">{s.fullname}</span>
                            <span className="block text-[10px] text-slate-400 font-mono mt-0.5">ID: {s.customer_id} • หมู่ที่ {s.village_no}</span>
                          </div>
                          <ChevronDown className="w-4 h-4 -rotate-90 text-slate-300" />
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="w-24 bg-white rounded-2xl px-2 py-3 text-[10px] border-2 border-slate-200 focus:outline-none focus:border-blue-500 shadow-xs font-black text-slate-700 text-center appearance-none cursor-pointer bg-[url('data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22292.4%22%20height%3D%22292.4%22%3E%3Cpath%20fill%3D%22%2364748B%22%20d%3D%22M287%2069.4a17.6%2017.6%200%200%200-13-5.4H18.4c-5%200-9.3%201.8-12.9%205.4A17.6%2017.6%200%200%200%200%2082.2c0%205%201.8%209.3%205.4%2012.9l128%20127.9c3.6%203.6%207.8%205.4%2012.8%205.4s9.2-1.8%2012.8-5.4L287%2095c3.5-3.5%205.4-7.8%205.4-12.8%200-5-1.9-9.2-5.5-12.8z%22%2F%3E%3C%2Fsvg%3E')] bg-[length:8px_auto] bg-[right_8px_center] bg-no-repeat"
                >
                  <option value="">🔍 ทั้งหมด</option>
                  <option value="recorded">📝 จดแล้ว</option>
                  <option value="not_recorded">⏳ ยังไม่จด</option>
                  <option value="unpaid">❌ ค้างชำระ</option>
                  <option value="paid">✅ ชำระแล้ว</option>
                </select>
              </div>
            </div>

            {/* Customers list cards */}
            <div className="space-y-3">
              {filteredCustomers.length === 0 ? (
                <div className="text-center py-12 text-slate-400 text-xs bg-white rounded-3xl border border-slate-200/80 shadow-xs font-bold">
                  🔍 ไม่พบรายชื่อผู้ใช้น้ำที่ตรงตามตัวเลือก
                </div>
              ) : (
                filteredCustomers.map((cust) => {
                  const hasArrears = cust.arrears_amount > 0;
                  const printCount = cust.recorded_data?.print_count || 0;

                  return (
                    <div
                      key={cust.customer_id}
                      className="bg-white p-4 rounded-3xl border border-slate-200/80 shadow-xs space-y-3 transition-all hover:border-slate-350"
                    >
                      <div className="flex justify-between items-start gap-3">
                        <div className="flex-1 space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {cust.is_recorded ? (
                              cust.recorded_data?.payment_status === "ชำระแล้ว" ? (
                                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" title="ชำระเงินเรียบร้อย" />
                              ) : (
                                <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse" title="ค้างชำระ" />
                              )
                            ) : (
                              <span className="w-2.5 h-2.5 rounded-full bg-amber-500" title="ยังไม่ได้จดเลขมาตร" />
                            )}
                            <span className="font-black text-slate-800 text-base">{cust.fullname}</span>
                          </div>

                          <div className="flex flex-wrap gap-1 items-center">
                            {cust.is_recorded && (
                              <span className="bg-blue-50 text-blue-700 border border-blue-200 px-1.5 py-0.5 rounded-md text-[9px] font-black">
                                📝 จดเลขแล้ว
                              </span>
                            )}
                            {hasArrears && (
                              <span className="bg-purple-50 text-purple-700 border border-purple-200 px-1.5 py-0.5 rounded-md text-[9px] font-black">
                                ⚠️ ผ่อนอยู่/ค้างเก่า ({cust.arrears_amount} บ.)
                              </span>
                            )}
                          </div>

                          <p className="text-slate-500 text-[11px] font-medium m-0 pt-0.5">
                            🏠 บ้านเลขที่ {cust.house_number} หมู่ที่ {cust.village_no}
                            <span className="ml-1.5 bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded text-[9px] font-bold">
                              สาย {cust.route_name}
                            </span>
                          </p>
                        </div>
                        <div className="text-[10px] font-black text-slate-600 bg-slate-100 border border-slate-250 px-2 py-1 rounded-lg shrink-0 font-mono">
                          ID: {cust.customer_id}
                        </div>
                      </div>

                      {/* Main Dynamic actions on card */}
                      <div className="pt-1.5 border-t border-slate-100 mt-2">
                        {!cust.is_recorded ? (
                          <button
                            onClick={() => setSelectedMeterCustomer(cust)}
                            className="w-full h-11 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl font-black shadow-md shadow-blue-500/10 text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-transform active:scale-98"
                          >
                            <ClipboardList className="w-4 h-4" /> จดเลขมิเตอร์ค่าน้ำ
                          </button>
                        ) : cust.recorded_data?.payment_status === "ชำระแล้ว" ? (
                          <div className="grid grid-cols-3 gap-2 w-full">
                            <button
                              onClick={() => {
                                setPaymentAmount(cust.recorded_data?.total_amount || 0);
                                setSelectedReceiptCustomer(cust);
                              }}
                              className="h-11 bg-slate-900 hover:bg-slate-800 text-white rounded-xl flex flex-col items-center justify-center font-black shadow-sm text-[10px] cursor-pointer"
                            >
                              <span>ใบเสร็จ</span>
                            </button>

                            <button
                              onClick={async () => {
                                // Increment and print receipt
                                try {
                                  await callRPC("incrementPrintCount", cust.recorded_data?.bill_id);
                                  setPaymentAmount(cust.recorded_data?.total_amount || 0);
                                  setSelectedReceiptCustomer(cust);
                                  loadCustomerData();
                                } catch (err) {}
                              }}
                              className="h-11 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl flex flex-col items-center justify-center font-black shadow-md text-[10px] cursor-pointer"
                            >
                              <span>⚡ พิมพ์ด่วน</span>
                              {printCount > 0 && (
                                <span className="text-[8px] font-normal opacity-85 block">({printCount} ครั้ง)</span>
                              )}
                            </button>

                            <button
                              onClick={() => handleRevertPayment(cust.recorded_data!.bill_id)}
                              className="h-11 bg-rose-600 hover:bg-rose-700 text-white rounded-xl flex flex-col items-center justify-center font-black shadow-sm text-[10px] cursor-pointer"
                            >
                              <span>⚠️ ค้าง</span>
                            </button>
                          </div>
                        ) : (
                          // Recorded and Unpaid state
                          <div className="flex flex-col gap-2">
                            <button
                              onClick={() =>
                                handleOpenPaymentModal(
                                  cust.recorded_data!.bill_id,
                                  cust.recorded_data!.total_amount,
                                  cust.customer_id,
                                  cust.fullname
                                )
                              }
                              className="w-full h-11 bg-amber-500 hover:bg-amber-600 text-white rounded-2xl font-black shadow-lg shadow-amber-500/10 text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <CreditCard className="w-4 h-4 animate-pulse" />
                              <span>รับเงินค่าน้ำ ({cust.recorded_data!.total_amount.toFixed(2)} บ.)</span>
                            </button>

                            <div className="grid grid-cols-2 gap-2">
                              <button
                                onClick={() => setSelectedMeterCustomer(cust)}
                                className="h-9.5 bg-white border border-amber-500 hover:bg-amber-50/50 text-amber-600 rounded-xl font-black text-[10px] flex items-center justify-center gap-1 cursor-pointer"
                              >
                                <Edit className="w-3.5 h-3.5" /> แก้ไขเลข
                              </button>
                              <button
                                onClick={() => setSelectedInvoiceCustomer(cust)}
                                className="h-9.5 bg-white border border-blue-600 hover:bg-blue-50/50 text-blue-600 rounded-xl font-black text-[10px] flex items-center justify-center gap-1 cursor-pointer"
                              >
                                <FileText className="w-3.5 h-3.5" /> ใบแจ้งหนี้
                              </button>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Expandable previous histories on each customer */}
                      <div className="border-t border-slate-100 pt-2.5 mt-1.5">
                        <details className="group bg-slate-50 border border-slate-200 rounded-2xl overflow-hidden">
                          <summary className="flex justify-between items-center font-black cursor-pointer py-2.5 px-3.5 hover:bg-slate-100 text-slate-600 select-none text-[10px] uppercase tracking-wider">
                            <span className="flex items-center gap-1"><HelpCircle className="w-3.5 h-3.5 text-blue-500" /> ประวัติการใช้น้ำย้อนหลัง</span>
                            <span className="transition group-open:rotate-180"><X className="w-3 h-3 rotate-45" /></span>
                          </summary>
                          <div className="p-3 border-t border-slate-200 bg-white space-y-2">
                            {cust.full_history && cust.full_history.length > 0 ? (
                              cust.full_history.map((h, hidx) => {
                                const isItemPaid = h.payment_status === "ชำระแล้ว";
                                const historyBadge = isItemPaid
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                  : "bg-rose-50 text-rose-700 border-rose-200";

                                return (
                                  <div key={hidx} className="flex justify-between items-center text-[11px] font-mono p-2 bg-slate-50 border border-slate-200 rounded-xl">
                                    <div>
                                      <p className="m-0 font-bold text-slate-800">เดือน: {formatThaiMonthYear(h.period)}</p>
                                      <p className="m-0 text-[10px] text-slate-400 mt-0.5">เลขมาตร: {h.previous_reading} ➔ {h.current_reading}</p>
                                    </div>
                                    <div className="text-right">
                                      <span className={`px-1.5 py-0.5 border rounded-md text-[8px] font-bold ${historyBadge}`}>
                                        {h.payment_status}
                                      </span>
                                      <p className="m-0 font-bold text-slate-800 mt-1">{((h as any).total_amount ?? (h as any).amount ?? 0).toFixed(2)} บ.</p>
                                    </div>
                                  </div>
                                );
                              })
                            ) : (
                              <p className="text-center text-slate-400 text-[10px] m-0 font-medium">ไม่พบประวัติค่าน้ำย้อนหลังในระบบ</p>
                            )}
                          </div>
                        </details>
                      </div>

                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* ========================================================
            TAB 2: SYSTEM MANAGEMENT & PANELS (ADMIN)
            ======================================================== */}
        {activeTab === "admin" && currentUser.role === "Admin" && (
          <div className="space-y-4 animate-[fade-in_0.2s_ease-out]">
            
            {/* Horizontal sub-navigation tabs */}
            <div className="grid grid-cols-4 gap-1 bg-slate-200 p-1.5 rounded-2xl text-[10px] font-black text-center border border-slate-350 shadow-inner">
              <button
                onClick={() => setAdminSubTab("config")}
                className={`py-2 rounded-xl transition-all cursor-pointer ${
                  adminSubTab === "config" ? "bg-white text-blue-600 shadow-sm font-black" : "text-slate-500 font-bold"
                }`}
              >
                รอบบิล
              </button>
              <button
                onClick={() => setAdminSubTab("routes")}
                className={`py-2 rounded-xl transition-all cursor-pointer ${
                  adminSubTab === "routes" ? "bg-white text-indigo-600 shadow-sm font-black" : "text-slate-500 font-bold"
                }`}
              >
                พนักงาน
              </button>
              <button
                onClick={() => setAdminSubTab("members")}
                className={`py-2 rounded-xl transition-all cursor-pointer ${
                  adminSubTab === "members" ? "bg-white text-emerald-600 shadow-sm font-black" : "text-slate-500 font-bold"
                }`}
              >
                ผู้ใช้น้ำ
              </button>
              <button
                onClick={() => setAdminSubTab("finances")}
                className={`py-2 rounded-xl transition-all cursor-pointer ${
                  adminSubTab === "finances" ? "bg-white text-purple-600 shadow-sm font-black" : "text-slate-500 font-bold"
                }`}
              >
                รายรับ/จ่าย
              </button>
            </div>

            {/* Sub-tab view components switcher */}
            <div>
              {adminSubTab === "config" && (
                <AdminConfig
                  config={config}
                  currentUser={currentUser}
                  onRefreshConfig={loadConfig}
                  onRefreshData={loadCustomerData}
                />
              )}
              {adminSubTab === "routes" && (
                <AdminUsers onRefreshData={loadCustomerData} />
              )}
              {adminSubTab === "members" && (
                <AdminCustomers onRefreshData={loadCustomerData} />
              )}
              {adminSubTab === "finances" && (
                <AdminFinances config={config} />
              )}
            </div>

          </div>
        )}

      </main>

      {/* Floating Camera Scanner CTA (Optional, shown in mobile screens) */}
      <button
        onClick={() => setShowScannerSimulator(true)}
        className="fixed bottom-20 right-4 p-4 bg-blue-600 hover:bg-blue-700 active:scale-95 text-white rounded-full shadow-lg shadow-blue-500/20 z-40 transition-transform cursor-pointer"
        title="แสกนบาร์โค้ด"
      >
        <Camera className="w-6 h-6 animate-pulse" />
      </button>

      {/* Bottom Sticky Tab Navigation Rail */}
      <nav className="fixed bottom-0 left-0 right-0 bg-slate-900 border-t border-slate-800 flex justify-around py-2.5 z-40 max-w-md mx-auto no-print shadow-xl rounded-t-3xl">
        <button
          onClick={() => setActiveTab("home")}
          className={`flex flex-col items-center font-black text-[10px] gap-1 cursor-pointer transition-all ${
            activeTab === "home" ? "text-blue-400 font-black scale-105" : "text-slate-400 font-medium"
          }`}
        >
          <ClipboardList className="w-5 h-5" />
          <span>จดเลขมิเตอร์/ออกบิล</span>
        </button>

        {currentUser.role === "Admin" && (
          <button
            onClick={() => setActiveTab("admin")}
            className={`flex flex-col items-center font-black text-[10px] gap-1 cursor-pointer transition-all ${
              activeTab === "admin" ? "text-blue-400 font-black scale-105" : "text-slate-400 font-medium"
            }`}
          >
            <Settings className="w-5 h-5" />
            <span>จัดการระบบ</span>
          </button>
        )}
      </nav>

      {/* ========================================================
          MODALS OVERLAY AND LIGHTBOX LAYOUTS
          ======================================================== */}
      
      {/* 1. Meter Reading capture modal */}
      {selectedMeterCustomer && (
        <MeterModal
          customer={selectedMeterCustomer}
          config={config}
          currentUser={currentUser}
          onClose={() => setSelectedMeterCustomer(null)}
          onRefreshData={loadCustomerData}
          onCollectMoney={handleOpenPaymentModal}
          onNavigate={handleNavigateCustomer}
          isFirst={filteredCustomers.findIndex((c) => c.customer_id === selectedMeterCustomer.customer_id) === 0}
          isLast={filteredCustomers.findIndex((c) => c.customer_id === selectedMeterCustomer.customer_id) === filteredCustomers.length - 1}
        />
      )}

      {/* 2. 80mm Print thermal Invoice overlay modal */}
      {selectedInvoiceCustomer && (
        <InvoiceModal
          customer={selectedInvoiceCustomer}
          config={config}
          currentUser={currentUser}
          onClose={() => setSelectedInvoiceCustomer(null)}
        />
      )}

      {/* 3. 80mm Print thermal Receipt overlay modal */}
      {selectedReceiptCustomer && (
        <ReceiptModal
          customer={selectedReceiptCustomer}
          config={config}
          currentUser={currentUser}
          paymentAmount={lastPaymentAmount}
          onClose={() => setSelectedReceiptCustomer(null)}
          onPrintCompleted={loadCustomerData}
        />
      )}

      {/* 4. Partial Payment / Installment Confirm Overlay Modal */}
      {payModalDetails && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70">
          <div className="bg-white rounded-3xl p-6 w-full max-w-sm shadow-2xl border border-slate-200 text-center">
            <div className="text-5xl mb-3 animate-pulse">💰</div>
            <h2 className="text-lg font-black text-slate-800 mb-1" id="confirm-title">ยืนยันการรับชำระเงิน</h2>
            <p className="text-slate-500 text-xs font-bold mb-4" id="confirm-message">
              กรอกจำนวนเงินสดที่ชาวบ้านจ่ายจริง (จ่ายเต็ม หรือ ผ่อนบางส่วน)
            </p>

            <div className="mb-4 bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-3">
              <div className="flex justify-between items-center text-xs text-slate-500 border-b border-slate-200/60 pb-2">
                <span>ยอดที่ต้องจ่าย (รวมค้างเก่า):</span>
                <b className="text-slate-800 font-bold">{payModalDetails.totalAmount.toFixed(2)} บาท</b>
              </div>
              
              <div className="text-left">
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1.5">รับเงินสดค่าน้ำ (บาท):</label>
                <div className="flex gap-2">
                  <input
                    type="number"
                    value={payAmountInput}
                    onChange={(e) => handlePayAmountChange(e.target.value)}
                    className="w-full bg-white rounded-xl px-3 py-2 text-center text-sm font-black border-2 border-slate-250 focus:outline-none focus:border-emerald-500 text-slate-900"
                    placeholder={payModalDetails.totalAmount.toFixed(2)}
                  />
                  <button
                    type="button"
                    onClick={() => handlePayAmountChange(payModalDetails.totalAmount.toString())}
                    className="bg-emerald-100 hover:bg-emerald-200 text-emerald-700 font-black px-3 rounded-xl border border-emerald-200 text-[10px] whitespace-nowrap cursor-pointer transition-all"
                  >
                    จ่ายเต็ม
                  </button>
                </div>
              </div>

              <div className="flex justify-between items-center text-xs font-bold pt-1.5 text-slate-600">
                <span>หนี้คงเหลือยกยอดไป:</span>
                <b className={`text-sm font-black ${payRemaining > 0 ? "text-purple-600 font-bold" : "text-slate-500"}`}>
                  {payRemaining.toFixed(2)} บาท
                </b>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              <button
                onClick={() => setPayModalDetails(null)}
                className="py-3 bg-slate-100 rounded-xl font-bold text-slate-600 text-xs cursor-pointer active:scale-95"
              >
                ยกเลิก
              </button>
              <button
                onClick={submitPayment}
                className="py-3 bg-emerald-600 text-white rounded-xl font-black text-xs shadow-lg shadow-emerald-500/10 cursor-pointer active:scale-95"
              >
                ยืนยันรับชำระ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. Mock Camera Barcode / QR Scanner Simulator Overlay Modal */}
      {showScannerSimulator && (
        <div className="fixed inset-0 bg-slate-950/80 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-5 space-y-4 shadow-xl border border-slate-200">
            <div className="flex justify-between items-center border-b pb-3">
              <h3 className="font-black text-slate-800 text-sm flex items-center gap-1.5 uppercase">
                <Camera className="w-4 h-4 text-blue-600 animate-pulse" />
                <span>จำลองแสกนเนอร์ QR/Barcode สมาชิก</span>
              </h3>
              <button onClick={() => setShowScannerSimulator(false)} className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="text-center bg-slate-950/90 text-white p-6 rounded-2xl flex flex-col items-center justify-center space-y-4 border border-slate-800">
              <Droplet className="w-12 h-12 text-blue-400 animate-bounce fill-blue-100/10" />
              <div className="space-y-1.5">
                <p className="text-xs text-slate-300 font-bold m-0 leading-tight">กรุณาเลือกผู้ใช้น้ำในหมู่บ้านที่จะจำลองการสแกน</p>
                <p className="text-[10px] text-slate-500 m-0">ระบบจะทำการสับเปลี่ยนไปหน้าบันทึกจดเลขมาตรค่าน้ำทันที</p>
              </div>

              <div className="w-full space-y-2 pt-2 max-h-48 overflow-y-auto">
                {customers.map((c) => (
                  <button
                    key={c.customer_id}
                    onClick={() => handleScannerSimulatorScan(c.customer_id)}
                    className="w-full py-2 bg-slate-800 hover:bg-slate-700 text-white font-black text-[10px] rounded-xl border border-slate-700 cursor-pointer transition-all active:scale-98 text-left px-3 truncate"
                  >
                    🔍 สแกนบัตร [ID: {c.customer_id}] {c.fullname}
                  </button>
                ))}
              </div>
            </div>

            <p className="text-center text-[10px] text-slate-400 font-bold m-0">📌 สลักเล็งสแกนได้ทันทีโดยไม่ต้องรอกล้องจริง</p>
          </div>
        </div>
      )}

      {/* Global Action Blocker Indicator Overlay (Shown when writing DB) */}
      {loading && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-2xs flex items-center justify-center z-[100] select-none">
          <div className="bg-white px-8 py-6 rounded-3xl shadow-2xl flex flex-col items-center space-y-4 border border-slate-200">
            <svg className="animate-spin h-10 w-10 text-blue-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
            <div className="text-center">
              <p className="text-slate-800 font-black text-sm mb-0.5 m-0">กำลังประมวลผลข้อมูล...</p>
              <p className="text-rose-500 text-[10px] font-bold animate-pulse m-0">⚠️ กรุณารอสักครู่ ห้ามปิดหน้าจอแอป</p>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
