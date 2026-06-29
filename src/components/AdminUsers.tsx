import React, { useState, useEffect } from "react";
import { User } from "../types";
import { callRPC } from "../lib/rpc";
import { UserPlus, UserCheck, ShieldAlert, Edit, Trash2, X } from "lucide-react";

interface AdminUsersProps {
  onRefreshData: () => void;
}

export default function AdminUsers({ onRefreshData }: AdminUsersProps) {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(false);
  
  // Modal fields
  const [showModal, setShowModal] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [fullname, setFullname] = useState("");
  const [phone, setPhone] = useState("");
  const [assignedRoute, setAssignedRoute] = useState("");
  const [role, setRole] = useState<"Admin" | "Collector">("Collector");
  const [status, setStatus] = useState<"Active" | "Inactive">("Active");

  useEffect(() => {
    loadUsers();
  }, []);

  const loadUsers = async () => {
    setLoading(true);
    try {
      const res = await callRPC<{ users: User[] }>("adminGetManagementData");
      setUsers(res.users || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const openAddModal = () => {
    setIsEdit(false);
    setUsername("");
    setPassword("");
    setFullname("");
    setPhone("");
    setAssignedRoute("สายตรง");
    setRole("Collector");
    setStatus("Active");
    setShowModal(true);
  };

  const openEditModal = (u: User) => {
    setIsEdit(true);
    setUsername(u.username);
    setPassword(""); // Keep blank to not change password
    setFullname(u.fullname);
    setPhone(u.phone || "");
    setAssignedRoute(u.assigned_route || "All");
    setRole(u.role);
    setStatus(u.status);
    setShowModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username || !fullname) {
      alert("กรุณากรอกข้อมูลสำคัญ (ชื่อผู้ใช้, ชื่อจริง) ให้ครบถ้วน");
      return;
    }

    setLoading(true);
    try {
      const res = await callRPC<{ success: boolean; message?: string }>("adminSaveUser", {
        username,
        password: password || undefined, // Send if entered
        fullname,
        role,
        assigned_route: assignedRoute,
        status,
        phone,
      });

      if (res.success) {
        alert("💾 บันทึกข้อมูลพนักงานเรียบร้อยแล้ว");
        setShowModal(false);
        loadUsers();
        onRefreshData();
      } else {
        alert("ข้อผิดพลาด: " + res.message);
      }
    } catch (err) {
      alert("ไม่สามารถบันทึกข้อมูลได้");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <button
        onClick={openAddModal}
        className="w-full py-4 bg-blue-600 hover:bg-blue-700 text-white font-black text-xs rounded-2xl shadow-md flex items-center justify-center gap-1.5 transition-all active:scale-[0.99] cursor-pointer"
      >
        <UserPlus className="w-4 h-4" />
        <span>เพิ่มพนักงานคนเก็บเงินใหม่</span>
      </button>

      {loading && <div className="text-center py-6 text-slate-400 text-xs">กำลังโหลดข้อมูลพนักงาน...</div>}

      <div className="space-y-3">
        {users.map((u) => {
          const isAdmin = u.role === "Admin";
          const isActive = u.status === "Active";

          return (
            <div
              key={u.username}
              className="w-full bg-white p-4 rounded-3xl border border-slate-200/70 shadow-xs flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 transition-all hover:border-slate-300"
            >
              <div className="flex-1 space-y-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-black text-base text-slate-800">👤 {u.fullname}</span>
                  {isAdmin ? (
                    <span className="bg-rose-50 text-rose-700 px-2.5 py-0.5 rounded-lg text-[10px] font-black border border-rose-200 uppercase">
                      แอดมินระบบ
                    </span>
                  ) : (
                    <span className="bg-indigo-50 text-indigo-700 px-2.5 py-0.5 rounded-lg text-[10px] font-black border border-indigo-200 uppercase">
                      คนเก็บเงิน
                    </span>
                  )}

                  {isActive ? (
                    <span className="bg-emerald-50 text-emerald-700 px-2.5 py-0.5 rounded-lg font-black text-[10px] border border-emerald-200 flex items-center gap-1">
                      <UserCheck className="w-3.5 h-3.5" /> ใช้งาน
                    </span>
                  ) : (
                    <span className="bg-rose-50 text-rose-700 px-2.5 py-0.5 rounded-lg font-black text-[10px] border border-rose-200 flex items-center gap-1">
                      <ShieldAlert className="w-3.5 h-3.5 animate-pulse" /> ระงับ
                    </span>
                  )}
                </div>

                <div className="text-[11px] text-slate-500 font-bold flex items-center gap-x-4 gap-y-1.5 flex-wrap">
                  <div>
                    ชื่อผู้ใช้: <b className="text-slate-800 font-mono font-bold">{u.username}</b>
                  </div>
                  <div>
                    สายที่ดูแล: <b className="text-slate-800">{u.assigned_route || "ทั่วไป"}</b>
                  </div>
                  {u.phone && (
                    <div>
                      เบอร์โทร: <b className="text-slate-800 font-mono font-bold">{u.phone}</b>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex justify-end items-center no-print">
                <button
                  onClick={() => openEditModal(u)}
                  className="px-4 py-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-2xl font-black text-slate-700 text-xs transition-all active:scale-95 cursor-pointer flex items-center gap-1"
                >
                  <Edit className="w-3.5 h-3.5" />
                  <span>จัดการข้อมูล</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* User Form Modal Overlay */}
      {showModal && (
        <div className="fixed inset-0 bg-slate-950/70 flex items-center justify-center p-4 z-50">
          <div className="bg-white p-6 rounded-3xl w-full max-w-sm shadow-2xl border border-slate-200">
            <div className="flex justify-between items-center mb-4 border-b border-slate-100 pb-3">
              <h3 className="font-black text-slate-800 text-sm flex items-center gap-1.5">
                <UserPlus className="w-4 h-4 text-blue-600" />
                <span>{isEdit ? "แก้ไขข้อมูลพนักงาน" : "เพิ่มพนักงานคนเก็บเงินใหม่"}</span>
              </h3>
              <button onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-[10px] font-black text-slate-400 uppercase mb-1">ชื่อผู้ใช้งาน (Username)</label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  disabled={isEdit}
                  className="w-full p-3 border-2 border-slate-200 rounded-2xl font-bold text-sm bg-slate-50 disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:border-blue-500 text-slate-800 transition-all"
                  placeholder="เช่น collector9"
                />
              </div>

              <div>
                <label className="block text-[10px] font-black text-slate-400 uppercase mb-1">
                  {isEdit ? "รหัสผ่านใหม่ (ปล่อยว่างเพื่อคงเดิม)" : "รหัสผ่าน (Password)"}
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full p-3 border-2 border-slate-200 rounded-2xl font-bold text-sm bg-slate-50 focus:outline-none focus:border-blue-500 text-slate-800 transition-all"
                  placeholder={isEdit ? "••••••••" : "กรอกรหัสผ่าน..."}
                />
              </div>

              <div>
                <label className="block text-[10px] font-black text-slate-400 uppercase mb-1">ชื่อจริง - นามสกุล</label>
                <input
                  type="text"
                  value={fullname}
                  onChange={(e) => setFullname(e.target.value)}
                  className="w-full p-3 border-2 border-slate-200 rounded-2xl font-bold text-sm bg-slate-50 focus:outline-none focus:border-blue-500 text-slate-800 transition-all"
                  placeholder="เช่น นายมานะ ตั้งใจเก็บ"
                />
              </div>

              <div>
                <label className="block text-[10px] font-black text-slate-400 uppercase mb-1">เบอร์โทรศัพท์ติดต่อ</label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full p-3 border-2 border-slate-200 rounded-2xl font-bold text-sm bg-slate-50 focus:outline-none focus:border-blue-500 text-slate-800 transition-all"
                  placeholder="เช่น 089-XXXXXXX"
                />
              </div>

              <div>
                <label className="block text-[10px] font-black text-slate-400 uppercase mb-1">สายน้ำที่ดูแลรับผิดชอบ</label>
                <select
                  value={assignedRoute}
                  onChange={(e) => setAssignedRoute(e.target.value)}
                  className="w-full p-3 border-2 border-slate-200 rounded-2xl font-bold text-sm text-slate-700 bg-white"
                >
                  <option value="All">ทุกสายน้ำ (All)</option>
                  <option value="สายตรง">สายตรง</option>
                  <option value="สายข้างวัด">สายข้างวัด</option>
                  <option value="สายหลังโรงเรียน">สายหลังโรงเรียน</option>
                  <option value="สายวังพิกุล">สายวังพิกุล</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-black text-slate-400 uppercase mb-1">บทบาท (Role)</label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as any)}
                    className="w-full p-3 border-2 border-slate-200 rounded-2xl font-bold text-sm bg-white"
                  >
                    <option value="Collector">คนเก็บเงิน</option>
                    <option value="Admin">แอดมิน</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-black text-slate-400 uppercase mb-1">สถานะสิทธิ์</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as any)}
                    className="w-full p-3 border-2 border-slate-200 rounded-2xl font-bold text-sm bg-white"
                  >
                    <option value="Active">เปิดสิทธิ์ใช้งาน</option>
                    <option value="Inactive">ระงับระชั่วคราว</option>
                  </select>
                </div>
              </div>

              <div className="flex gap-2.5 pt-3">
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 bg-blue-600 hover:bg-blue-700 text-white py-3.5 rounded-2xl font-black text-xs shadow-lg transition-all cursor-pointer text-center active:scale-95"
                >
                  บันทึกพนักงาน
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
