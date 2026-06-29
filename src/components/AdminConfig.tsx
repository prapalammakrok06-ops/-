import React, { useState, useEffect } from "react";
import { SystemConfig, RouteStats, User } from "../types";
import { callRPC } from "../lib/rpc";
import { formatThaiMonthYear } from "../lib/utils";
import { Settings, Users, AlertTriangle, ShieldCheck, Printer, FileWarning, HelpCircle, X } from "lucide-react";

interface AdminConfigProps {
  config: SystemConfig;
  currentUser: User;
  onRefreshConfig: () => void;
  onRefreshData: () => void;
}

export default function AdminConfig({ config, currentUser, onRefreshConfig, onRefreshData }: AdminConfigProps) {
  const [year, setYear] = useState(2569);
  const [month, setMonth] = useState(6);
  const [depositDate, setDepositDate] = useState("");
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState({ monthlyTotal: 0, statusPending: 0 });
  const [routeStats, setRouteStats] = useState<RouteStats>({});
  const [selectedStatsPeriod, setSelectedStatsPeriod] = useState("");
  const [periods, setPeriods] = useState<string[]>([]);
  const [showSummaryPrint, setShowSummaryPrint] = useState<any>(null);

  useEffect(() => {
    if (config.current_billing) {
      const parts = config.current_billing.split("-");
      setYear(parseInt(parts[0]) || 2569);
      setMonth(parseInt(parts[1]) || 6);
      setSelectedStatsPeriod(config.current_billing);
    }
    setDepositDate(config.current_deposit_date || "");
    loadGeneralStats();
    loadRouteStats();
    loadPeriods();
  }, [config]);

  const loadGeneralStats = async () => {
    try {
      const res = await callRPC<{ monthlyTotal: number; statusPending: number }>("getDashboardStats");
      setStats(res);
    } catch (err) {
      console.error(err);
    }
  };

  const loadRouteStats = async (period?: string) => {
    try {
      const res = await callRPC<RouteStats>("getDashboardStatsByRoute", period || selectedStatsPeriod);
      setRouteStats(res);
    } catch (err) {
      console.error(err);
    }
  };

  const loadPeriods = async () => {
    try {
      const res = await callRPC<string[]>("getDistinctPeriods");
      setPeriods(res);
    } catch (err) {
      console.error(err);
    }
  };

  const adjustPeriod = (type: "year" | "month", amount: number) => {
    if (type === "year") {
      setYear((prev) => Math.max(2560, prev + amount));
    } else {
      setMonth((prev) => {
        let n = prev + amount;
        if (n > 12) {
          setYear((y) => y + 1);
          return 1;
        }
        if (n < 1) {
          setYear((y) => y - 1);
          return 12;
        }
        return n;
      });
    }
  };

  const handleSaveConfig = async () => {
    const periodStr = `${year}-${month.toString().padStart(2, "0")}`;
    if (!confirm(`คุณต้องการเปลี่ยนรอบบิลจัดเก็บประจำเดือนเป็น ${formatThaiMonthYear(periodStr)} ใช่หรือไม่?`)) {
      return;
    }

    setLoading(true);
    try {
      const res = await callRPC<{ success: boolean; message?: string }>("adminUpdateConfig", periodStr, depositDate);
      if (res.success) {
        alert("💾 บันทึกรอบบิลประปาเรียบร้อยแล้ว");
        onRefreshConfig();
        onRefreshData();
      } else {
        alert("ข้อผิดพลาด: " + res.message);
      }
    } catch (err) {
      alert("เกิดข้อผิดพลาดในการเชื่อมต่อ");
    } finally {
      setLoading(false);
    }
  };

  const handleBulkZero = async () => {
    const periodStr = `${year}-${month.toString().padStart(2, "0")}`;
    if (
      !confirm(
        `⚡ ยืนยันการจด 0 หน่วยอัตโนมัติ:\n\nระบบจะสร้างบิลค่าน้ำ 0 หน่วย (ค่ารักษามาตร 20 บาท) สำหรับผู้ใช้น้ำที่ยังไม่ได้จดมิเตอร์ค่าน้ำในรอบเดือนนี้ทั้งหมดสิบราย คุณต้องการดำเนินการต่อหรือไม่?`
      )
    ) {
      return;
    }

    setLoading(true);
    try {
      const res = await callRPC<{ success: boolean; count: number; message?: string }>("bulkRecordZeroUsage", periodStr);
      if (res.success) {
        alert(`⚡ สำเร็จ! สร้างรายการจดน้ำอัตโนมัติเรียบร้อยทั้งหมด ${res.count} รายการ`);
        onRefreshData();
        loadGeneralStats();
        loadRouteStats();
      } else {
        alert("ผิดพลาด: " + res.message);
      }
    } catch (err) {
      alert("ระบบขัดข้อง");
    } finally {
      setLoading(false);
    }
  };

  const handleArchive = async () => {
    if (
      !confirm(
        `📦 ยืนยันการปิดงวด/ย้ายประวัติเก่า:\n\nระบบจะทำการย้ายบิลรอบเก่าที่ชำระเงินเรียบร้อยแล้วไปเก็บในแผ่นประวัติ และคงเหลือบิลค้างชำระกับบิลเดือนปัจจุบันเพื่อเพิ่มความเร็วแอปพลิเคชัน\n\nต้องการดำเนินการต่อหรือไม่?`
      )
    ) {
      return;
    }

    setLoading(true);
    try {
      const res = await callRPC<{ success: boolean; count: number; message?: string }>("adminArchivePaidReadings");
      if (res.success) {
        if (res.count > 0) {
          alert(`📦 ย้ายบิลประวัติชำระเงินเข้าสู่คลังประวัติเรียบร้อยทั้งหมด ${res.count} รายการ!`);
        } else {
          alert(res.message || "ไม่มีรายการที่จะทำการย้ายในระบบ");
        }
        onRefreshData();
        loadGeneralStats();
        loadRouteStats();
      } else {
        alert("ผิดพลาด: " + res.message);
      }
    } catch (err) {
      alert("ระบบขัดข้อง");
    } finally {
      setLoading(false);
    }
  };

  const handlePrintSummary = (routeName: string, s: any) => {
    const today = new Date().toLocaleString("th-TH", { year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" });
    setShowSummaryPrint({
      route: routeName,
      units: s.units,
      total: s.total,
      collected_current: s.collected_current,
      collected_arrears: s.collected_arrears,
      total_cash: s.total_cash,
      pendingAmt: s.pendingAmt,
      paidCount: s.paidCount,
      pendingCount: s.pendingCount,
      date: today
    });
  };

  const triggerSummaryPrint = () => {
    const el = document.getElementById("summary-printable");
    if (!el) return;
    
    // Inject printing helper style
    const style = document.createElement("style");
    style.id = "summary-print-styles";
    style.innerHTML = `
      @media print {
        body * {
          visibility: hidden;
        }
        #summary-printable, #summary-printable * {
          visibility: visible;
        }
        #summary-printable {
          position: absolute;
          left: 0;
          top: 0;
          width: 80mm;
          margin: 0;
          padding: 3mm;
          font-family: monospace;
          color: #000;
          background: #fff;
        }
      }
    `;
    document.head.appendChild(style);
    window.print();
    const styleEl = document.getElementById("summary-print-styles");
    if (styleEl) styleEl.remove();
  };

  return (
    <div className="space-y-4">
      {/* Configuration Form */}
      <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-sm space-y-4">
        <div className="flex flex-col gap-1 bg-slate-50 p-4 rounded-2xl border border-slate-250/60 mb-2">
          <h3 className="font-black text-xs text-slate-700 flex items-center gap-1.5 uppercase tracking-wider m-0">
            <Settings className="w-4 h-4 text-blue-600 animate-spin" />
            <span>จัดการตั้งค่ารอบบิลและวันที่จดน้ำ</span>
          </h3>
          <p className="text-[10px] text-slate-400 font-bold m-0 mt-1 uppercase">รอบปัจจุบัน: {formatThaiMonthYear(config.current_billing)}</p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 text-center">
            <span className="text-[10px] font-black text-slate-400 block mb-2 uppercase tracking-wider">ปี พ.ศ.</span>
            <div className="flex justify-between items-center px-1">
              <button
                type="button"
                onClick={() => adjustPeriod("year", -1)}
                className="w-8 h-8 bg-white border border-slate-200 hover:bg-slate-50 font-black rounded-xl text-xs flex items-center justify-center cursor-pointer active:scale-90 transition-transform"
              >
                -
              </button>
              <b className="text-sm font-black font-mono text-blue-600">{year}</b>
              <button
                type="button"
                onClick={() => adjustPeriod("year", 1)}
                className="w-8 h-8 bg-white border border-slate-200 hover:bg-slate-50 font-black rounded-xl text-xs flex items-center justify-center cursor-pointer active:scale-90 transition-transform"
              >
                +
              </button>
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 text-center">
            <span className="text-[10px] font-black text-slate-400 block mb-2 uppercase tracking-wider">เดือน</span>
            <div className="flex justify-between items-center px-1">
              <button
                type="button"
                onClick={() => adjustPeriod("month", -1)}
                className="w-8 h-8 bg-white border border-slate-200 hover:bg-slate-50 font-black rounded-xl text-xs flex items-center justify-center cursor-pointer active:scale-90 transition-transform"
              >
                -
              </button>
              <b className="text-sm font-black font-mono text-blue-600">{month.toString().padStart(2, "0")}</b>
              <button
                type="button"
                onClick={() => adjustPeriod("month", 1)}
                className="w-8 h-8 bg-white border border-slate-200 hover:bg-slate-50 font-black rounded-xl text-xs flex items-center justify-center cursor-pointer active:scale-90 transition-transform"
              >
                +
              </button>
            </div>
          </div>
        </div>

        <div>
          <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1.5">กำหนดจ่ายเงินค่าน้ำ (วัน/เดือน/ปี)</label>
          <input
            type="text"
            value={depositDate}
            onChange={(e) => setDepositDate(e.target.value)}
            className="w-full text-xs font-bold border-2 border-slate-200 rounded-2xl px-4 py-3 bg-slate-50 focus:outline-none focus:border-blue-500 focus:bg-white text-slate-800 transition-all"
            placeholder="กำหนดส่งเงินฝาก เช่น 30/06/2569"
          />
        </div>

        <div className="space-y-2 pt-2">
          <button
            onClick={handleSaveConfig}
            disabled={loading}
            className="w-full bg-blue-600 hover:bg-blue-700 text-white text-xs py-3.5 font-black rounded-2xl shadow-md transition-all active:scale-95 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            💾 บันทึกข้อมูลรอบจัดเก็บประจำเดือน
          </button>
          
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={handleBulkZero}
              disabled={loading}
              className="bg-amber-600 hover:bg-amber-700 text-white text-[11px] py-3 font-black rounded-2xl shadow-sm transition-all active:scale-95 flex items-center justify-center gap-1 cursor-pointer"
            >
              ⚡ จด 0 หน่วยอัตโนมัติ
            </button>
            <button
              onClick={handleArchive}
              disabled={loading}
              className="bg-slate-800 hover:bg-slate-900 text-white text-[11px] py-3 font-black rounded-2xl shadow-sm transition-all active:scale-95 flex items-center justify-center gap-1 cursor-pointer"
            >
              📦 ปิดงวดและย้ายประวัติเก่า
            </button>
          </div>
        </div>
      </div>

      {/* Monthly Statistics Overview */}
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-white p-4 rounded-3xl border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div className="text-[10px] text-slate-400 font-black uppercase tracking-wider flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
            <span>ยอดเรียกเก็บเดือนนี้</span>
          </div>
          <div className="text-lg font-black text-slate-800 font-mono mt-2">{stats.monthlyTotal.toLocaleString()} บาท</div>
        </div>

        <div className="bg-white p-4 rounded-3xl border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div className="text-[10px] text-slate-400 font-black uppercase tracking-wider flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5 text-rose-500 animate-pulse" />
            <span>ยอดค้างชำระรวม</span>
          </div>
          <div className="text-lg font-black text-rose-600 font-mono mt-2">{stats.statusPending} รายการ</div>
        </div>
      </div>

      {/* Sector Stats List */}
      <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs space-y-4">
        <div className="flex justify-between items-center pb-2 border-b border-slate-100">
          <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider flex items-center gap-1 m-0">
            <Users className="w-4 h-4 text-blue-500" />
            <span>สรุปสถิติค่าน้ำแยกตามสายน้ำ</span>
          </h3>
          <select
            value={selectedStatsPeriod}
            onChange={(e) => {
              setSelectedStatsPeriod(e.target.value);
              loadRouteStats(e.target.value);
            }}
            className="text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 font-black text-blue-600 outline-none cursor-pointer"
          >
            {periods.map((p) => (
              <option key={p} value={p}>
                รอบ {p}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-3">
          {Object.keys(routeStats).map((routeName) => {
            const s = routeStats[routeName];
            return (
              <div key={routeName} className="p-4 bg-slate-50 border border-slate-200/70 rounded-2xl space-y-3">
                <div className="flex justify-between items-center border-b border-slate-200/60 pb-2">
                  <span className="font-black text-slate-800 text-xs flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-blue-500"></span>
                    {routeName}
                  </span>
                  <button
                    onClick={() => handlePrintSummary(routeName, s)}
                    className="p-1.5 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg text-slate-600 transition-all cursor-pointer active:scale-90"
                    title="พิมพ์นำส่งยอดสรุปบัญชี"
                  >
                    <Printer className="w-3.5 h-3.5 text-blue-600" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-y-2 gap-x-4 text-[10px] font-bold text-slate-500">
                  <div className="flex justify-between">
                    <span>ใช้น้ำรวม:</span>
                    <span className="text-slate-800 font-mono font-bold">{s.units} หน่วย</span>
                  </div>
                  <div className="flex justify-between">
                    <span>ยอดเต็มบิลค่าน้ำ:</span>
                    <span className="text-slate-800 font-mono font-bold">{s.total.toFixed(2)} บ.</span>
                  </div>
                  <div className="flex justify-between text-emerald-600">
                    <span>ชำระสำเร็จ:</span>
                    <span className="font-mono font-black">{s.paidCount} ราย</span>
                  </div>
                  <div className="flex justify-between text-rose-500">
                    <span>ยังไม่ชำระ:</span>
                    <span className="font-mono font-black">{s.pendingCount} ราย</span>
                  </div>
                  <div className="col-span-2 flex justify-between border-t border-slate-200/50 pt-2 font-black text-slate-700">
                    <span>💰 เก็บเงินสดได้จริงงวดนี้:</span>
                    <span className="text-emerald-600 font-mono text-xs">{s.total_cash.toFixed(2)} บ.</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Handover printable summary ticket */}
      {showSummaryPrint && (
        <div className="fixed inset-0 bg-slate-950/80 flex items-center justify-center p-4 z-50 overflow-y-auto no-print">
          <div className="bg-white rounded-3xl p-6 w-full max-w-sm shadow-2xl border border-slate-100 flex flex-col">
            <div className="flex justify-between items-center mb-3 pb-2 border-b border-slate-100">
              <span className="text-xs font-black text-slate-700 flex items-center gap-1">
                <Printer className="w-4 h-4 text-blue-600" /> ตัวอย่างใบนำส่งรายงาน
              </span>
              <button
                onClick={() => setShowSummaryPrint(null)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto bg-slate-50 p-4 rounded-xl mb-4 flex justify-center">
              <div
                id="summary-printable"
                className="bg-white p-3 w-[72mm] text-[10px] font-mono text-black leading-tight border border-slate-200 select-text"
              >
                <div className="text-center border-b border-dashed border-black pb-2 mb-2">
                  <b className="text-[12px] block">ใบนำส่งสถิติและเงินสด</b>
                  <b className="text-[10px] block">การประปาหมู่บ้านลำมะโกรก</b>
                  <span className="text-[8px] text-slate-400 font-bold uppercase tracking-wider block">Handover Summary Report</span>
                </div>

                <div className="space-y-1">
                  <p className="m-0"><b>สายจัดเก็บ:</b> {showSummaryPrint.route}</p>
                  <p className="m-0"><b>ประจำรอบงวด:</b> {formatThaiMonthYear(selectedStatsPeriod)}</p>
                  <p className="m-0"><b>วันที่ส่งยอด:</b> {showSummaryPrint.date}</p>
                  <p className="border-b border-dashed border-black my-1.5"></p>
                  
                  <div className="font-bold border border-black p-2 bg-slate-50 text-center text-[11px] mb-2 leading-tight">
                    ยอดเงินสดส่งมอบจริงทั้งสิ้น<br/>
                    <span className="text-emerald-700 text-sm font-black">{showSummaryPrint.total_cash.toFixed(2)} บาท</span>
                  </div>

                  <div className="space-y-1 text-[9px] text-slate-700 pl-1.5 leading-tight mb-2">
                    <p className="m-0">• ยอดเก็บเดือนปัจจุบัน: {showSummaryPrint.collected_current.toFixed(2)} บ.</p>
                    <p className="m-0">• ยอดเก็บหนี้ค้างอดีต: {showSummaryPrint.collected_arrears.toFixed(2)} บ.</p>
                  </div>

                  <p className="border-b border-dashed border-black my-1.5"></p>
                  
                  <p className="m-0 font-bold">📊 รายละเอียดสถิติสายน้ำ:</p>
                  <p className="m-0 pl-1.5">• ปริมาณใช้น้ำรวม: {showSummaryPrint.units} หน่วย</p>
                  <p className="m-0 pl-1.5">• ยอดเงินตั้งเรียกเก็บ: {showSummaryPrint.total.toFixed(2)} บ.</p>
                  <p className="m-0 pl-1.5">• ชำระแล้วเรียบร้อย: {showSummaryPrint.paidCount} ราย</p>
                  <p className="m-0 pl-1.5">• ค้างชำระรอเก็บเงิน: {showSummaryPrint.pendingCount} ราย (ยอดค้าง: {showSummaryPrint.pendingAmt.toFixed(2)} บ.)</p>
                  
                  <p className="border-b border-dashed border-black my-3"></p>

                  <div className="text-center space-y-6 pt-4 text-[9px]">
                    <div>
                      ลงชื่อ..................................ผู้ส่งมอบ<br/>
                      <span className="inline-block mt-1 font-bold">( {currentUser.fullname} )</span>
                    </div>
                    <div>
                      ลงชื่อ..................................ผู้รับมอบ<br/>
                      <span className="inline-block mt-1 font-bold">( แอดมินผู้ดูแลระบบประปา )</span>
                    </div>
                  </div>
                  
                  <p className="text-center font-bold text-[8px] text-slate-400 mt-6 border-t border-dotted border-slate-300 pt-1.5">-- สิ้นสุดรายงานนำส่ง --</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={triggerSummaryPrint}
                className="py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1 cursor-pointer active:scale-95"
              >
                พิมพ์ใบนำส่ง
              </button>
              <button
                onClick={() => setShowSummaryPrint(null)}
                className="py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl font-bold text-xs cursor-pointer active:scale-95"
              >
                ปิดหน้าต่าง
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
