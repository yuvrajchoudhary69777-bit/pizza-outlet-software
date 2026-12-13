import { createClient } from "@supabase/supabase-js";
import { logger } from "./logger";

const url = (process.env.SUPABASE_URL || "").trim();
const key = (process.env.SUPABASE_SERVICE_KEY || "").trim();

export const isCloudConfigured = Boolean(url && key);

export const supabase = isCloudConfigured
  ? createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false }
    })
  : null;

if (!isCloudConfigured) {
  logger.warn("Supabase not configured. Running fully offline.");
}
