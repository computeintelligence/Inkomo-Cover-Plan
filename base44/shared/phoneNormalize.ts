/**
 * Canonicalises South African phone numbers to a 10-digit form starting with 0
 * (e.g. "0821234567"). Handles spaces, dashes, +27, 0027 and 27 prefixes.
 * Used by backend phone-lookup functions so stored numbers with inconsistent
 * formatting still match a correctly-entered login phone.
 */
export function canonicalPhone(phone: string): string {
  let s = (phone || "").replace(/[^\d+]/g, ""); // keep digits + leading +
  if (s.startsWith("+")) s = s.slice(1);
  if (s.startsWith("0027")) s = "0" + s.slice(4);
  else if (s.startsWith("27") && s.length === 11) s = "0" + s.slice(2);
  return s;
}