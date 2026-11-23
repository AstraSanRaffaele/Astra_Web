import { NextResponse } from "next/server";
import { getAdminAccess } from "@/app/(site)/admin/_lib/access";
import { parseAdminPermissions } from "@/app/(site)/admin/_lib/permissions";
import { createAdminClient } from "@/lib/admin-users-server";
import { createClient } from "@/lib/supabase/server";

function json(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: Request) {
  try {
    const caller = await getAdminAccess();
    if (!caller?.isManager) return json({ error: "Non autorizzato." }, 403);
    const userId = new URL(request.url).searchParams.get("user_id") ?? "";
    if (!UUID.test(userId)) return json({ error: "Utente non valido." }, 400);

    const client = createAdminClient();
    const { data: target, error: targetError } = await client.from("profiles")
      .select("id, role, locked").eq("id", userId).maybeSingle();
    if (targetError) throw targetError;
    if (!target || target.role !== "admin") return json({ error: "Admin non trovato." }, 404);
    if (target.locked) return json({ error: "Questo profilo è protetto e non può essere modificato." }, 423);

    const { data, error } = await client.from("admin_section_permissions")
      .select("permissions, revision").eq("user_id", userId).maybeSingle();
    if (error) throw error;
    return json({ userId, permissions: parseAdminPermissions(data?.permissions ?? []) ?? [], revision: data?.revision ?? 0 });
  } catch {
    return json({ error: "Impossibile caricare gli accessi. Verifica che la configurazione su Supabase sia stata completata." }, 503);
  }
}

export async function PATCH(request: Request) {
  try {
    const caller = await getAdminAccess();
    if (!caller?.isManager) return json({ error: "Non autorizzato." }, 403);
    const body = await request.json().catch(() => null);
    const permissions = parseAdminPermissions(body?.permissions);
    if (!UUID.test(body?.userId ?? "") || !permissions || !Number.isSafeInteger(body?.revision) || body.revision < 0) {
      return json({ error: "Controlla l’utente e le sezioni selezionate." }, 400);
    }

    const client = await createClient();
    const { data, error } = await client.rpc("set_admin_section_permissions", {
      requested_user: body.userId,
      requested_permissions: permissions,
      expected_revision: body.revision,
    });
    if (error) {
      const messages: Record<string, [number, string]> = {
        "42501": [403, "Non autorizzato."],
        "55P03": [423, "Questo profilo è protetto e non può essere modificato."],
        "40001": [409, "Gli accessi sono stati modificati nel frattempo. Riapri questa finestra prima di salvare."],
        "22023": [400, "L’utente deve essere un admin e le sezioni devono essere valide."],
      };
      const failure = messages[error.code];
      if (failure) return json({ error: failure[1] }, failure[0]);
      throw error;
    }
    return json({ userId: body.userId, permissions, revision: data });
  } catch {
    return json({ error: "Salvataggio degli accessi non riuscito. Riprova tra poco." }, 503);
  }
}
