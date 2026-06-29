import React, { useState, useEffect } from "react";
import { Customer, SystemConfig, User } from "../types";
import { callRPC } from "../lib/rpc";
import { formatThaiMonthYear, convertToThaiBuddhistYear } from "../lib/utils";
import { X, ChevronLeft, ChevronRight, Calculator, AlertTriangle, Play, HelpCircle, RotateCcw } from "lucide-react";

interface MeterModalProps {
  customer: Customer;
  config: SystemConfig;
  currentUser: User;
  onClose: () => void;
  onRefreshData: () => void;
  onCollectMoney: (billId: string, totalAmount: number, custId: string, fullname: string) => void;
  onNavigate: (direction: number) => void;
  isFirst: boolean;
  isLast: boolean;
}

export default function MeterModal({
  customer,
  config,
  currentUser,
  onClose,
  onRefreshData,
  onCollectMoney,
  onNavigate,
  isFirst,
  isLast,
}: MeterModalProps) {
  const [currentReadingStr, setCurrentReadingStr] = useState("");
  const [previousReading, setPreviousReading] = useState(0);
  const [extraItemName, setExtraItemName] = useState("");
  const [extraItemPrice, setExtraItemPrice] = useState("");
  const [loading, setLoading] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [historyList, setHistoryList] = useState<any[]>([]);

  useEffect(() => {
    if (customer) {
      setPreviousReading(customer.previous_reading || 0);
      const rec = customer.recorded_data;
      if (rec) {
        setCurrentReadingStr(rec.current_reading.toString());
        setExtraItemName(rec.other_fee > 0 ? "ค่าใช้จ่ายเพิ่ม" : "");
        setExtraItemPrice(rec.other_fee > 0 ? rec.other_fee.toString() : "");
      } else {
        setCurrentReadingStr("");
        setExtraItemName("");
        setExtraItemPrice("");
      }
      loadHistory();
    }
  }, [customer]);

  const loadHistory = async () => {
    try {
      const res = await callRPC<any[]>("getCustomerHistoryFromSheet", customer.customer_id);
      setHistoryList(res || []);
    } catch (err) {}
  };

  const appendNum = (num: number) => {
    if (customer.recorded_data?.payment_status === "ชำระแล้ว") return; // Locked
    setCurrentReadingStr((prev) => (prev === "0" ? num.toString() : prev + num));
  };

  const clearNum = () => {
    if (customer.recorded_data?.payment_status === "ชำระแล้ว") return; // Locked
    setCurrentReadingStr("");
  };

  const backspaceNum = () => {
    if (customer.recorded_data?.payment_status === "ชำระแล้ว") return; // Locked
    setCurrentReadingStr((prev) => prev.slice(0, -1));
  };

  const handleResetMeter = () => {
    if (confirm("⚠️ ต้องการเปลี่ยนมาตรน้ำใหม่หรือไม่?\n\nการดำเนินการนี้จะรีเซ็ตเลขมาตรครั้งก่อนให้เริ่มนับใหม่จาก 0")) {
      setPreviousReading(0);
    }
  };

  const handleCollectPastBill = async (past: any) => {
    const billId = past.bill_id || `${past.period}-${customer.customer_id}`;
    const amount = Number(past.total_amount) || 0;
    
    // Open payment flow directly in the parent component
    onCollectMoney(billId, amount, customer.customer_id, customer.fullname);
  };

  // Calculations
  const currentReading = parseFloat(currentReadingStr) || 0;
  let unitsUsed = currentReading - previousReading;
  if (unitsUsed < 0) unitsUsed = 0;

  const waterPrice = unitsUsed * 10;
  const serviceFee = 20.00;
  const otherFee = parseFloat(extraItemPrice) || 0;
  const total = waterPrice + serviceFee + otherFee;
  const arrearsAmount = customer.arrears_amount || 0;
  const grandTotal = total + arrearsAmount;

  // Validation Warnings
  const isLowerThanPrev = currentReadingStr !== "" && currentReading < previousReading;
  
  // Calculate average units used from history to flag extraordinarily high usage
  let isHighUsage = false;
  let avgUnits = 0;
  if (historyList.length > 0) {
    const totalPastUnits = historyList.reduce((acc, h) => acc + (h.units_used || 0), 0);
    avgUnits = totalPastUnits / historyList.length;
    isHighUsage = currentReadingStr !== "" && avgUnits > 0 && unitsUsed >= (avgUnits * 2.5) && unitsUsed > 25;
  }

  const handleSave = async () => {
    if (currentReadingStr === "") {
      alert("⚠️ กรุณากรอกเลขมิเตอร์ค่าน้ำ");
      return;
    }
    if (isLowerThanPrev) {
      alert("⚠️ ตัวเลขอ่านครั้งนี้ น้อยกว่าครั้งก่อน! กรุณาตรวจสอบตัวเลขอีกครั้ง");
      return;
    }

    setLoading(true);
    try {
      const billId = `${config.current_billing}-${customer.customer_id}`;
      const remarkData = {
        i: extraItemName.trim(),
        p: otherFee,
        arrearsAmt: arrearsAmount,
      };

      const res = await callRPC<{ success: boolean; message?: string }>("saveWaterReading", {
        bill_id: billId,
        customer_id: customer.customer_id,
        billing_period: config.current_billing,
        route_name: customer.route_name,
        previous_reading: previousReading,
        current_reading: currentReading,
        units_used: unitsUsed,
        water_amount: waterPrice,
        service_fee: serviceFee,
        other_fee: otherFee,
        vat_amount: 0,
        total_amount: total,
        recorder_by: currentUser.fullname,
        payment_status: customer.recorded_data?.payment_status || "ค้างชำระ",
        reading_remark: JSON.stringify(remarkData),
        print_count: customer.recorded_data?.print_count || 0,
      });

      if (res.success) {
        alert("💾 บันทึกเลขมิเตอร์น้ำค่าน้ำเรียบร้อยแล้ว");
        onRefreshData();
        onClose();
      } else {
        alert("ข้อผิดพลาด: " + res.message);
      }
    } catch (err) {
      alert("เกิดข้อผิดพลาดในการเซฟข้อมูล");
    } finally {
      setLoading(false);
    }
  };

  const isPaid = customer.recorded_data?.payment_status === "ชำระแล้ว";

  return (
    <div className="fixed inset-0 bg-slate-950/90 flex items-center justify-center p-3 z-50 overflow-y-auto">
      <div className="bg-white rounded-3xl p-5 w-full max-w-sm space-y-4 my-auto shadow-2xl border border-slate-200">
        
        {/* Navigation Bar inside modal */}
        <div className="border-b-2 border-slate-100 pb-3">
          <div className="flex items-center justify-between gap-2 w-full">
            <button
              type="button"
              onClick={() => onNavigate(-1)}
              disabled={isFirst}
              className="px-3.5 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-blue-600 font-bold rounded-xl shadow-xs disabled:opacity-30 disabled:cursor-not-allowed transition-all"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <div className="flex-grow text-center">
              <span className="text-[10px] text-slate-400 font-black uppercase tracking-wider block">สับเปลี่ยนการจดน้ำด่วน</span>
              <p className="font-black text-slate-800 text-sm m-0 truncate mt-0.5">
                👤 [{customer.customer_id}] {customer.fullname}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onNavigate(1)}
              disabled={isLast}
              className="px-3.5 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-blue-600 font-bold rounded-xl shadow-xs disabled:opacity-30 disabled:cursor-not-allowed transition-all"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Input & Meter Box Display */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="flex flex-col items-center justify-center border border-slate-250 bg-slate-50 rounded-2xl p-3 text-center">
            <span className="text-[10px] text-slate-400 block mb-1 font-bold uppercase">มาตรครั้งก่อน</span>
            <span className="text-xl font-black font-mono text-slate-700">{previousReading}</span>
          </div>

          <div
            className={`p-3 rounded-2xl border-2 text-center transition-all ${
              isLowerThanPrev
                ? "border-rose-500 bg-rose-50/50"
                : isHighUsage
                ? "border-amber-500 bg-amber-50/50"
                : "border-blue-500 bg-blue-50/50"
            }`}
          >
            <div className="flex justify-center items-center text-[10px] font-black uppercase mb-1 min-h-[14px]">
              {isLowerThanPrev ? (
                <span className="text-rose-600 flex items-center gap-0.5">⚠️ เลขน้อยกว่าเดิม!</span>
              ) : isHighUsage ? (
                <span className="text-amber-600 flex items-center gap-0.5">⚠️ หน่วยใช้น้ำสูงผิดปกติ!</span>
              ) : (
                <span className="text-blue-500">เลขมิเตอร์ครั้งนี้</span>
              )}
            </div>
            <input
              type="text"
              readOnly
              value={currentReadingStr}
              disabled={isPaid}
              className="w-full bg-transparent font-black text-2xl text-center text-blue-700 font-mono outline-none"
              placeholder="0000"
            />
          </div>
        </div>

        {/* Numeric On-Screen Keyboard */}
        <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-2 rounded-2xl border border-slate-200">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => (
            <button
              key={num}
              type="button"
              onClick={() => appendNum(num)}
              className="h-12 bg-white active:bg-slate-200 hover:bg-slate-50 text-slate-800 font-black text-lg rounded-xl shadow-xs cursor-pointer select-none transition-transform active:scale-95"
            >
              {num}
            </button>
          ))}
          <button
            type="button"
            onClick={clearNum}
            className="h-12 bg-rose-50 active:bg-rose-100 hover:bg-rose-100/50 text-rose-600 font-bold text-xs rounded-xl shadow-xs cursor-pointer select-none transition-transform active:scale-95"
          >
            ล้างจอ
          </button>
          <button
            type="button"
            onClick={() => appendNum(0)}
            className="h-12 bg-white active:bg-slate-200 hover:bg-slate-50 text-slate-800 font-black text-lg rounded-xl shadow-xs cursor-pointer select-none transition-transform active:scale-95"
          >
            0
          </button>
          <button
            type="button"
            onClick={backspaceNum}
            className="h-12 bg-amber-50 active:bg-amber-100 hover:bg-amber-100/50 text-amber-700 font-bold text-xs rounded-xl shadow-xs cursor-pointer select-none transition-transform active:scale-95 flex items-center justify-center"
          >
            ⌫ ลบ
          </button>
        </div>

        {/* Bill Breakdown Monospace */}
        <div className="bg-slate-900 text-slate-300 p-4 rounded-2xl font-mono text-xs space-y-1.5 shadow-md">
          <div className="flex justify-between">
            <span>หน่วยน้ำที่ใช้:</span>
            <b className="text-blue-400 font-bold font-mono">{unitsUsed} หน่วย</b>
          </div>
          <div className="flex justify-between">
            <span>ค่าน้ำประปา (หน่วยละ 10.-):</span>
            <span>{waterPrice.toFixed(2)} บ.</span>
          </div>
          <div className="flex justify-between">
            <span>ค่ารักษาบำรุงมาตร:</span>
            <span>{serviceFee.toFixed(2)} บ.</span>
          </div>
          {otherFee > 0 && (
            <div className="flex justify-between text-amber-400">
              <span>ค่าซ่อมแซม/อื่นๆเพิ่มเติม:</span>
              <span>{otherFee.toFixed(2)} บ.</span>
            </div>
          )}
          {arrearsAmount > 0 && (
            <div className="flex justify-between text-rose-400 font-bold border-t border-slate-800/80 pt-1 mt-1">
              <span>ค้างชำระเดิมสะสม:</span>
              <span>{arrearsAmount.toFixed(2)} บ.</span>
            </div>
          )}
          <div className="border-t pt-2 mt-2 border-slate-800 text-center">
            <span className="block text-[9px] text-slate-500 font-bold uppercase tracking-wider">ยอดเงินสดที่ต้องเก็บรวมทั้งสิ้น</span>
            <b className="block text-2xl text-emerald-400 font-black mt-0.5">{grandTotal.toFixed(2)} บาท</b>
          </div>
        </div>

        {/* Previous History Tab with slide animation */}
        <div className="space-y-1.5">
          <div
            onClick={() => setShowHistory(!showHistory)}
            className="bg-slate-950 border border-slate-800 rounded-xl p-3 shadow-inner cursor-pointer select-none active:bg-slate-900 transition-colors flex justify-between items-center text-xs font-bold text-cyan-400 font-mono uppercase tracking-wider"
          >
            <div className="flex items-center gap-1.5">
              <span>📋 ประวัติการใช้น้ำค่าน้ำ</span>
            </div>
            <span className={`transform transition-transform duration-200 ${showHistory ? "rotate-180" : ""}`}>▼</span>
          </div>

          {showHistory && (
            <div className="space-y-2 bg-slate-900 p-2.5 rounded-xl border border-slate-800 max-h-40 overflow-y-auto">
              {historyList.length === 0 ? (
                <div className="text-center text-slate-500 text-xs py-3 font-mono">ไม่พบประวัติค่าน้ำ</div>
              ) : (
                historyList.map((h, idx) => {
                  const isPaidHistory = h.payment_status === "ชำระแล้ว";
                  return (
                    <div
                      key={idx}
                      className="p-2.5 bg-slate-950 rounded-lg border border-slate-800/80 text-[10px] text-slate-300 font-mono space-y-1"
                    >
                      <div className="flex justify-between font-bold text-white">
                        <span>📅 รอบ {formatThaiMonthYear(h.period)}</span>
                        <span className={isPaidHistory ? "text-emerald-400" : "text-rose-400"}>
                          {h.payment_status}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>มาตรก่อน: {h.previous_reading} ➔ หลัง: {h.current_reading}</span>
                        <span>ใช้ {h.units_used} หน่วย</span>
                      </div>
                      <div className="flex justify-between text-slate-400 font-bold">
                        <span>ยอดบิลค่าน้ำ: {Number(h.total_amount).toFixed(2)} บ.</span>
                        <span>ผู้จด: {h.recorded_by}</span>
                      </div>
                      {!isPaidHistory && (
                        <button
                          type="button"
                          onClick={() => handleCollectPastBill(h)}
                          className="w-full mt-1.5 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-lg font-black text-[9px] shadow-sm transition-all text-center"
                        >
                          💰 บันทึกรับผ่อนชำระหนี้เก่า ({Number(h.total_amount).toFixed(2)} บ.)
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Repair Cost & Change Meter Toolkit collapsible details */}
        <details className="bg-slate-50 rounded-xl border border-slate-200 overflow-hidden">
          <summary className="w-full p-2.5 text-center font-bold text-slate-600 text-xs cursor-pointer bg-slate-200 select-none">
            ⚙️ กล่องเครื่องมือและค่าใช้จ่ายเพิ่มอื่นๆ
          </summary>
          <div className="p-3 space-y-3 bg-white text-xs">
            <button
              type="button"
              disabled={isPaid}
              onClick={handleResetMeter}
              className="w-full py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50 active:scale-95 transition-all shadow-xs"
            >
              <RotateCcw className="w-4 h-4" />
              <span>เปลี่ยนมาตรน้ำใหม่ (รีเซ็ตเลขครั้งก่อน)</span>
            </button>

            <div className="border-t border-slate-200 pt-2 space-y-2">
              <span className="font-black text-slate-500 block">กรอกค่าใช้จ่ายเพิ่มเติม (เช่น ท่อแตก/ท่อรั่ว)</span>
              <input
                type="text"
                disabled={isPaid}
                value={extraItemName}
                onChange={(e) => setExtraItemName(e.target.value)}
                className="w-full h-10 border border-slate-200 bg-slate-50 rounded-xl px-3 font-bold text-slate-700 focus:outline-none focus:border-blue-500"
                placeholder="เช่น ค่าซ่อมท่อแตก..."
              />
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-500 whitespace-nowrap">จำนวนเงิน:</span>
                <input
                  type="number"
                  disabled={isPaid}
                  value={extraItemPrice}
                  onChange={(e) => setExtraItemPrice(e.target.value)}
                  className="w-full h-10 border border-slate-200 bg-slate-50 text-center font-black rounded-xl text-slate-900 focus:outline-none focus:border-blue-500"
                  placeholder="0.00"
                />
                <span className="font-bold text-slate-500">บาท</span>
              </div>
            </div>
          </div>
        </details>

        {/* Modal footer save & close actions */}
        <div className="grid grid-cols-2 gap-3 pt-3 border-t">
          <button
            onClick={onClose}
            className="w-full py-3.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-2xl font-bold text-xs transition-all active:scale-95 cursor-pointer text-center"
          >
            ปิดหน้าต่าง
          </button>
          
          <button
            onClick={handleSave}
            disabled={loading || isPaid}
            className="w-full py-3.5 bg-blue-800 hover:bg-blue-900 text-white rounded-2xl font-black text-xs shadow-md transition-all active:scale-95 cursor-pointer text-center disabled:opacity-50"
          >
            {loading ? "กำลังบันทึก..." : isPaid ? "🔒 ชำระแล้ว" : "💾 บันทึกค่าน้ำ"}
          </button>
        </div>

      </div>
    </div>
  );
}
