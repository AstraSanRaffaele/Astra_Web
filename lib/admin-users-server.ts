import "server-only";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient as createRequestClient } from "@/lib/supabase/server";

export async function getAdminCaller() {
  const supabase = await createRequestClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError) throw userError;
  if (!user) return null;

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) throw profileError;
  return profile?.role === "admin" ? { userId: user.id } : null;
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
