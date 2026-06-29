import React, { useState, useEffect } from "react";
import { FinanceRecord, SystemConfig, RouteStats } from "../types";
import { callRPC } from "../lib/rpc";
import { formatThaiMonthYear } from "../lib/utils";
import { Wallet, Plus, Trash2, Printer, CloudLightning, Landmark, HelpCircle, X } from "lucide-react";

interface AdminFinancesProps {
  config: SystemConfig;
}

interface TemporaryBlock {
  id: number;
  type: "รายรับ" | "รายจ่าย";
  category: string;
  amount: string;
  details: string;
  // salary helper state
  helperRoute: string;
  helperPeriod: string;
  calculatedSalary: number;
  showHelper: boolean;
}

export default function AdminFinances({ config }: AdminFinancesProps) {
  const [periods, setPeriods] = useState<string[]>([]);
  const [selectedPeriod, setSelectedStatsPeriod] = useState("");
  const [finances, setFinances] = useState<FinanceRecord[]>([]);
  const [stats, setStats] = useState({ totalIncome: 0, totalExpense: 0, balance: 0 });
  const [loading, setLoading] = useState(false);
  const [routeStats, setRouteStats] = useState<RouteStats>({});

  // Dynamic blocks for adding records
  const [blocks, setBlocks] = useState<TemporaryBlock[]>([]);
  const [blockCounter, setBlockCounter] = useState(0);

  // Printing State
  const [printPreviewData, setPrintPreviewData] = useState<any>(null);

  useEffect(() => {
    loadPeriods();
    if (config.current_billing) {
      setSelectedStatsPeriod(config.current_billing);
    }
  }, [config]);

  useEffect(() => {
    if (selectedPeriod) {
      loadFinances();
      loadRouteStats();
    }
  }, [selectedPeriod]);

  const loadPeriods = async () => {
    try {
      const res = await callRPC<string[]>("getDistinctPeriods");
      setPeriods(res);
    } catch (err) {}
  };

  const loadFinances = async () => {
    setLoading(true);
    try {
      const res = await callRPC<{ records: FinanceRecord[]; totalIncome: number; totalExpense: number; balance: number }>(
        "getFinancesData",
        selectedPeriod
      );
      setFinances(res.records || []);
      setStats({
        totalIncome: res.totalIncome,
        totalExpense: res.totalExpense,
        balance: res.balance,
      });
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const loadRouteStats = async () => {
    try {
      const res = await callRPC<RouteStats>("getDashboardStatsByRoute", selectedPeriod);
      setRouteStats(res);
    } catch (err) {
      console.error(err);
    }
  };

  const addBlock = () => {
    const nextId = blockCounter + 1;
    setBlockCounter(nextId);
    setBlocks((prev) => [
      ...prev,
      {
        id: nextId,
        type: "รายจ่าย",
        category: "ค่าจ้างคนเก็บเงิน",
        amount: "",
        details: "",
        helperRoute: "สายตรง",
        helperPeriod: selectedPeriod,
        calculatedSalary: 0,
        showHelper: true,
      },
    ]);
  };

  const removeBlock = (id: number) => {
    setBlocks((prev) => prev.filter((b) => b.id !== id));
  };

  const updateBlock = (id: number, key: keyof TemporaryBlock, value: any) => {
    setBlocks((prev) =>
      prev.map((b) => {
        if (b.id === id) {
          const updated = { ...b, [key]: value };
          // If category changes, handle automated behavior
          if (key === "category") {
            const cat = value;
            if (cat === "รายได้ค่าน้ำประปาหมู่บ้าน") {
              updated.type = "รายรับ";
            } else if (cat !== "อื่นๆ") {
              updated.type = "รายจ่าย";
            }

            if (cat === "ค่าคนดูแลระบบประปา") {
              updated.amount = "9000";
              updated.showHelper = false;
            } else if (cat === "ค่าจ้างคนเก็บเงิน" || cat === "ค่าจ้างแอดมิน" || cat === "รายได้ค่าน้ำประปาหมู่บ้าน") {
              updated.showHelper = true;
              recalculateSalaryForBlock(updated);
            } else {
              updated.showHelper = false;
              updated.amount = "";
            }
          }
          return updated;
        }
        return b;
      })
    );
  };

  const recalculateSalaryForBlock = async (block: TemporaryBlock) => {
    try {
      const statsForHelper = await callRPC<RouteStats>("getDashboardStatsByRoute", block.helperPeriod);
      const baseSalary = 500;
      let totalCash = 0;
      let calculated = 0;

      if (block.category === "ค่าจ้างคนเก็บเงิน") {
        const s = statsForHelper[block.helperRoute] || { total_cash: 0 };
        totalCash = s.total_cash || 0;
        calculated = baseSalary + totalCash * 0.07;
      } else if (block.category === "ค่าจ้างแอดมิน" || block.category === "รายได้ค่าน้ำประปาหมู่บ้าน") {
        for (let r in statsForHelper) {
          if (statsForHelper.hasOwnProperty(r)) {
            totalCash += statsForHelper[r].total_cash || 0;
          }
        }
        if (block.category === "ค่าจ้างแอดมิน") {
          calculated = baseSalary + totalCash * 0.03;
        } else {
          // รายได้ค่าน้ำประปาหมู่บ้าน
          calculated = totalCash;
        }
      }

      setBlocks((prev) =>
        prev.map((b) => (b.id === block.id ? { ...b, calculatedSalary: calculated } : b))
      );
    } catch (err) {
      console.error(err);
    }
  };

  const applyCalculatedSalary = (id: number, val: number) => {
    updateBlock(id, "amount", val.toFixed(2));
  };

  const handleSaveAll = async () => {
    if (blocks.length === 0) return;

    const recordsToSend: any[] = [];
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      const amtNum = parseFloat(b.amount);
      if (isNaN(amtNum) || amtNum <= 0) {
        alert(`❌ กรุณากรอกจำนวนเงินให้ถูกต้องสำหรับรายการย่อย #${b.id}`);
        return;
      }

      let finalCategory = b.category;
      if (b.category === "ค่าจ้างคนเก็บเงิน") {
        finalCategory = `ค่าจ้างคนเก็บเงิน (${b.helperRoute})`;
      }

      recordsToSend.push({
        type: b.type,
        category: finalCategory,
        amount: amtNum,
        details: b.details.trim(),
        recorder: "แอดมินระบบ",
      });
    }

    setLoading(true);
    try {
      const res = await callRPC<{ success: boolean; count: number; message?: string }>(
        "saveFinanceRecords",
        recordsToSend,
        selectedPeriod
      );

      if (res.success) {
        alert(`✅ บันทึกรายการบัญชีประจำงวดเรียบร้อยรวม ${res.count} รายการ!`);
        setBlocks([]);
        loadFinances();
      } else {
        alert("ข้อผิดพลาด: " + res.message);
      }
    } catch (err) {
      alert("ไม่สามารถบันทึกข้อมูลบัญชีได้");
    } finally {
      setLoading(false);
    }
  };

  const triggerPrintStatement = () => {
    const el = document.getElementById("statement-printable");
    if (!el) return;

    const style = document.createElement("style");
    style.id = "statement-print-styles";
    style.innerHTML = `
      @media print {
        body * {
          visibility: hidden;
        }
        #statement-printable, #statement-printable * {
          visibility: visible;
        }
        #statement-printable {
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
    const styleEl = document.getElementById("statement-print-styles");
    if (styleEl) styleEl.remove();
  };

  return (
    <div className="space-y-4">
      {/* Month Filter selector */}
      <div className="bg-white p-4 rounded-3xl border border-slate-200 flex justify-between items-center gap-2 text-xs shadow-xs">
        <span className="font-black text-slate-700 flex items-center gap-1.5 m-0 uppercase tracking-wider">
          <Landmark className="w-4 h-4 text-blue-600" />
          <span>บัญชีประจำรอบบิล:</span>
        </span>
        <select
          value={selectedPeriod}
          onChange={(e) => setSelectedStatsPeriod(e.target.value)}
          className="bg-slate-50 border-2 border-slate-200 rounded-2xl px-4 py-2 font-bold text-slate-700 outline-none max-w-[210px]"
        >
          {periods.map((p) => (
            <option key={p} value={p}>
              รอบ {formatThaiMonthYear(p)}
            </option>
          ))}
        </select>
      </div>

      {/* Stats Monospace Panel */}
      <div className="bg-slate-900 text-white p-5 rounded-3xl border border-slate-800 font-mono text-xs space-y-4 shadow-lg">
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="p-1 border-r border-slate-800">
            <span className="text-slate-400 block text-[9px] uppercase tracking-wider">รายรับงวดนี้</span>
            <b className="text-emerald-400 text-base block font-bold font-mono mt-1">+{stats.totalIncome.toLocaleString()}</b>
          </div>
          <div className="p-1 border-r border-slate-800">
            <span className="text-slate-400 block text-[9px] uppercase tracking-wider">รายจ่ายงวดนี้</span>
            <b className="text-rose-400 text-base block font-bold font-mono mt-1">-{stats.totalExpense.toLocaleString()}</b>
          </div>
          <div className="p-1">
            <span className="text-slate-400 block text-[9px] uppercase tracking-wider">ดุลคงเหลือ</span>
            <b className="text-blue-400 text-base block font-bold font-mono mt-1">{stats.balance.toLocaleString()}</b>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setPrintPreviewData(finances)}
          className="w-full bg-slate-800 hover:bg-slate-700 text-white font-black py-3 rounded-2xl text-center flex items-center justify-center gap-2 border border-slate-700 transition-all active:scale-[0.98] text-xs cursor-pointer"
        >
          <Printer className="w-4 h-4 text-amber-400 animate-pulse" />
          <span>พิมพ์สรุปรายรับ-รายจ่าย (80 มม.)</span>
        </button>
      </div>

      {/* Dynamic Blocks Container */}
      <div className="space-y-4">
        <div className="flex justify-between items-center px-1">
          <h3 className="font-black text-xs text-slate-700 uppercase tracking-wider flex items-center gap-1.5 m-0">
            <Wallet className="w-4 h-4 text-blue-600" />
            <span>รายการธุรกรรมเพิ่มใหม่</span>
          </h3>
          <button
            type="button"
            onClick={addBlock}
            className="bg-blue-600 hover:bg-blue-700 text-white font-black px-4 py-2.5 rounded-2xl text-xs shadow-xs flex items-center gap-1 cursor-pointer active:scale-95 transition-all"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>เพิ่มรายการ</span>
          </button>
        </div>

        <div className="space-y-4">
          {blocks.map((b) => (
            <div
              key={b.id}
              className="bg-white p-5 rounded-3xl border-2 border-blue-150 relative shadow-sm space-y-3 text-xs"
            >
              <button
                type="button"
                onClick={() => removeBlock(b.id)}
                className="absolute top-4 right-4 text-slate-400 hover:text-rose-500 p-1.5 font-bold text-sm cursor-pointer transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>

              <div className="font-black text-blue-600 text-xs border-b border-slate-100 pb-2 flex items-center gap-1">
                <span>➕ รายการบัญชีเสริม #{b.id}</span>
              </div>

              <div>
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1.5">ประเภทเงิน</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => updateBlock(b.id, "type", "รายรับ")}
                    className={`py-2.5 rounded-xl border text-center cursor-pointer transition-all ${
                      b.type === "รายรับ"
                        ? "border-2 border-emerald-500 bg-emerald-50 text-emerald-700 font-black"
                        : "border-slate-200 text-slate-500 font-bold"
                    }`}
                  >
                    📥 รายรับ
                  </button>
                  <button
                    type="button"
                    onClick={() => updateBlock(b.id, "type", "รายจ่าย")}
                    className={`py-2.5 rounded-xl border text-center cursor-pointer transition-all ${
                      b.type === "รายจ่าย"
                        ? "border-2 border-rose-500 bg-rose-50 text-rose-700 font-black"
                        : "border-slate-200 text-slate-500 font-bold"
                    }`}
                  >
                    📤 รายจ่าย
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1.5">หมวดหมู่รายการ</label>
                <select
                  value={b.category}
                  onChange={(e) => updateBlock(b.id, "category", e.target.value)}
                  className="w-full border-2 border-slate-200 rounded-2xl px-4 py-3 bg-white font-bold text-slate-700 outline-none text-xs"
                >
                  <option value="ค่าจ้างคนเก็บเงิน">ค่าจ้างคนเก็บเงิน (ฐาน 500 + ค่าแรง 7%)</option>
                  <option value="ค่าจ้างแอดมิน">ค่าจ้างแอดมิน (ฐาน 500 + ค่าแรง 3%)</option>
                  <option value="ค่าคนดูแลระบบประปา">ค่าคนดูแลระบบประปา (9,000 บาทคงที่)</option>
                  <option value="ค่าไฟฟ้าสถานีสูบน้ำ">ค่าไฟฟ้าสถานีสูบน้ำ</option>
                  <option value="ค่าซ่อมแซม/วัสดุอุปกรณ์">ค่าซ่อมแซม/วัสดุอุปกรณ์</option>
                  <option value="รายได้ค่าน้ำประปาหมู่บ้าน">รายได้ค่าน้ำประปาหมู่บ้าน</option>
                  <option value="อื่นๆ">อื่นๆ (กรอกหมวดหมู่เอง)</option>
                </select>
              </div>

              {b.showHelper && (
                <div className="bg-blue-50/70 border border-blue-200 p-4 rounded-2xl space-y-3">
                  <span className="text-[10px] font-black text-blue-700 block flex items-center gap-1 uppercase tracking-wider">
                    <CloudLightning className="w-3.5 h-3.5" />
                    <span>ช่วยคำนวณเงินคอมมิชชัน/รายรับอัตโนมัติ</span>
                  </span>

                  <div className="grid grid-cols-2 gap-2">
                    {b.category === "ค่าจ้างคนเก็บเงิน" && (
                      <select
                        value={b.helperRoute}
                        onChange={(e) => {
                          const updatedBlock = { ...b, helperRoute: e.target.value };
                          updateBlock(b.id, "helperRoute", e.target.value);
                          recalculateSalaryForBlock(updatedBlock);
                        }}
                        className="bg-white border-2 border-slate-200 rounded-xl p-2 font-bold text-slate-600 text-[11px]"
                      >
                        <option value="สายตรง">สายตรง</option>
                        <option value="สายข้างวัด">สายข้างวัด</option>
                        <option value="สายหลังโรงเรียน">สายหลังโรงเรียน</option>
                        <option value="สายวังพิกุล">สายวังพิกุล</option>
                      </select>
                    )}

                    <select
                      value={b.helperPeriod}
                      onChange={(e) => {
                        const updatedBlock = { ...b, helperPeriod: e.target.value };
                        updateBlock(b.id, "helperPeriod", e.target.value);
                        recalculateSalaryForBlock(updatedBlock);
                      }}
                      className="bg-white border-2 border-slate-200 rounded-xl p-2 font-bold text-slate-600 text-[11px] col-span-1"
                    >
                      {periods.map((p) => (
                        <option key={p} value={p}>
                          รอบ {p}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="text-[10px] font-mono text-slate-700 flex justify-between items-center pt-2.5 border-t border-blue-200/50">
                    <span className="font-bold">
                      สูตรคิดเงิน: {b.category === "ค่าจ้างคนเก็บเงิน" ? "500 + 7% ของยอดจัดเก็บ" : b.category === "ค่าจ้างแอดมิน" ? "500 + 3% ของยอดเก็บรวม" : "ยอดค่าน้ำที่เก็บได้รวม"} = <b className="text-blue-600 text-xs">{b.calculatedSalary.toFixed(2)} บ.</b>
                    </span>
                    <button
                      type="button"
                      onClick={() => applyCalculatedSalary(b.id, b.calculatedSalary)}
                      className="bg-blue-600 hover:bg-blue-700 text-white px-2.5 py-1 rounded-lg font-black text-[9px] cursor-pointer"
                    >
                      ดึงยอดนี้
                    </button>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1.5">จำนวนเงินสุทธิ (บาท)</label>
                <input
                  type="number"
                  value={b.amount}
                  onChange={(e) => updateBlock(b.id, "amount", e.target.value)}
                  className="w-full border-2 border-slate-200 bg-slate-50 rounded-2xl px-4 py-3 font-black text-slate-900 outline-none text-sm"
                  placeholder="0.00"
                />
              </div>

              <div>
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1.5">รายละเอียด / หมายเหตุ</label>
                <input
                  type="text"
                  value={b.details}
                  onChange={(e) => updateBlock(b.id, "details", e.target.value)}
                  className="w-full border-2 border-slate-200 bg-slate-50 rounded-2xl px-4 py-3 font-medium text-slate-800 outline-none"
                  placeholder="เช่น ค่าแรงประจำสัปดาห์..."
                />
              </div>
            </div>
          ))}
        </div>

        {blocks.length > 0 && (
          <button
            type="button"
            onClick={handleSaveAll}
            disabled={loading}
            className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-black py-4 rounded-3xl shadow-lg shadow-emerald-500/10 text-sm flex items-center justify-center gap-1.5 cursor-pointer transition-all active:scale-[0.99]"
          >
            💾 บันทึกทุกรายการลงฐานข้อมูลประจำงวดนี้
          </button>
        )}
      </div>

      {/* Finances Ledger History List */}
      <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs space-y-4">
        <h3 className="font-black text-[11px] text-slate-700 uppercase tracking-wider flex items-center gap-1.5 m-0">
          <Landmark className="w-4 h-4 text-slate-400" />
          <span>รายละเอียดประวัติสมุดบัญชีในรอบเดือนนี้</span>
        </h3>

        <div className="space-y-3 max-h-96 overflow-y-auto divide-y divide-slate-100 text-xs pr-1">
          {finances.length === 0 ? (
            <p className="text-center text-slate-400 text-xs py-8 m-0 font-medium">ไม่มีรายการรายรับ-รายจ่ายที่บันทึกไว้ในรอบเดือนนี้</p>
          ) : (
            finances.map((r, idx) => {
              const isIncome = r.type === "รายรับ";
              return (
                <div key={idx} className="py-3 flex justify-between items-start text-xs border-b border-slate-50 first:pt-0 last:border-b-0">
                  <div className="space-y-1 pr-2">
                    <div className="flex items-center gap-1.5 font-bold text-slate-800 flex-wrap">
                      {isIncome ? (
                        <span className="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-lg font-black text-[9px] border border-emerald-200">
                          รายรับ
                        </span>
                      ) : (
                        <span className="bg-rose-100 text-rose-800 px-2 py-0.5 rounded-lg font-black text-[9px] border border-rose-200">
                          รายจ่าย
                        </span>
                      )}
                      <span className="font-sans font-black text-slate-800">{r.category}</span>
                    </div>
                    <p className="text-slate-500 font-sans text-[11px] leading-tight m-0">{r.details || "-"}</p>
                    <p className="text-slate-400 text-[9px] font-mono mt-1 m-0">
                      {r.timestamp} | โดย: {r.recorder}
                    </p>
                  </div>
                  <b className={`font-mono text-sm ${isIncome ? "text-emerald-600" : "text-rose-600"} whitespace-nowrap text-right pl-2`}>
                    {isIncome ? "+" : "-"}
                    {r.amount.toFixed(2)} บ.
                  </b>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Monospace Ledger Print Modal */}
      {printPreviewData && (
        <div className="fixed inset-0 bg-slate-950/80 flex items-center justify-center p-4 z-50 overflow-y-auto no-print">
          <div className="bg-white rounded-3xl p-6 w-full max-w-sm shadow-2xl border border-slate-100 flex flex-col">
            <div className="flex justify-between items-center mb-3 pb-2 border-b border-slate-100">
              <span className="text-xs font-black text-slate-700 flex items-center gap-1">
                <Printer className="w-4 h-4 text-blue-600" /> ตัวอย่างรายงานบัญชี (80 มม.)
              </span>
              <button
                onClick={() => setPrintPreviewData(null)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto bg-slate-50 p-4 rounded-xl mb-4 flex justify-center">
              <div
                id="statement-printable"
                className="bg-white p-3 w-[72mm] text-[9px] font-mono text-black leading-tight border border-slate-200 select-text"
              >
                <div className="text-center border-b border-dashed border-black pb-2 mb-2">
                  <b className="text-[12px] block">รายงานสรุปรายรับ - รายจ่าย</b>
                  <b className="text-[10px] block">ระบบประปาหมู่บ้านลำมะโกรก</b>
                  <span className="text-[9px] text-blue-800 font-bold block mt-1">
                    รอบงวดบัญชี: {formatThaiMonthYear(selectedPeriod)}
                  </span>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between font-bold">
                    <span>รายรับรวมค่าน้ำ/เข้า:</span>
                    <span>+{stats.totalIncome.toFixed(2)} บ.</span>
                  </div>
                  <div className="flex justify-between font-bold text-rose-700">
                    <span>รายจ่ายรวมค่าแรง/ไฟ/ซ่อม:</span>
                    <span>-{stats.totalExpense.toFixed(2)} บ.</span>
                  </div>
                  <div className="flex justify-between font-black text-blue-800 border-t border-black pt-1 mt-1 text-[10px]">
                    <span>ยอดเงินสดดุลคงเหลือสุทธิ:</span>
                    <span className="underline decoration-double">{stats.balance.toFixed(2)} บ.</span>
                  </div>

                  <p className="border-b border-dashed border-black my-2"></p>
                  
                  <div className="text-center font-bold mb-2">[ รายละเอียดรายการประจำงวด ]</div>
                  <div className="space-y-2">
                    {printPreviewData.map((r: any, idx: number) => (
                      <div key={idx} className="border-b border-dotted border-slate-200 pb-1">
                        <div className="flex justify-between font-bold">
                          <span>{idx + 1}. {r.category}</span>
                          <span className={r.type === "รายรับ" ? "text-emerald-700" : "text-rose-700"}>
                            {r.type === "รายรับ" ? "(+)" : "(-)"}{r.amount.toFixed(2)}
                          </span>
                        </div>
                        {r.details && <p className="m-0 pl-2 text-slate-600 text-[8px] font-medium">• {r.details}</p>}
                        <p className="m-0 pl-2 text-slate-400 text-[8px]">บันทึก: {r.recorder}</p>
                      </div>
                    ))}
                  </div>

                  <p className="border-b border-dashed border-black my-2"></p>
                  <p className="text-center text-[8px] text-slate-500 m-0">
                    พิมพ์รายงานเมื่อ: {new Date().toLocaleString("th-TH")}<br/>
                    ระบบบริหารการเงินกองทุนน้ำประปาหมู่บ้าน
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={triggerPrintStatement}
                className="py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1 cursor-pointer active:scale-95"
              >
                พิมพ์รายงาน
              </button>
              <button
                onClick={() => setPrintPreviewData(null)}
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
