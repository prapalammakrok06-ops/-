import React, { useEffect, useState } from "react";
import { Customer, SystemConfig, User } from "../types";
import { formatThaiMonthYear, convertToThaiBuddhistYear, ThaiBahtText } from "../lib/utils";
import { callRPC } from "../lib/rpc";
import { X, Printer } from "lucide-react";

interface ReceiptModalProps {
  customer: Customer;
  config: SystemConfig;
  currentUser: User;
  paymentAmount: number;
  onClose: () => void;
  onPrintCompleted?: (newCount: number) => void;
}

export default function ReceiptModal({
  customer,
  config,
  currentUser,
  paymentAmount,
  onClose,
  onPrintCompleted,
}: ReceiptModalProps) {
  const [printCount, setPrintCount] = useState(0);

  useEffect(() => {
    if (customer.recorded_data) {
      setPrintCount(customer.recorded_data.print_count || 0);
    }
  }, [customer]);

  useEffect(() => {
    const style = document.createElement("style");
    style.id = "receipt-print-styles";
    style.innerHTML = `
      @media print {
        body * {
          visibility: hidden;
        }
        #printable-receipt, #printable-receipt * {
          visibility: visible;
        }
        #printable-receipt {
          position: absolute;
          left: 0;
          top: 0;
          width: 80mm;
          margin: 0;
          padding: 3mm;
          font-family: 'Courier New', Courier, monospace;
          color: #000;
          background: #fff;
        }
        .no-print {
          display: none !important;
        }
      }
    `;
    document.head.appendChild(style);
    return () => {
      const el = document.getElementById("receipt-print-styles");
      if (el) el.remove();
    };
  }, []);

  const handlePrint = async () => {
    window.print();
    if (customer.recorded_data) {
      try {
        const res = await callRPC<{ success: boolean; count: number }>("incrementPrintCount", customer.recorded_data.bill_id);
        if (res.success) {
          setPrintCount(res.count);
          if (onPrintCompleted) {
            onPrintCompleted(res.count);
          }
        }
      } catch (err) {
        console.error("Failed to increment print count", err);
      }
    }
  };

  const recorded = customer.recorded_data;
  if (!recorded) return null;

  const previousReading = recorded.previous_reading || 0;
  const currentReading = recorded.current_reading || 0;
  const unitsUsed = recorded.units_used || 0;
  const waterPrice = recorded.water_amount || 0;
  const serviceFee = recorded.service_fee || 20;
  const otherFee = recorded.other_fee || 0;
  const originalBillTotal = waterPrice + serviceFee + otherFee;

  // Determine if it was a partial payment
  let isPartialPayment = false;
  let partialPaidAmount = paymentAmount;
  let partialRemainingDebt = 0;

  const rawRemark = recorded.reading_remark || "";
  if (rawRemark.startsWith("{")) {
    try {
      const rJson = JSON.parse(rawRemark);
      if (rJson.note && (rJson.note.includes("ผ่อน") || rJson.note.includes("บางส่วน"))) {
        isPartialPayment = true;
        partialPaidAmount = paymentAmount;
        partialRemainingDebt = rJson.cash_details?.remaining_balance || 0;
      }
    } catch (e) {}
  }

  return (
    <div className="fixed inset-0 bg-slate-950/70 flex items-center justify-center p-4 z-50 overflow-y-auto no-print">
      <div className="bg-white rounded-3xl p-6 w-full max-w-sm shadow-2xl border border-slate-100 flex flex-col max-h-[90vh]">
        <div className="flex justify-between items-center mb-4 border-b border-slate-100 pb-3">
          <h3 className="font-black text-slate-800 text-sm flex items-center gap-1.5">
            <span>🧾 ตัวอย่างใบเสร็จรับเงิน</span>
          </h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto bg-slate-50 p-4 rounded-2xl border border-slate-200/60 mb-4 justify-center flex">
          <div
            id="printable-receipt"
            className="bg-white p-4 w-[76mm] shadow-sm text-xs font-mono text-black leading-tight border border-slate-200 select-text"
          >
            <div className="text-center space-y-1 mb-3">
              <b className="text-[14px] block font-black">การประปาหมู่บ้านลำมะโกรก</b>
              <p className="text-[11px] font-medium text-slate-700 m-0">ม.6 ต.สระแก้ว อ.เมือง จ.กำแพงเพชร</p>
              <p className="text-[11px] text-slate-400 my-0">-------------------------------------------</p>
              <b className="text-[12px] bg-emerald-50 text-emerald-700 px-4 py-1 rounded-md border border-emerald-200 inline-block font-bold">
                ใบเสร็จรับเงินค่าน้ำประปา
              </b>
            </div>

            <div className="space-y-1.5 text-[11px]">
              <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200 space-y-0.5">
                <p className="truncate text-xs font-bold text-slate-800 m-0">
                  ผู้ใช้น้ำ: <b className="text-slate-900">{customer.fullname}</b>
                </p>
                <p className="m-0 text-[10px] text-slate-600">
                  รหัส: <b>{customer.customer_id}</b> | ที่อยู่: บ้านเลขที่ {customer.house_number || "-"} หมู่ที่ {customer.village_no || "-"}
                </p>
                <p className="m-0 text-[10px] text-slate-500">สายน้ำ: {customer.route_name}</p>
              </div>
              <p className="m-0">
                <b>ประจำเดือน:</b>{" "}
                <span className="font-bold text-emerald-700">{formatThaiMonthYear(recorded.period || config.current_billing)}</span>
              </p>
              <p className="m-0">
                <b>วันที่รับชำระ:</b>{" "}
                <span>{convertToThaiBuddhistYear(recorded.recorded_at || new Date())}</span>
              </p>
              <p className="border-b border-dashed border-slate-300 my-1.5"></p>
              
              <table className="w-full text-[10px] border-collapse mb-1">
                <tbody>
                  <tr className="border-b border-slate-100">
                    <td className="py-0.5 text-slate-600 w-[25%]">เลขครั้งก่อน:</td>
                    <td className="py-0.5 font-bold w-[25%]">{previousReading}</td>
                    <td className="py-0.5 text-slate-600 w-[25%]">เลขครั้งหลัง:</td>
                    <td className="py-0.5 font-bold w-[25%] text-right text-emerald-700">{currentReading}</td>
                  </tr>
                </tbody>
              </table>

              <p className="text-[11px] text-slate-300 my-1 border-b border-dashed border-slate-300"></p>
              
              <div className="space-y-1 text-[11px]">
                <div className="flex justify-between font-bold text-slate-900">
                  <span>จำนวนที่ใช้:</span>
                  <span>
                    <span className="text-[12px] text-emerald-700 font-black">{unitsUsed}</span> หน่วย
                  </span>
                </div>
                <div className="flex justify-between text-slate-700">
                  <span>เป็นเงิน:</span>
                  <span>{waterPrice.toFixed(2)} บ.</span>
                </div>
                <div className="flex justify-between text-slate-700">
                  <span>ค่าบริการรักษามาตรวัด:</span>
                  <span>{serviceFee.toFixed(2)} บ.</span>
                </div>
                {otherFee > 0 && (
                  <div className="flex justify-between text-slate-700">
                    <span>ค่าใช้จ่ายอื่นๆ:</span>
                    <span>{otherFee.toFixed(2)} บ.</span>
                  </div>
                )}
              </div>

              {isPartialPayment && (
                <div className="mt-2 pt-2 border-t border-dashed border-slate-300 space-y-1 text-[10px]">
                  <div className="flex justify-between text-slate-500">
                    <span>ยอดเต็มบิลงวดนี้:</span>
                    <span>{originalBillTotal.toFixed(2)} บ.</span>
                  </div>
                  <div className="flex justify-between font-bold text-purple-700 bg-purple-50 px-1.5 py-0.5 rounded border border-purple-250">
                    <span>💵 ชำระเงินสดรอบนี้ (ผ่อน):</span>
                    <span>-{partialPaidAmount.toFixed(2)} บ.</span>
                  </div>
                  <div className="flex justify-between font-black text-rose-600 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-250">
                    <span>🚨 คงเหลือค้างชำระสุทธิ:</span>
                    <span>{partialRemainingDebt.toFixed(2)} บ.</span>
                  </div>
                </div>
              )}

              <p className="border-b-2 border-double border-slate-400 my-2"></p>
              
              <div className="text-center py-2.5 bg-emerald-50 rounded-xl border border-emerald-200">
                <span className="block text-[10px] text-emerald-600 font-bold uppercase tracking-wider">
                  รับเงินทั้งสิ้นชำระเรียบร้อย
                </span>
                <b className="block text-2xl text-emerald-600 font-mono mt-0.5">
                  {paymentAmount.toFixed(2)} บาท
                </b>
              </div>

              <p className="text-center font-bold text-slate-700 text-[10px] leading-tight bg-emerald-50/50 rounded-lg p-2 m-0 mt-1.5 border border-emerald-100">
                ({ThaiBahtText(paymentAmount)}) {isPartialPayment && " (ผ่อนชำระบางส่วน)"}
              </p>
            </div>

            <div className="text-[10px] text-slate-500 space-y-0.5 pt-2 mt-2 border-t border-dotted border-slate-300">
              <p className="m-0">ผู้รับเงิน: {recorded.recorder_by || currentUser.fullname}</p>
              {printCount > 0 && (
                <p className="m-0 text-slate-400 font-bold mt-1 text-[9px]">
                  ⚠️ ออกบิลแล้ว (พิมพ์ไปแล้ว {printCount} ครั้ง)
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button
            onClick={handlePrint}
            className="py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl font-black text-xs shadow-md shadow-emerald-500/10 flex items-center justify-center gap-1.5 cursor-pointer transition-all active:scale-95"
          >
            <Printer className="w-4 h-4" />
            <span>พิมพ์ใบเสร็จ</span>
          </button>
          <button
            onClick={onClose}
            className="py-3 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl font-bold text-xs transition-all active:scale-95 cursor-pointer"
          >
            ปิดหน้าต่าง
          </button>
        </div>
      </div>
    </div>
  );
}
