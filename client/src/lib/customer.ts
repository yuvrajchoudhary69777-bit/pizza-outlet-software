export function customerProblem(name: string, phone: string, phoneSkipped = false, orderType = "takeaway", address = "", relaxed = false): string | null {
  // Zomato / Swiggy bills: their app keeps the customer's details, so nothing is compulsory here.
  if (relaxed) return phone.length > 0 && !/^[6-9]\d{9}$/.test(phone) ? "Mobile number 10 digit ka aur 6-9 se shuru hona chahiye (ya khali chhod dein)." : null;
  if (name.trim().length < 2) return "Pehle customer ka naam likhein.";
  if (!phoneSkipped) {
    if (phone.length === 0) return "Mobile number likhein (ya \"Number nahi diya\" dabayein).";
    if (!/^[6-9]\d{9}$/.test(phone)) return "Mobile number 10 digit ka aur 6-9 se shuru hona chahiye.";
  }
  if (orderType === "delivery" && address.trim().length < 8) return "Delivery ke liye poora address likhein (ghar/flat, area).";
  return null;
}
