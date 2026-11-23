import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  ADMIN_SECTION_IDS,
  hasAdminPermission,
  isAdminAccessManager,
  parseAdminPermissions,
  type AdminSection,
} from "./permissions";

export const getAdminAccess = cache(async () => {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return null;

  const { data: profile, error: profileError } = await supabase
    .from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profileError || profile?.role !== "admin") return null;

  const isManager = isAdminAccessManager(user.id);
  if (isManager) return { userId: user.id, user, isManager, permissions: [...ADMIN_SECTION_IDS] };

  const { data, error } = await supabase.from("admin_section_permissions")
    .select("permissions").eq("user_id", user.id).maybeSingle();
  // Missing configuration or a failed lookup never grants access.
  const permissions = error ? [] : parseAdminPermissions(data?.permissions ?? []) ?? [];
  return { userId: user.id, user, isManager, permissions };
});

export async function getAdminSectionCaller(section: AdminSection) {
  const access = await getAdminAccess();
  return hasAdminPermission(access, section) ? access : null;
}

export async function requireAdminSection(section: AdminSection) {
  const access = await getAdminAccess();
  if (!access) redirect("/profile");
  if (!hasAdminPermission(access, section)) redirect("/admin");
  return access;
}
