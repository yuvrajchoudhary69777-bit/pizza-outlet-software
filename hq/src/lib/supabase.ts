import { createClient } from "@supabase/supabase-js";

const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
const key = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();

export const supabase = url && key ? createClient(url, key) : null;

// No keys filled in => show the dashboard with made-up demo numbers.
export const demoMode = !supabase;
