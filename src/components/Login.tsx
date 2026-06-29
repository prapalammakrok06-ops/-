import React, { useState } from "react";
import { callRPC } from "../lib/rpc";
import { User } from "../types";
import { Droplet } from "lucide-react";

interface LoginProps {
  onLoginSuccess: (user: User) => void;
}

export default function Login({ onLoginSuccess }: LoginProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username || !password) {
      setError("กรุณากรอกชื่อผู้ใช้และรหัสผ่าน");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const res = await callRPC<{ success: boolean; fullname?: string; role?: "Admin" | "Collector"; assigned_route?: string; phone?: string; message?: string }>(
        "checkLogin",
        username,
        password
      );

      if (res.success) {
        onLoginSuccess({
          username,
          fullname: res.fullname!,
          role: res.role!,
          assigned_route: res.assigned_route!,
          status: "Active",
          phone: res.phone || "",
        });
      } else {
        setError(res.message || "การเข้าสู่ระบบล้มเหลว");
      }
    } catch (err: any) {
      setError("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center p-4 bg-slate-50">
      <div className="w-full max-w-md rounded-3xl bg-white p-8 shadow-xl border border-slate-100">
        <div className="text-center mb-8">
          <div className="mx-auto mb-4 flex h-16 w-14 items-center justify-center rounded-2xl bg-blue-600 text-white text-3xl shadow-md">
            <Droplet className="w-8 h-8 animate-bounce fill-blue-100" />
          </div>
          <h1 className="text-2xl font-black text-slate-900">ประปาหมู่บ้านลำมะโกรก</h1>
          <p className="text-xs text-slate-400 font-mono mt-1 uppercase tracking-wider">By นุ • Waterworks System</p>
        </div>

        <form onSubmit={handleLogin} className="space-y-5">
          <div>
            <label className="block text-xs font-black text-slate-500 mb-1.5 uppercase tracking-wider">ชื่อผู้ใช้งาน (Username)</label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full rounded-2xl border-2 border-slate-200 bg-slate-50 px-4 py-3 text-sm font-bold focus:outline-none focus:border-blue-500 focus:bg-white transition-all text-slate-800"
              placeholder="กรอกชื่อผู้ใช้งาน..."
            />
          </div>

          <div>
            <label className="block text-xs font-black text-slate-500 mb-1.5 uppercase tracking-wider">รหัสผ่าน (Password)</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-2xl border-2 border-slate-200 bg-slate-50 px-4 py-3 text-sm font-bold focus:outline-none focus:border-blue-500 focus:bg-white transition-all text-slate-800"
              placeholder="กรอกรหัสผ่าน..."
            />
          </div>

          {error && (
            <div className="text-xs text-rose-500 font-black text-center bg-rose-50 p-3 rounded-xl border border-rose-100">
              ⚠️ {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-2xl bg-blue-600 hover:bg-blue-700 active:scale-95 disabled:opacity-50 py-4 font-black text-white shadow-lg shadow-blue-500/20 text-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            {loading ? (
              <>
                <svg className="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                <span>กำลังตรวจสอบ...</span>
              </>
            ) : (
              <span>🔓 เข้าสู่ระบบ</span>
            )}
          </button>
        </form>

        <div className="mt-8 text-center text-[10px] text-slate-400 font-bold border-t border-slate-100 pt-4">
          © 2026 ระบบประปาหมู่บ้าน BY NU. สงวนลิขสิทธิ์.
        </div>
      </div>
    </div>
  );
}
