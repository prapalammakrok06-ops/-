import React, { useState, useEffect } from "react";
import { Customer } from "../types";
import { callRPC } from "../lib/rpc";
import { Search, MapPin, UserPlus, Edit, HelpCircle, X } from "lucide-react";

interface AdminCustomersProps {
  onRefreshData: () => void;
}

export default function AdminCustomers({ onRefreshData }: AdminCustomersProps) {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [routeFilter, setRouteFilter] = useState("");
  const [loading, setLoading] = useState(false);

  // Modal State
  const [showModal, setShowModal] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [customerId, setCustomerId] = useState("");
  const [fullname, setFullname] = useState("");
  const [houseNumber, setHouseNumber] = useState("");
  const [villageNo, setVillageNo] = useState("");
  const [routeName, setRouteName] = useState("สายตรง");
  const [status, setStatus] = useState<"ใช้น้ำ" | "ไม่ใช้น้ำ" | "งดการใช้น้ำ">("ใช้น้ำ");
  const [customerType, setCustomerType] = useState("ทั่วไป");
  const [maintenanceFee, setMaintenanceFee] = useState(20);
  const [idDuplicate, setIdDuplicate] = useState(false);

  useEffect(() => {
    loadCustomers();
  }, []);

  const loadCustomers = async () => {
    setLoading(true);
    try {
      const res = await callRPC<{ customers: Customer[] }>("adminGetManagementData");
      setCustomers(res.customers || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const generateNextId = async (route: string) => {
    try {
      const nextId = await callRPC<string>("getNextIdForRoute", route);
      setCustomerId(nextId);
      setIdDuplicate(false);
    } catch (err) {
      console.error(err);
    }
  };

  const handleRouteChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
    const route = e.target.value;
    setRouteName(route);
    if (!isEdit) {
      await generateNextId(route);
    }
  };

  const validateCustomerId = (idValue: string) => {
    const trimmed = idValue.trim();
    setCustomerId(trimmed);
    if (isEdit) return;

    const exists = customers.some((c) => c.customer_id === trimmed);
    setIdDuplicate(trimmed !== "" && exists);
  };

  const openAddModal = async () => {
    setIsEdit(false);
    setFullname("");
    setHouseNumber("");
    setVillageNo("6");
    setRouteName("สายตรง");
    setStatus("ใช้น้ำ");
    setCustomerType("ทั่วไป");
    setMaintenanceFee(20);
    setShowModal(true);
    await generateNextId("สายตรง");
  };

  const openEditModal = (c: Customer) => {
    setIsEdit(true);
    setCustomerId(c.customer_id);
    setFullname(c.fullname);
    setHouseNumber(c.house_number);
    setVillageNo(c.village_no);
    setRouteName(c.route_name);
    setStatus(c.status as any);
    setCustomerType(c.customer_type);
    setMaintenanceFee(c.maintenance_fee);
    setIdDuplicate(false);
    setShowModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerId || !fullname) {
      alert("กรุณากรอกรหัสสมาชิกและชื่อจริง");
      return;
    }
    if (idDuplicate && !isEdit) {
      alert("รหัสสมาชิกซ้ำในระบบ กรุณาใช้รหัสอื่น");
      return;
    }

    setLoading(true);
    try {
      const res = await callRPC<{ success: boolean; message?: string }>("adminSaveCustomer", {
        customer_id: customerId,
        fullname,
        house_number: houseNumber,
        village_no: villageNo,
        route_name: routeName,
        status,
        customer_type: customerType,
        maintenance_fee: maintenanceFee,
        isEdit,
      });

      if (res.success) {
        alert("💾 บันทึกข้อมูลสมาชิกสำเร็จ");
        setShowModal(false);
        loadCustomers();
        onRefreshData();
      } else {
        alert("ผิดพลาด: " + res.message);
      }
    } catch (err) {
      alert("ระบบขัดข้องขณะเซฟข้อมูลลูกค้า");
    } finally {
      setLoading(false);
    }
  };

  const filteredCustomers = customers.filter((c) => {
    const matchSearch =
      c.fullname.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.customer_id.toLowerCase().includes(searchQuery.toLowerCase());
    const matchRoute = routeFilter === "" || c.route_name === routeFilter;
    return matchSearch && matchRoute;
  });

  return (
    <div className="space-y-4">
      {/* Search and Route Filters */}
      <div className="grid grid-cols-1 gap-2 bg-white p-3 rounded-2xl border border-slate-200/60 shadow-xs">
        <div className="relative flex items-center">
          <span className="absolute left-3.5 text-slate-400 text-xs">
            <Search className="w-4 h-4" />
          </span>
          <input
            type="text"
            placeholder="ค้นหาชื่อผู้ใช้น้ำ หรือ รหัสสมาชิก..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full border-2 border-slate-200 rounded-xl pl-10 pr-3 py-2.5 text-xs font-bold outline-none focus:border-blue-500 bg-slate-50/50 text-slate-800"
          />
        </div>
        <select
          value={routeFilter}
          onChange={(e) => setRouteFilter(e.target.value)}
          className="w-full border-2 border-slate-200 rounded-xl p-2.5 text-xs font-black bg-white text-slate-700 cursor-pointer"
        >
          <option value="">-- แสดงทุกสายน้ำ --</option>
          <option value="สายตรง">สายตรง</option>
          <option value="สายข้างวัด">สายข้างวัด</option>
          <option value="สายหลังโรงเรียน">สายหลังโรงเรียน</option>
          <option value="สายวังพิกุล">สายวังพิกุล</option>
        </select>
      </div>

      <button
        onClick={openAddModal}
        className="w-full py-4 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs rounded-2xl shadow-md flex items-center justify-center gap-1.5 transition-all active:scale-[0.99] cursor-pointer"
      >
        <UserPlus className="w-4 h-4" />
        <span>เพิ่มสมาชิกผู้ใช้น้ำใหม่</span>
      </button>

      {loading && <div className="text-center py-6 text-slate-400 text-xs">กำลังประมวลผลข้อมูลลูกค้า...</div>}

      <div className="space-y-3">
        {filteredCustomers.map((c) => {
          let statusBadge = "";
          if (c.status === "ใช้น้ำ") {
            statusBadge = "bg-emerald-50 text-emerald-700 border-emerald-200";
          } else if (c.status === "ไม่ใช้น้ำ") {
            statusBadge = "bg-slate-100 text-slate-600 border-slate-200";
          } else {
            statusBadge = "bg-rose-50 text-rose-700 border-rose-200";
          }

          return (
            <div
              key={c.customer_id}
              className="w-full bg-white p-4 rounded-3xl border border-slate-200/70 shadow-xs flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 transition-all hover:border-slate-300"
            >
              <div className="flex-1 space-y-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-black text-base text-slate-800">{c.fullname}</span>
                  <span className={`px-2.5 py-0.5 rounded-lg font-black text-[10px] border ${statusBadge}`}>
                    {c.status || "ใช้น้ำ"}
                  </span>
                </div>

                <div className="text-[11px] text-slate-500 font-bold flex items-center gap-x-4 gap-y-1.5 flex-wrap">
                  <div className="flex items-center gap-1">
                    รหัส: <b className="text-slate-800 font-mono">{c.customer_id}</b>
                  </div>
                  <div>
                    บ้านเลขที่: <b className="text-slate-800">{c.house_number || "-"}</b> ม.{c.village_no || "-"}
                  </div>
                  <div className="flex items-center gap-0.5">
                    <MapPin className="w-3.5 h-3.5 text-blue-500" />
                    สายน้ำ: <b className="text-blue-600">{c.route_name}</b>
                  </div>
                  <div>
                    ประเภท: <b className="text-slate-800">{c.customer_type}</b>
                  </div>
                  <div>
                    ค่าบำรุงมิเตอร์: <b className="text-slate-800 font-mono">{c.maintenance_fee} บ.</b>
                  </div>
                </div>
              </div>

              <div className="flex justify-end items-center no-print">
                <button
                  onClick={() => openEditModal(c)}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-black text-xs rounded-2xl shadow-xs transition-all active:scale-95 cursor-pointer flex items-center gap-1"
                >
                  <Edit className="w-3.5 h-3.5 text-emerald-400" />
                  <span>แก้ไขข้อมูล</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Customer Form Modal Overlay */}
      {showModal && (
        <div className="fixed inset-0 bg-slate-950/70 flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-white p-6 rounded-3xl w-full max-w-sm shadow-2xl border border-slate-200">
            <div className="flex justify-between items-center mb-4 border-b border-slate-100 pb-3">
              <h3 className="font-black text-slate-800 text-sm flex items-center gap-1.5">
                <UserPlus className="w-4 h-4 text-emerald-600" />
                <span>{isEdit ? "แก้ไขข้อมูลผู้ใช้น้ำ" : "เพิ่มสมาชิกผู้ใช้น้ำใหม่"}</span>
              </h3>
              <button onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-[10px] font-black text-slate-400 uppercase mb-1">รหัสผู้ใช้น้ำ (ID)</label>
                <input
                  type="text"
                  value={customerId}
                  onChange={(e) => validateCustomerId(e.target.value)}
                  disabled={isEdit}
                  className="w-full p-3 border-2 border-slate-200 rounded-2xl font-bold text-sm bg-slate-50 disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:border-blue-500 text-slate-800 transition-all font-mono"
                  placeholder="เช่น 01-001"
                />
                {idDuplicate && !isEdit && (
                  <p className="text-xs text-rose-500 font-bold mt-1 animate-pulse font-mono">
                    ⚠️ มีรหัสผู้ใช้น้ำนี้ในระบบแล้ว!
                  </p>
                )}
              </div>

              <div>
                <label className="block text-[10px] font-black text-slate-400 uppercase mb-1">ชื่อจริง - นามสกุล</label>
                <input
                  type="text"
                  value={fullname}
                  onChange={(e) => setFullname(e.target.value)}
                  className="w-full p-3 border-2 border-slate-200 rounded-2xl font-bold text-sm bg-slate-50 focus:outline-none focus:border-blue-500 text-slate-800 transition-all"
                  placeholder="กรอกชื่อและนามสกุล..."
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-black text-slate-400 uppercase mb-1">บ้านเลขที่</label>
                  <input
                    type="text"
                    value={houseNumber}
                    onChange={(e) => setHouseNumber(e.target.value)}
                    className="w-full p-3 border-2 border-slate-200 rounded-2xl font-bold text-sm bg-slate-50 focus:outline-none focus:border-blue-500 text-slate-800 transition-all"
                    placeholder="เช่น 12/4"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black text-slate-400 uppercase mb-1">หมู่ที่</label>
                  <input
                    type="text"
                    value={villageNo}
                    onChange={(e) => setVillageNo(e.target.value)}
                    className="w-full p-3 border-2 border-slate-200 rounded-2xl font-bold text-sm bg-slate-50 focus:outline-none focus:border-blue-500 text-slate-800 transition-all"
                    placeholder="เช่น 6"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-black text-slate-400 uppercase mb-1">สายน้ำ (Route)</label>
                <select
                  value={routeName}
                  onChange={handleRouteChange}
                  disabled={isEdit}
                  className="w-full p-3 border-2 border-slate-200 rounded-2xl font-bold text-sm text-slate-700 bg-white"
                >
                  <option value="สายตรง">สายตรง</option>
                  <option value="สายข้างวัด">สายข้างวัด</option>
                  <option value="สายหลังโรงเรียน">สายหลังโรงเรียน</option>
                  <option value="สายวังพิกุล">สายวังพิกุล</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-black text-slate-400 uppercase mb-1">ประเภท</label>
                  <input
                    type="text"
                    value={customerType}
                    onChange={(e) => setCustomerType(e.target.value)}
                    className="w-full p-3 border-2 border-slate-200 rounded-2xl font-bold text-sm bg-slate-50 focus:outline-none focus:border-blue-500 text-slate-800 transition-all"
                    placeholder="เช่น ทั่วไป"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black text-slate-400 uppercase mb-1">ค่ารักษามาตร</label>
                  <input
                    type="number"
                    value={maintenanceFee}
                    onChange={(e) => setMaintenanceFee(parseInt(e.target.value) || 20)}
                    className="w-full p-3 border-2 border-slate-200 rounded-2xl font-bold text-sm bg-slate-50 focus:outline-none focus:border-blue-500 text-slate-800 transition-all font-mono"
                    placeholder="20"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-black text-slate-400 uppercase mb-1">สถานะสิทธิ์ใช้น้ำ</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as any)}
                  className="w-full p-3 border-2 border-slate-200 rounded-2xl font-bold text-sm bg-white"
                >
                  <option value="ใช้น้ำ">🟢 เปิดใช้น้ำปกติ</option>
                  <option value="ไม่ใช้น้ำ">⚪ ไม่ใช้น้ำ/พักอาศัย</option>
                  <option value="งดการใช้น้ำ">🔴 ระงับการจ่ายน้ำ</option>
                </select>
              </div>

              <div className="flex gap-2.5 pt-3">
                <button
                  type="submit"
                  disabled={loading || (idDuplicate && !isEdit)}
                  className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white py-3.5 rounded-2xl font-black text-xs shadow-lg transition-all cursor-pointer text-center active:scale-95 disabled:opacity-50"
                >
                  บันทึกข้อมูล
                </button>
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-600 py-3.5 rounded-2xl font-bold text-xs transition-all cursor-pointer text-center active:scale-95"
                >
                  ยกเลิก
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
