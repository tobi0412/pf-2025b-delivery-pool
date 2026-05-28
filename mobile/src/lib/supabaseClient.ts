import { createClient, SupabaseClient } from "@supabase/supabase-js"

const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim()
const anon = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim()

export const supabase: SupabaseClient | null =
  url && anon ? createClient(url, anon, { auth: { persistSession: true, autoRefreshToken: true } }) : null
