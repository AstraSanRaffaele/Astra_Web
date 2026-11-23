import "server-only";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { getAdminSectionCaller } from "@/app/(site)/admin/_lib/access";

export async function getAdminCaller() {
  return getAdminSectionCaller("utenti");
}

function makeServiceClient(url: string, key: string) {
  return createSupabaseClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

let cachedServiceClient: { url: string; key: string; client: ReturnType<typeof makeServiceClient> } | undefined;

export function createAdminClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error("Configurazione Supabase incompleta.");
  }

  if (cachedServiceClient?.url === supabaseUrl && cachedServiceClient.key === serviceRoleKey) return cachedServiceClient.client;
  const client = makeServiceClient(supabaseUrl, serviceRoleKey);
  cachedServiceClient = { url: supabaseUrl, key: serviceRoleKey, client };
  return client;
}
