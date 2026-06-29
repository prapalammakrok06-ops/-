import express from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";

const app = express();
const PORT = 3000;

app.use(express.json());

const DB_FILE = path.join(process.cwd(), "db.json");

// Helper to read database
function readDB() {
  try {
    if (!fs.existsSync(DB_FILE)) {
      return {
        System_Config: { org_name: "การประปาหมู่บ้านลำมะโกรก", current_billing: "2569-06", current_deposit_date: "30/06/2569" },
        Users: [],
        Customers: [],
        Meter_Readings: [],
        Finances: [],
        Logs: [],
        Archive: {},
        Payments: []
      };
    }
    const data = fs.readFileSync(DB_FILE, "utf-8");
    return JSON.parse(data);
  } catch (err) {
    console.error("Error reading database", err);
    return {};
  }
}

// Helper to write database
function writeDB(data: any) {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), "utf-8");
  } catch (err) {
    console.error("Error writing database", err);
  }
}

// Log actions
function logSystemAction(actionType: string, user: string, details: string, moreInfo: string = "") {
  const db = readDB();
  if (!db.Logs) db.Logs = [];
  db.Logs.push({
    timestamp: new Date().toISOString(),
    actionType,
    user,
    details,
    moreInfo
  });
  writeDB(db);
}

// Implementation of GAS functions in server RPC handlers
const rpcHandlers: Record<string, (...args: any[]) => any> = {
  checkLogin(username, password) {
    const db = readDB();
    const users = db.Users || [];
    const matched = users.find(
      (u: any) =>
        u.username.toString().trim() === username.trim() &&
        u.password.toString().trim() === password.trim()
    );
    if (matched) {
      if (matched.status === "Active") {
        return {
          success: true,
          fullname: matched.fullname,
          role: matched.role,
          assigned_route: matched.assigned_route,
          phone: matched.phone || ""
        };
      } else {
        return { success: false, message: "บัญชีนี้ถูกระงับการใช้งาน" };
      }
    }
    return { success: false, message: "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง" };
  },

  getCustomerList(assignedRoute) {
    const db = readDB();
    const config = db.System_Config || {};
    const currentBilling = (config.current_billing || "").toString().trim();
    
    const customers = db.Customers || [];
    const readings = db.Meter_Readings || [];
    
    const historyMap: Record<string, any> = {};
    const checkedBills: Record<string, any> = {};
    
    for (let j = 0; j < readings.length; j++) {
      const r = readings[j];
      const rId = r.customer_id ? r.customer_id.toString().trim() : "";
      const rBilling = r.billing_period ? r.billing_period.toString().trim() : "";
      if (!rId) continue;

      if (!historyMap[rId]) {
        historyMap[rId] = { latest_reading: 0, arrears_amount: 0, arrears_details: [], full_history: [] };
      }

      if (rBilling === currentBilling) {
        checkedBills[rId] = {
          bill_id: r.bill_id.toString(),
          previous_reading: r.previous_reading,
          current_reading: r.current_reading,
          units_used: Number(r.units_used) || 0,
          water_amount: Number(r.water_amount) || 0,
          service_fee: Number(r.service_fee) || 0,
          other_fee: Number(r.other_fee) || 0,
          vat_amount: Number(r.vat_amount) || 0,
          total_amount: Number(r.total_amount) || 0,
          payment_status: r.payment_status ? r.payment_status.toString().trim() : "ค้างชำระ",
          reading_remark: r.reading_remark ? r.reading_remark.toString() : "",
          print_count: Number(r.print_count) || 0,
          period: rBilling
        };
      } else {
        const amt = Number(r.total_amount) || 0;
        const statusPayment = r.payment_status ? r.payment_status.toString().trim() : "ค้างชำระ";
        
        if (statusPayment === "ค้างชำระ" && amt > 0) {
          historyMap[rId].arrears_amount += amt;
          historyMap[rId].arrears_details.push({
            period: rBilling,
            amount: amt,
            previous_reading: r.previous_reading || 0,
            current_reading: r.current_reading || 0,
            units_used: r.units_used || 0,
            water_amount: Number(r.water_amount) || 0,
            service_fee: Number(r.service_fee) || 0,
            other_fee: Number(r.other_fee) || 0,
            recorded_by: r.recorder_by ? r.recorder_by.toString() : "เจ้าหน้าที่"
          });
        }
        
        historyMap[rId].full_history.push({
          bill_id: r.bill_id ? r.bill_id.toString() : "",
          period: rBilling,
          amount: amt,
          total_amount: amt,
          previous_reading: r.previous_reading || 0,
          current_reading: r.current_reading || 0,
          units_used: r.units_used || 0,
          water_amount: Number(r.water_amount) || 0,
          service_fee: Number(r.service_fee) || 0,
          other_fee: Number(r.other_fee) || 0,
          payment_status: statusPayment,
          reading_remark: r.reading_remark ? r.reading_remark.toString() : "",
          recorded_by: r.recorder_by ? r.recorder_by.toString() : "เจ้าหน้าที่"
        });
      }
      historyMap[rId].latest_reading = Math.max(historyMap[rId].latest_reading, Number(r.current_reading) || 0);
    }
    
    const result = customers.map((c: any) => {
      const cId = c.customer_id ? c.customer_id.toString().trim() : "";
      const route = c.route_name ? c.route_name.toString().trim() : "";
      const status = c.status ? c.status.toString().trim() : "ใช้น้ำ";

      if (!cId || (assignedRoute !== "All" && route !== assignedRoute) || status !== "ใช้น้ำ") return null;

      const hData = historyMap[cId] || { latest_reading: 0, arrears_amount: 0, arrears_details: [], full_history: [] };
      const billData = checkedBills[cId] || null;
      const pCount = (billData && billData.print_count) ? billData.print_count : 0;

      return {
        customer_id: cId,
        fullname: c.fullname,
        house_number: c.house_number,
        village_no: c.village_no,
        route_name: route,
        status: status,
        customer_type: c.customer_type,
        maintenance_fee: Number(c.maintenance_fee) || 0,
        is_recorded: !!billData,
        recorded_data: billData,
        previous_reading: hData.latest_reading,
        arrears_amount: hData.arrears_amount,
        arrears_details: hData.arrears_details,
        full_history: hData.full_history.sort((a: any, b: any) => b.period.localeCompare(a.period)),
        print_count: pCount
      };
    }).filter(Boolean);
    
    return { current_billing: currentBilling, customers: result };
  },

  getDashboardStatsByRoute(targetPeriod) {
    const db = readDB();
    const config = db.System_Config || {};
    const currentBilling = targetPeriod ? targetPeriod.trim() : (config.current_billing || "").toString().trim();
    
    const readings = db.Meter_Readings || [];
    
    const routes = ["สายตรง", "สายข้างวัด", "สายหลังโรงเรียน", "สายวังพิกุล"];
    const stats: Record<string, any> = {};
    routes.forEach(r => {
      stats[r] = { units: 0, total: 0, collected_current: 0, collected_arrears: 0, total_cash: 0, pendingAmt: 0, paidCount: 0, pendingCount: 0 };
    });

    readings.forEach((row: any) => {
      const rName = row.route_name ? row.route_name.toString().trim() : "";
      const rowBilling = row.billing_period ? row.billing_period.toString().trim() : "";
      const status = row.payment_status ? row.payment_status.toString().trim() : "";
      const amount = Number(row.total_amount) || 0;
      const units = Number(row.units_used) || 0;
      const remark = row.reading_remark ? row.reading_remark.toString().trim() : "";

      if (rowBilling === currentBilling && stats.hasOwnProperty(rName)) {
        stats[rName].units += units;
        stats[rName].total += amount;
        if (status === 'ชำระแล้ว') {
          stats[rName].paidCount += 1;
        } else {
          stats[rName].pendingAmt += amount;
          stats[rName].pendingCount += 1;
        }
      }

      if (status === 'ชำระแล้ว' && stats.hasOwnProperty(rName)) {
        if (remark.startsWith("{")) {
          try {
            const json = JSON.parse(remark);
            if (rowBilling === currentBilling || json.paid_in_period === currentBilling) {
              let cashCurrentAmt = 0;
              let cashArrearsAmt = 0;
              let cashTotalAmt = 0;

              if (json.cash_details) {
                cashCurrentAmt = Number(json.cash_details.current_month_paid) || 0;
                cashArrearsAmt = Number(json.cash_details.arrears_collected_paid) || 0;
                cashTotalAmt = Number(json.cash_details.grand_total_cash) || 0;
              } else {
                cashCurrentAmt = amount;
                cashTotalAmt = amount;
              }

              if (rowBilling === currentBilling) {
                stats[rName].collected_current += cashCurrentAmt;
                stats[rName].collected_arrears += cashArrearsAmt;
              } else {
                stats[rName].collected_arrears += cashTotalAmt;
              }
              stats[rName].total_cash += cashTotalAmt;
            }
          } catch(e) {}
        } else if (rowBilling === currentBilling) {
          stats[rName].collected_current += amount;
          stats[rName].total_cash += amount;
        }
      }
    });
    return stats;
  },

  revertPayment(billId) {
    const db = readDB();
    const readings = db.Meter_Readings || [];
    const billIdTarget = billId ? billId.trim() : "";
    
    const billsToRevert = [billIdTarget];
    
    // Find matching remark snapshot bills
    const targetReading = readings.find((r: any) => r.bill_id === billIdTarget);
    if (targetReading) {
      const snapshotStr = targetReading.reading_remark ? targetReading.reading_remark.trim() : "";
      if (snapshotStr.startsWith("{")) {
        try {
          const snapshotData = JSON.parse(snapshotStr);
          let targetList = [];
          if (snapshotData.snapshot && Array.isArray(snapshotData.snapshot)) {
            targetList = snapshotData.snapshot;
          } else if (snapshotData.cash_details && snapshotData.snapshot) {
            targetList = snapshotData.snapshot;
          }
          if (targetList && targetList.length > 0) {
            targetList.forEach((item: any) => {
              if (item.bill_id) {
                billsToRevert.push(item.bill_id.toString().trim());
              }
            });
          }
        } catch (jsonErr) {}
      }
    }

    readings.forEach((r: any) => {
      const currentBillId = r.bill_id ? r.bill_id.toString().trim() : "";
      if (billsToRevert.indexOf(currentBillId) !== -1) {
        r.payment_status = "ค้างชำระ";
        
        const waterAmt = Number(r.water_amount) || 0;
        const serviceFee = Number(r.service_fee) || 0;
        const otherFee = Number(r.other_fee) || 0;
        r.total_amount = waterAmt + serviceFee + otherFee;
        
        if (currentBillId === billIdTarget) {
          r.reading_remark = "";
        }
      }
    });

    writeDB(db);
    logSystemAction("Revert_Payment", "Admin", `ยกเลิกบิลคืนหนี้: ${billIdTarget}`);
    return { success: true };
  },

  processPayment(payData) {
    const db = readDB();
    const config = db.System_Config || {};
    const currentBilling = (config.current_billing || "").toString().trim();
    const readings = db.Meter_Readings || [];
    
    const billIdTarget = payData.bill_id ? payData.bill_id.trim() : "";
    const customerIdTarget = payData.customer_id ? payData.customer_id.toString().trim() : "";
    const isSinglePeriod = payData.is_single_period;
    const isPartialPayment = payData.is_partial_payment || false;
    let partialAmountLeft = parseFloat(payData.partial_amount) || 0;
    
    let actualArrearsCollectedPaid = 0;
    let targetBillRow: any = null;
    let originalTargetAmount = 0;
    let finalRemainingTargetAmount = 0;

    // Traverse and process
    for (let i = readings.length - 1; i >= 0; i--) {
      const r = readings[i];
      const currentBillId = r.bill_id ? r.bill_id.toString().trim() : "";
      const currentCustomerId = r.customer_id ? r.customer_id.toString().trim() : "";
      const currentStatus = r.payment_status ? r.payment_status.toString().trim() : "";

      if (currentBillId === billIdTarget) {
        targetBillRow = r;
        originalTargetAmount = Number(r.total_amount) || 0;
        
        if (isPartialPayment && partialAmountLeft > 0) {
          const newRemainingAmount = originalTargetAmount - partialAmountLeft;
          finalRemainingTargetAmount = newRemainingAmount < 0 ? 0 : newRemainingAmount;
          r.total_amount = finalRemainingTargetAmount;
          
          if (finalRemainingTargetAmount <= 0) {
            r.payment_status = "ชำระแล้ว";
            r.reading_remark = JSON.stringify({
              isLocked: true,
              note: "ปิดจบยอดสมบูรณ์จากการผ่อนงวดสุดท้ายจำนวน " + partialAmountLeft + " บ."
            });
          } else {
            r.payment_status = "ค้างชำระ";
          }
          actualArrearsCollectedPaid = partialAmountLeft;
          partialAmountLeft = 0;
          break;
        } else {
          r.total_amount = 0;
          r.payment_status = "ชำระแล้ว";
          finalRemainingTargetAmount = 0;
          actualArrearsCollectedPaid = 0;
          break;
        }
      }

      if (!isSinglePeriod && currentCustomerId === customerIdTarget && currentStatus === "ค้างชำระ" && currentBillId !== billIdTarget) {
        const oldBillAmount = Number(r.total_amount) || 0;
        r.total_amount = 0;
        r.payment_status = "ชำระแล้ว";
        actualArrearsCollectedPaid += oldBillAmount;
      }
    }

    let grandTotalCashReceived = 0;
    let currentMonthPaidCalculated = 0;
    let arrearsPaidCalculated = 0;

    if (targetBillRow) {
      const existingRemarkStr = targetBillRow.reading_remark ? targetBillRow.reading_remark.toString().trim() : "";
      let prevCurrentMonthPaid = 0;
      let prevArrearsCollectedPaid = 0;
      
      if (existingRemarkStr.startsWith("{")) {
        try {
          const oldLog = JSON.parse(existingRemarkStr);
          if (oldLog.paid_in_period === currentBilling && oldLog.cash_details) {
            prevCurrentMonthPaid = Number(oldLog.cash_details.current_month_paid) || 0;
            prevArrearsCollectedPaid = Number(oldLog.cash_details.arrears_collected_paid) || 0;
          }
        } catch(e) {}
      }

      const targetRowPeriod = targetBillRow.billing_period ? targetBillRow.billing_period.toString().trim() : "";
      const isTargetCurrentMonth = (targetRowPeriod === currentBilling);
      let thisCurrentMonthPaid = 0;
      let thisArrearsCollectedPaid = 0;
      
      if (isPartialPayment && isSinglePeriod) {
        if (isTargetCurrentMonth) {
          thisCurrentMonthPaid = actualArrearsCollectedPaid;
          thisArrearsCollectedPaid = 0;
        } else {
          thisCurrentMonthPaid = 0;
          thisArrearsCollectedPaid = actualArrearsCollectedPaid;
        }
      } else {
        const arrearsFromOtherBills = isSinglePeriod ? 0 : actualArrearsCollectedPaid;
        if (isTargetCurrentMonth) {
          thisCurrentMonthPaid = originalTargetAmount;
          thisArrearsCollectedPaid = arrearsFromOtherBills;
        } else {
          thisCurrentMonthPaid = 0;
          thisArrearsCollectedPaid = originalTargetAmount + arrearsFromOtherBills;
        }
      }

      currentMonthPaidCalculated = prevCurrentMonthPaid + thisCurrentMonthPaid;
      arrearsPaidCalculated = prevArrearsCollectedPaid + thisArrearsCollectedPaid;
      grandTotalCashReceived = currentMonthPaidCalculated + arrearsPaidCalculated;
      
      let mainBillNote = "";
      if (isPartialPayment && isSinglePeriod && finalRemainingTargetAmount > 0) {
        const cashNoteDisplay = isTargetCurrentMonth ? currentMonthPaidCalculated : arrearsPaidCalculated;
        mainBillNote = "ผ่อนสะสมรอบนี้ " + cashNoteDisplay + " บ. คงเหลือค้างต่อ " + finalRemainingTargetAmount + " บ.";
      }
      
      const paymentLog = {
        is_receipt_locked: true,
        paid_in_period: currentBilling,
        note: mainBillNote,
        cash_details: {
          current_month_paid: currentMonthMonthPaidCalculated(currentMonthPaidCalculated),
          arrears_collected_paid: arrearsPaidCalculated,
          grand_total_cash: grandTotalCashReceived,
          remaining_balance: (isPartialPayment && isSinglePeriod) ? finalRemainingTargetAmount : 0
        }
      };

      function currentMonthMonthPaidCalculated(val: number) {
        return val;
      }

      targetBillRow.reading_remark = JSON.stringify(paymentLog);
    }

    // Add record to Payments for P32
    if (!db.Payments) db.Payments = [];
    const receiptNo = "REC-" + Date.now().toString().slice(-6);
    db.Payments.push([
      receiptNo,
      "",
      customerIdTarget,
      grandTotalCashReceived || originalTargetAmount,
      "",
      new Date().toLocaleString("th-TH"),
      "",
      "พนักงาน",
      config.current_deposit_date || "30/06/2569"
    ]);

    writeDB(db);
    logSystemAction("Payment_Received", customerIdTarget, `รับชำระยอดเงินรวม: ${grandTotalCashReceived} บ.`);

    return {
      success: true,
      isSinglePeriod: isSinglePeriod,
      paidAmount: currentMonthPaidCalculated,
      arrearsPaid: arrearsPaidCalculated,
      grandTotal: grandTotalCashReceived
    };
  },

  getDistinctPeriods() {
    const db = readDB();
    const readings = db.Meter_Readings || [];
    const periods: string[] = [];
    
    readings.forEach((r: any) => {
      const p = r.billing_period ? r.billing_period.toString().trim() : "";
      if (p && periods.indexOf(p) === -1) {
        periods.push(p);
      }
    });
    
    periods.sort((a, b) => b.localeCompare(a));
    return periods.slice(0, 6);
  },

  getPreviousReading(customerId, currentPeriod) {
    const db = readDB();
    const readings = db.Meter_Readings || [];
    
    let lastReading = 0;
    let arrearsAmount = 0;
    const arrearsDetails: any[] = [];
    let foundLastReading = false;
    
    for (let i = readings.length - 1; i >= 0; i--) {
      const r = readings[i];
      const rowId = r.customer_id ? r.customer_id.toString().trim() : "";
      const rowBilling = r.billing_period ? r.billing_period.toString().trim() : "";
      const status = r.payment_status ? r.payment_status.toString().trim() : "";
      
      if (currentPeriod && rowBilling === currentPeriod.toString().trim()) continue;

      if (rowId === customerId.toString().trim()) {
        if (!foundLastReading) {
          lastReading = Number(r.current_reading) || 0;
          foundLastReading = true;
        }
        
        if (status === "ค้างชำระ") {
          const amt = Number(r.total_amount) || 0;
          arrearsAmount += amt;
          
          arrearsDetails.push({
            period: rowBilling,
            amount: amt,
            previous_reading: r.previous_reading || 0,
            current_reading: r.current_reading || 0,
            units_used: r.units_used || 0,
            water_amount: Number(r.water_amount) || 0,
            service_fee: Number(r.service_fee) || 0,
            other_fee: Number(r.other_fee) || 0,
            recorded_by: r.recorder_by ? r.recorder_by.toString() : "เจ้าหน้าที่"
          });
        }
      }
    }
    
    return {
      previous_reading: lastReading,
      arrears_amount: arrearsAmount,
      arrears_details: arrearsDetails
    };
  },

  saveWaterReading(formData) {
    const db = readDB();
    const readings = db.Meter_Readings || [];
    let rowIndex = -1;
    
    for (let i = 0; i < readings.length; i++) {
      if (readings[i].bill_id.toString().trim() === formData.bill_id.trim()) {
        rowIndex = i;
        break;
      }
    }
    
    const tzOffset = 7 * 60 * 60 * 1000; // Thai timezone offset
    const thaiDate = new Date(Date.now() + tzOffset);
    const formattedDateTime = thaiDate.toISOString().replace('T', ' ').substring(0, 19);
    
    const rowData = {
      bill_id: formData.bill_id,
      customer_id: formData.customer_id,
      billing_period: formData.billing_period,
      route_name: formData.route_name,
      previous_reading: Number(formData.previous_reading) || 0,
      current_reading: Number(formData.current_reading) || 0,
      units_used: Number(formData.units_used) || 0,
      water_amount: Number(formData.water_amount) || 0,
      service_fee: Number(formData.service_fee) || 0,
      other_fee: Number(formData.other_fee) || 0,
      vat_amount: Number(formData.vat_amount) || 0,
      total_amount: Number(formData.total_amount) || 0,
      recorded_at: formattedDateTime,
      recorder_by: formData.recorder_by || "แอดมิน",
      payment_status: formData.payment_status || "ค้างชำระ",
      reading_remark: formData.reading_remark || "",
      print_count: Number(formData.print_count) || 0
    };
    
    if (rowIndex > -1) {
      readings[rowIndex] = rowData;
    } else {
      readings.push(rowData);
    }
    
    writeDB(db);
    logSystemAction("Record_Water", formData.recorder_by || "System", `จดเลขอ่านมิเตอร์สำหรับบิล: ${formData.bill_id}`);
    return { success: true };
  },

  adminGetSystemConfig() {
    const db = readDB();
    const config = db.System_Config || {};
    return {
      org_name: config.org_name || "การประปาหมู่บ้านลำมะโกรก",
      current_billing: config.current_billing || "2569-06",
      current_deposit_date: config.current_deposit_date || "30/06/2569"
    };
  },

  adminUpdateConfig(billingPeriod, depositDate) {
    const db = readDB();
    if (!db.System_Config) db.System_Config = {};
    if (billingPeriod) db.System_Config.current_billing = billingPeriod;
    if (depositDate) db.System_Config.current_deposit_date = depositDate;
    writeDB(db);
    logSystemAction("Update_Config", "Admin", `อัปเดตรอบบิล: ${billingPeriod}, วันกำหนดฝาก: ${depositDate}`);
    return { success: true };
  },

  getReportP32Data() {
    const db = readDB();
    const pays = db.Payments || [];
    const config = db.System_Config || {};
    const currentDepositDate = (config.current_deposit_date || "").toString().trim();
    let totalAmount = 0;
    const records: any[] = [];
    
    for (let i = 0; i < pays.length; i++) {
      const p = pays[i];
      if (p[8] && p[8].toString().trim() === currentDepositDate) {
        const amt = Number(p[3]) || 0;
        totalAmount += amt;
        records.push({
          receipt_no: p[0],
          customer_id: p[2],
          amount: amt,
          collector: p[7] || "คนเก็บเงิน",
          time: p[5] ? p[5].toString() : ""
        });
      }
    }
    return { deposit_date: currentDepositDate, total_amount: totalAmount, records: records };
  },

  adminGetManagementData() {
    const db = readDB();
    const users = (db.Users || []).map((u: any) => ({
      username: u.username.toString(),
      fullname: u.fullname.toString(),
      role: u.role.toString(),
      assigned_route: u.assigned_route.toString(),
      status: u.status.toString(),
      phone: u.phone ? u.phone.toString() : ""
    }));
    
    const customers = (db.Customers || []).map((c: any) => ({
      customer_id: c.customer_id.toString(),
      fullname: c.fullname.toString(),
      house_number: c.house_number.toString(),
      village_no: c.village_no.toString(),
      route_name: c.route_name.toString(),
      customer_type: c.customer_type.toString(),
      maintenance_fee: Number(c.maintenance_fee) || 0,
      status: c.status || "ใช้น้ำ"
    }));
    
    return { users, customers };
  },

  adminSaveUser(uData) {
    const db = readDB();
    if (!db.Users) db.Users = [];
    let rowIndex = -1;
    for (let i = 0; i < db.Users.length; i++) {
      if (db.Users[i].username.toString().trim() === uData.username.trim()) {
        rowIndex = i;
        break;
      }
    }
    
    if (rowIndex > -1) {
      db.Users[rowIndex].fullname = uData.fullname;
      db.Users[rowIndex].role = uData.role;
      db.Users[rowIndex].assigned_route = uData.assigned_route;
      db.Users[rowIndex].status = uData.status;
      db.Users[rowIndex].phone = uData.phone;
      if (uData.password) {
        db.Users[rowIndex].password = uData.password;
      }
    } else {
      db.Users.push({
        username: uData.username,
        password: uData.password || "1234",
        fullname: uData.fullname,
        role: uData.role,
        assigned_route: uData.assigned_route,
        status: uData.status,
        phone: uData.phone
      });
    }
    writeDB(db);
    logSystemAction("Admin_Save_User", "Admin", `เซฟ/แก้ไขผู้ใช้งาน: ${uData.username}`);
    return { success: true };
  },

  getCustomerHistoryFromSheet(customerId) {
    const db = readDB();
    const readings = db.Meter_Readings || [];
    const historyList: any[] = [];
    
    for (let i = readings.length - 1; i >= 0; i--) {
      const r = readings[i];
      if (!r.customer_id) continue;
      
      const rowCustId = r.customer_id.toString().trim();
      if (rowCustId === customerId.trim()) {
        const waterBill = parseFloat(r.water_amount) || 0;
        const serviceFee = parseFloat(r.service_fee) || 0;
        const otherFee = parseFloat(r.other_fee) || 0;
        
        let arrearsAmt = 0;
        try {
          const remarkText = r.reading_remark ? r.reading_remark.toString() : "";
          if (remarkText.startsWith("{")) {
            const extraObj = JSON.parse(remarkText);
            arrearsAmt = parseFloat(extraObj.arrearsAmt) || 0;
          }
        } catch(e) {}
        
        const calculatedTotal = waterBill + serviceFee + otherFee + arrearsAmt;
        const statusPayment = r.payment_status ? r.payment_status.toString().trim() : "ค้างชำระ";
        
        historyList.push({
          bill_id: r.bill_id || "",
          period: r.billing_period || "",
          previous_reading: r.previous_reading || 0,
          current_reading: r.current_reading || 0,
          units_used: r.units_used || 0,
          water_amount: waterBill,
          service_fee: serviceFee,
          other_fee: otherFee,
          total_amount: Number(r.total_amount) || calculatedTotal,
          payment_status: statusPayment,
          reading_remark: r.reading_remark || "",
          recorded_by: r.recorder_by || "เจ้าหน้าที่"
        });
      }
    }
    return historyList;
  },

  getCustomerModalData(customerId, currentPeriod) {
    const history = this.getCustomerHistoryFromSheet(customerId);
    return {
      success: true,
      history: history
    };
  },

  adminSaveCustomer(custData) {
    const db = readDB();
    if (!db.Customers) db.Customers = [];
    let rowIndex = -1;
    for (let i = 0; i < db.Customers.length; i++) {
      if (db.Customers[i].customer_id && db.Customers[i].customer_id.toString().trim() === custData.customer_id.toString().trim()) {
        rowIndex = i;
        break;
      }
    }

    if (!custData.isEdit && rowIndex > -1) {
      return { success: false, message: "เลขสมาชิกซ้ำในระบบ!" };
    }

    const rowObj = {
      customer_id: custData.customer_id,
      fullname: custData.fullname,
      house_number: custData.house_number,
      village_no: custData.village_no,
      route_name: custData.route_name,
      customer_type: custData.customer_type || "ทั่วไป",
      maintenance_fee: Number(custData.maintenance_fee) || 20,
      status: custData.status || "ใช้น้ำ"
    };

    if (rowIndex > -1) {
      db.Customers[rowIndex] = rowObj;
    } else {
      db.Customers.push(rowObj);
    }

    writeDB(db);
    logSystemAction("Admin_Save_Customer", "Admin", `เซฟ/แก้ไขข้อมูลลูกค้า: ${custData.customer_id}`);
    return { success: true };
  },

  getNextIdForRoute(routeName) {
    const db = readDB();
    const customers = db.Customers || [];
    const prefixMap: Record<string, string> = {
      "สายตรง": "01",
      "สายข้างวัด": "02",
      "สายหลังโรงเรียน": "03",
      "สายวังพิกุล": "04"
    };
    const prefix = prefixMap[routeName] || "99";

    let maxNum = 0;
    for (let i = 0; i < customers.length; i++) {
      const c = customers[i];
      const route = c.route_name ? c.route_name.toString().trim() : "";
      const id = c.customer_id ? c.customer_id.toString().trim() : "";
      
      if (route === routeName && id.startsWith(prefix + "-")) {
        const num = parseInt(id.split("-")[1]) || 0;
        if (num > maxNum) maxNum = num;
      }
    }
    
    const nextNum = (maxNum + 1).toString().padStart(3, '0');
    return prefix + "-" + nextNum;
  },

  getFinancesData(period) {
    const db = readDB();
    const data = db.Finances || [];
    const records: any[] = [];
    let totalIncome = 0;
    let totalExpense = 0;
    
    for (let i = 0; i < data.length; i++) {
      const row = data[i];
      const rowPeriod = row.period ? row.period.toString().trim() : "";
      
      if (period && rowPeriod !== period.trim()) continue;
      
      const amt = Number(row.amount) || 0;
      const type = row.type ? row.type.toString().trim() : "";
      
      if (type === "รายรับ") totalIncome += amt;
      if (type === "รายจ่าย") totalExpense += amt;
      
      records.push({
        timestamp: row.timestamp ? row.timestamp.toString() : "",
        period: rowPeriod,
        type: type,
        category: row.category ? row.category.toString() : "",
        amount: amt,
        details: row.details ? row.details.toString() : "",
        recorder: row.recorder ? row.recorder.toString() : ""
      });
    }
    
    records.reverse();
    return {
      records: records,
      totalIncome: totalIncome,
      totalExpense: totalExpense,
      balance: totalIncome - totalExpense
    };
  },

  saveFinanceRecords(fDataArray, period) {
    const db = readDB();
    if (!db.Finances) db.Finances = [];
    
    const tzOffset = 7 * 60 * 60 * 1000;
    const thaiDate = new Date(Date.now() + tzOffset);
    const formattedDateTime = thaiDate.toISOString().replace('T', ' ').substring(0, 19);
    
    let userFullname = "เจ้าหน้าที่";
    if (fDataArray.length > 0 && fDataArray[0].recorder) {
      userFullname = fDataArray[0].recorder;
    }
    
    fDataArray.forEach((fData: any) => {
      db.Finances.push({
        timestamp: formattedDateTime,
        period: period,
        type: fData.type,
        category: fData.category,
        amount: Number(fData.amount) || 0,
        details: fData.details || "",
        recorder: fData.recorder || "เจ้าหน้าที่"
      });
    });
    
    writeDB(db);
    logSystemAction("Save_Finances", userFullname, `บันทึกบัญชีงวด: ${period} จำนวน ${fDataArray.length} รายการ`);
    return { success: true, count: fDataArray.length };
  },

  adminArchivePaidReadings() {
    const db = readDB();
    const config = db.System_Config || {};
    const currentBilling = (config.current_billing || "").toString().trim();
    const readings = db.Meter_Readings || [];
    
    const rowsToKeep: any[] = [];
    const archivedList: any[] = [];
    let archivedCount = 0;
    
    readings.forEach((row: any) => {
      const rowPeriod = row.billing_period ? row.billing_period.toString().trim() : "";
      const rowStatus = row.payment_status ? row.payment_status.toString().trim() : "";
      
      if (rowStatus === "ชำระแล้ว" && rowPeriod !== currentBilling && rowPeriod !== "") {
        archivedList.push(row);
        archivedCount++;
      } else {
        rowsToKeep.push(row);
      }
    });
    
    if (archivedCount === 0) {
      return { success: true, count: 0, message: "ไม่มีข้อมูลเก่าที่ชำระเงินเรียบร้อยแล้วให้ย้ายในขณะนี้" };
    }
    
    if (!db.Archive) db.Archive = {};
    archivedList.forEach((row: any) => {
      const rowPeriod = row.billing_period ? row.billing_period.toString().trim() : "";
      const yearPart = rowPeriod.split("-")[0] || "Unknown";
      if (!db.Archive[yearPart]) db.Archive[yearPart] = [];
      db.Archive[yearPart].push(row);
    });

    db.Meter_Readings = rowsToKeep;
    writeDB(db);
    logSystemAction("Archive_Paid_Readings", "Admin", `เคลียร์บิลที่จ่ายแล้วรวม ${archivedCount} รายการ`);
    return { success: true, count: archivedCount };
  },

  bulkRecordZeroUsage(period) {
    const db = readDB();
    const customers = db.Customers || [];
    const readings = db.Meter_Readings || [];
    
    const recordedIds: Record<string, boolean> = {};
    readings.forEach((r: any) => {
      if (r.billing_period && r.billing_period.toString().trim() === period.trim()) {
        recordedIds[r.customer_id.toString().trim()] = true;
      }
    });
    
    const latestReadingMap: Record<string, number> = {};
    readings.forEach((r: any) => {
      const cId = r.customer_id ? r.customer_id.toString().trim() : "";
      if (cId) {
        latestReadingMap[cId] = Number(r.current_reading) || 0;
      }
    });
    
    const newRecords: any[] = [];
    const tzOffset = 7 * 60 * 60 * 1000;
    const thaiDate = new Date(Date.now() + tzOffset);
    const formattedDateTime = thaiDate.toISOString().replace('T', ' ').substring(0, 19);

    customers.forEach((cust: any) => {
      const custId = cust.customer_id ? cust.customer_id.toString().trim() : "";
      const cRoute = cust.route_name ? cust.route_name.toString().trim() : "";
      const cStatus = cust.status ? cust.status.toString().trim() : "ใช้น้ำ";
      
      if (!custId || cStatus !== "ใช้น้ำ" || recordedIds[custId]) return;
      
      const lastReading = latestReadingMap[custId] || 0;
      
      newRecords.push({
        bill_id: period + "-" + custId,
        customer_id: custId,
        billing_period: period,
        route_name: cRoute,
        previous_reading: lastReading,
        current_reading: lastReading,
        units_used: 0,
        water_amount: 0,
        service_fee: 20,
        other_fee: 0,
        vat_amount: 0,
        total_amount: 20,
        recorded_at: formattedDateTime,
        recorder_by: "Auto-System",
        payment_status: "ค้างชำระ",
        reading_remark: JSON.stringify({ i: "ระบบจดอัตโนมัติ", p: 0, arrearsAmt: 0 }),
        print_count: 0
      });
    });
    
    if (newRecords.length > 0) {
      db.Meter_Readings.push(...newRecords);
      writeDB(db);
    }
    
    logSystemAction("Bulk_Record_Zero", "System", `จด 0 หน่วยอัตโนมัติรอบบิล: ${period} จำนวน ${newRecords.length} รายการ`);
    return { success: true, count: newRecords.length };
  },

  incrementPrintCount(billId) {
    const db = readDB();
    const readings = db.Meter_Readings || [];
    const billIdStr = billId.toString().trim();
    let newCount = 0;
    let found = false;

    for (let i = 0; i < readings.length; i++) {
      if (readings[i].bill_id && readings[i].bill_id.toString().trim() === billIdStr) {
        const currentCount = parseInt(readings[i].print_count) || 0;
        newCount = currentCount + 1;
        readings[i].print_count = newCount;
        found = true;
        break;
      }
    }
    if (found) {
      writeDB(db);
      return { success: true, count: newCount };
    }
    return { success: false, message: "ไม่พบบิลรหัส: " + billIdStr };
  },

  getPrintCountFromSheet(billId) {
    const db = readDB();
    const readings = db.Meter_Readings || [];
    const billIdStr = billId ? billId.toString().trim() : "";
    const found = readings.find((r: any) => r.bill_id && r.bill_id.toString().trim() === billIdStr);
    return found ? (parseInt(found.print_count) || 0) : 0;
  },

  getDashboardStats() {
    const db = readDB();
    const config = db.System_Config || {};
    const currentBilling = (config.current_billing || "").toString().trim();
    const readings = db.Meter_Readings || [];
    
    let monthlyTotal = 0;
    let statusPending = 0;
    
    readings.forEach((r: any) => {
      const rowBilling = r.billing_period ? r.billing_period.toString().trim() : "";
      const amount = Number(r.total_amount) || 0;
      const status = r.payment_status ? r.payment_status.toString().trim() : "";
      
      if (status === "ค้างชำระ") {
        statusPending++;
      }
      
      if (rowBilling === currentBilling && status === "ชำระแล้ว") {
        monthlyTotal += amount;
      }
    });
    
    return {
      monthlyTotal: monthlyTotal,
      statusPending: statusPending
    };
  },

  checkArrears(customerId) {
    const db = readDB();
    const readings = db.Meter_Readings || [];
    let arrearsTotal = 0;
    
    readings.forEach((r: any) => {
      if (r.customer_id.toString() == customerId && r.payment_status == "ค้างชำระ") {
        arrearsTotal += Number(r.total_amount);
      }
    });
    return arrearsTotal;
  }
};

// RPC API multiplexer endpoint
app.post("/api/rpc", (req, res) => {
  const { functionName, args = [] } = req.body;
  if (rpcHandlers[functionName]) {
    try {
      const result = rpcHandlers[functionName](...args);
      res.json({ success: true, result });
    } catch (e: any) {
      console.error(`Error in RPC ${functionName}`, e);
      res.json({ success: false, error: e.toString() });
    }
  } else {
    res.status(404).json({ success: false, error: `RPC function '${functionName}' not found` });
  }
});

// Vite middleware / Static serving setup
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });
}

startServer();
