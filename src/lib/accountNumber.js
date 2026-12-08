import { supabase } from "@/api/supabaseClient";

/**
 * Generates a unique account number (YYYYMMDD + 2-digit sequence).
 * The sequence is allocated by the database (public.next_account_number) because a
 * member cannot read other members' account numbers under row level security.
 */
export async function generateUniqueAccountNumber(joinDate) {
  const date = joinDate || new Date().toISOString().split("T")[0];
  const { data, error } = await supabase.rpc("next_account_number", { p_join_date: date });
  if (error) throw error;
  return data;
}
