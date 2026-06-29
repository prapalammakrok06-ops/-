export function convertToThaiBuddhistYear(dateString: any): string {
  if (!dateString) return "-";
  const str = dateString.toString().trim();
  if (str.length > 15 && (str.includes('GMT') || str.includes('2569') || str.includes('2026') || str.includes('T'))) {
    const d = new Date(str);
    if (!isNaN(d.getTime())) {
      let y = d.getFullYear();
      if (y < 2500) y += 543;
      return d.getDate().toString().padStart(2, '0') + "/" + (d.getMonth() + 1).toString().padStart(2, '0') + "/" + y;
    }
  }
  if (str.includes('-') && str.split('-')[0].length === 4) {
    const parts = str.split('-');
    let year = parseInt(parts[0]);
    if (year < 2500) year += 543;
    return parts[2] ? parts[2].padStart(2, '0') + "/" + parts[1].padStart(2, '0') + "/" + year : parts[1] + "/" + year;
  }
  return str;
}

export function formatThaiMonthYear(dateInput: any): string {
  if (!dateInput) return "-";
  const thMonths = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];
  let str = dateInput.toString().trim();
  if (str.length > 15) {
    const d = new Date(str);
    if (!isNaN(d.getTime())) {
      let year = d.getFullYear();
      if (year < 2500) year += 543;
      return `${thMonths[d.getMonth()]} ${year}`;
    }
  }
  if (str.includes('-')) {
    const parts = str.split('-');
    let year = parseInt(parts[0]);
    let monthIdx = parseInt(parts[1]) - 1;
    if (year < 2500) year += 543;
    if (monthIdx >= 0 && monthIdx < 12) return `${thMonths[monthIdx]} ${year}`;
  }
  return str;
}

export function ThaiBahtText(num: number): string {
  if (num === null || num === undefined || isNaN(num)) return "-";
  const fixedNum = Number(num).toFixed(2);
  const [intPart, decPart] = fixedNum.split('.');
  const numbers = ["ศูนย์", "หนึ่ง", "สอง", "สาม", "สี่", "ห้า", "หก", "เจ็ด", "แปด", "เก้า"];
  const positions = ["", "สิบ", "ร้อย", "พัน", "หมื่น", "แสน", "ล้าน"];
  let text = "";
  
  if (parseInt(intPart) === 0) {
    text = "ศูนย์บาท";
  } else {
    // Process integer part
    // For simplicity and matching their implementation:
    for (let i = 0; i < intPart.length; i++) {
      let n = parseInt(intPart.charAt(i));
      let p = intPart.length - i - 1;
      if (n !== 0) {
        if (p === 1 && n === 1) text += "สิบ";
        else if (p === 1 && n === 2) text += "ยี่สิบ";
        else if (p === 0 && n === 1 && intPart.length > 1) text += "เอ็ด";
        else text += numbers[n] + positions[p];
      }
    }
    text += "บาท";
  }
  
  if (parseInt(decPart) === 0 || !decPart) {
    text += "ถ้วน";
  } else {
    for (let i = 0; i < decPart.length; i++) {
      let n = parseInt(decPart.charAt(i));
      let p = decPart.length - i - 1;
      if (n !== 0) {
        if (p === 1 && n === 1) text += "สิบ";
        else if (p === 1 && n === 2) text += "ยี่สิบ";
        else if (p === 0 && n === 1 && decPart.length > 1) text += "เอ็ด";
        else text += numbers[n] + positions[p];
      }
    }
    text += "สตางค์ถ้วน";
  }
  return text;
}
