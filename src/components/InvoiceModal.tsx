import React, { useEffect } from "react";
import { Customer, SystemConfig, User } from "../types";
import { formatThaiMonthYear, convertToThaiBuddhistYear, ThaiBahtText } from "../lib/utils";
import { X, Printer } from "lucide-react";

interface InvoiceModalProps {
  customer: Customer;
  config: SystemConfig;
  currentUser: User;
  onClose: () => void;
}

export default function InvoiceModal({ customer, config, currentUser, onClose }: InvoiceModalProps) {
  useEffect(() => {
    // Add print styles to head when modal opens
    const style = document.createElement("style");
    style.id = "invoice-print-styles";
    style.innerHTML = `
      @media print {
        body * {
          visibility: hidden;
        }
        #printable-invoice, #printable-invoice * {
          visibility: visible;
        }
        #printable-invoice {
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
      const el = document.getElementById("invoice-print-styles");
      if (el) el.remove();
    };
  }, []);

  const handlePrint = () => {
    window.print();
  };

  const recorded = customer.recorded_data;
  if (!recorded) return null;

  const previousReading = recorded.previous_reading || 0;
  const currentReading = recorded.current_reading || 0;
  const unitsUsed = recorded.units_used || 0;
  const waterPrice = recorded.water_amount || 0;
  const serviceFee = recorded.service_fee || 20;
  const otherFee = recorded.other_fee || 0;
  const arrearsAmount = customer.arrears_amount || 0;
  
  // Calculate total
  const currentTotal = waterPrice + serviceFee + otherFee;
  const finalTotalToPay = currentTotal + arrearsAmount;

  return (
    <div className="fixed inset-0 bg-slate-950/70 flex items-center justify-center p-4 z-50 overflow-y-auto no-print">
      <div className="bg-white rounded-3xl p-6 w-full max-w-sm shadow-2xl border border-slate-100 flex flex-col max-h-[90vh]">
        <div className="flex justify-between items-center mb-4 border-b border-slate-100 pb-3">
          <h3 className="font-black text-slate-800 text-sm flex items-center gap-1.5">
            <span>📋 ตัวอย่างใบแจ้งหนี้</span>
          </h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Outer frame matching 80mm thermal slip style in modal view */}
        <div className="flex-1 overflow-y-auto bg-slate-50 p-4 rounded-2xl border border-slate-200/60 mb-4 justify-center flex">
          <div
            id="printable-invoice"
            className="bg-white p-4 w-[76mm] shadow-sm text-xs font-mono text-black leading-tight border border-slate-200 select-text"
          >
            <div className="text-center space-y-1 mb-3">
              <b className="text-[14px] block font-black">การประปาหมู่บ้านลำมะโกรก</b>
              <p className="text-[11px] font-medium text-slate-700 m-0">ม.6 ต.สระแก้ว อ.เมือง จ.กำแพงเพชร</p>
              <p className="text-[11px] text-slate-400 my-0">-------------------------------------------</p>
              <b className="text-[12px] bg-slate-100 px-4 py-1 rounded-md border border-slate-300 inline-block font-bold">
                ใบแจ้งหนี้ค่าน้ำประปา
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
                <span className="font-bold text-blue-700">{formatThaiMonthYear(config.current_billing)}</span>
              </p>
              <p className="m-0">
                <b>วันที่แจ้งหนี้:</b>{" "}
                <span>{convertToThaiBuddhistYear(recorded.recorded_at || new Date())}</span>
              </p>
              <p className="border-b border-dashed border-slate-300 my-1.5"></p>
              
              <table className="w-full text-[10px] border-collapse mb-1">
                <tbody>
                  <tr className="border-b border-slate-100">
                    <td className="py-0.5 text-slate-600 w-[25%]">เลขครั้งก่อน:</td>
                    <td className="py-0.5 font-bold w-[25%]">{previousReading}</td>
                    <td className="py-0.5 text-slate-600 w-[25%]">เลขครั้งหลัง:</td>
                    <td className="py-0.5 font-bold w-[25%] text-right text-blue-700">{currentReading}</td>
                  </tr>
                </tbody>
              </table>

              <p className="text-[11px] text-slate-300 my-1 border-b border-dashed border-slate-300"></p>
              
              <div className="space-y-1 text-[11px]">
                <div className="flex justify-between font-bold text-slate-900">
                  <span>จำนวนที่ใช้:</span>
                  <span>
                    <span className="text-[12px] text-blue-700 font-black">{unitsUsed}</span> หน่วย
                  </span>
                </div>
                <div className="flex justify-between text-slate-700">
                  <span>คิดเป็นเงินค่าน้ำ:</span>
                  <span>
                    <span className="text-slate-900 font-bold">{waterPrice.toFixed(2)}</span> บ.
                  </span>
                </div>
                <div className="flex justify-between text-slate-700">
                  <span>ค่าบริการรักษามาตร:</span>
                  <span>{serviceFee.toFixed(2)} บ.</span>
                </div>
                {otherFee > 0 && (
                  <div className="flex justify-between text-slate-700">
                    <span>ค่าใช้จ่ายอื่นๆ:</span>
                    <span>{otherFee.toFixed(2)} บ.</span>
                  </div>
                )}
                
                {arrearsAmount > 0 && (
                  <div className="flex flex-col border-t border-dashed border-slate-200 pt-1.5 mt-1.5">
                    <div className="flex justify-between font-bold text-rose-600">
                      <span>ยอดค้างชำระเดิม:</span>
                      <span>{arrearsAmount.toFixed(2)} บ.</span>
                    </div>
                    {customer.arrears_details && customer.arrears_details.map((detail, idx) => (
                      <div key={idx} className="flex justify-between text-[10px] text-slate-500 font-normal pl-2.5">
                        <span>• รอบ {formatThaiMonthYear(detail.period)}:</span>
                        <span>{detail.amount.toFixed(2)} บ.</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <p className="border-b-2 border-double border-slate-400 my-2"></p>
              
              <div className="text-center py-2.5 bg-slate-100 rounded-xl border border-slate-200">
                <span className="block text-[10px] text-slate-500 font-bold uppercase tracking-wider">
                  จำนวนเงินที่ต้องชำระทั้งสิ้น
                </span>
                <b className="block text-xl text-emerald-600 font-mono mt-0.5">
                  {finalTotalToPay.toFixed(2)} บาท
                </b>
              </div>

              <p className="text-center font-bold text-slate-700 text-[10px] leading-tight bg-amber-50 rounded-lg p-2 m-0 mt-1 border border-amber-100">
                ({ThaiBahtText(finalTotalToPay)})
              </p>
            </div>

            <div className="text-[10px] text-slate-500 space-y-0.5 pt-2 mt-2 border-t border-dotted border-slate-300">
              <p className="m-0">ผู้แจ้งหนี้: {recorded.recorder_by || currentUser.fullname}</p>
              <p className="m-0">เบอร์โทรศัพท์: {currentUser.phone || "081-234-5678"}</p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button
            onClick={handlePrint}
            className="py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl font-black text-xs shadow-md shadow-blue-500/10 flex items-center justify-center gap-1.5 cursor-pointer transition-all active:scale-95"
          >
            <Printer className="w-4 h-4" />
            <span>พิมพ์แจ้งหนี้</span>
          </button>
          <button
            onClick={() => document.getElementById("invoice-modal")?.classList.add("hidden")}
            class="py-3 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl font-bold text-xs transition-all active:scale-95 cursor-pointer"
          >
            ปิดหน้าต่าง
          </button>
        </div>
      </div>
    </div>
  );
}
