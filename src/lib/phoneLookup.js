import { loginMemberByPhone, memberPhoneExists, registerMember } from "@/api/supabaseClient";

// Canonicalise a South African phone number to a 10-digit form starting with 0
// (e.g. "0821234567"). Handles spaces, dashes, +27, 0027 and 27 prefixes.
export function canonicalPhone(phone) {
  let s = (phone || "").replace(/[^\d+]/g, "");
  if (s.startsWith("+")) s = s.slice(1);
  if (s.startsWith("0027")) s = "0" + s.slice(4);
  else if (s.startsWith("27") && s.length === 11) s = "0" + s.slice(2);
  return s;
}

// Sign a member in with their phone number. The Supabase session is bound to the
// matching member profile server-side (public.member_login), which is what the
// row level security policies use to scope their data.
export async function loginWithPhone(phone) {
  const canon = canonicalPhone(phone);
  if (!canon) return null;
  return loginMemberByPhone(canon);
}

// Check whether a phone number already has a profile without signing in.
export async function phoneIsRegistered(phone) {
  const canon = canonicalPhone(phone);
  if (!canon) return false;
  return memberPhoneExists(canon);
}

// Create a member profile for a new sign-up and bind the current session to it.
export async function createMemberProfile(data) {
  return registerMember(data);
}
