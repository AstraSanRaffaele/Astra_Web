import type { ReactNode } from "react";
import { isCalendarUsageOwner } from "../profile/calendario-universita/_lib/feed-usage-owner";
import { getAdminAccess } from "./_lib/access";
import { ADMIN_SECTIONS, hasAdminPermission } from "./_lib/permissions";
import AdminNav from "./_components/admin-nav";
import styles from "./workspace.module.css";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  // The pages keep their individual access checks, including the owner-only monitor.
  const access = await getAdminAccess();
  if (!access) return children;

  const links = [
    { id: "home", href: "/admin", label: "Panoramica" },
    ...ADMIN_SECTIONS
      .filter(section => hasAdminPermission(access, section.id))
      .sort((a, b) => Number(b.id === "utenti") - Number(a.id === "utenti"))
      .map(({ id, href, label }) => ({ id, href, label })),
  ];
  if (isCalendarUsageOwner(access.user)) {
    links.push({ id: "teachers", href: "/admin/calendari-docenti", label: "Calendari docenti" });
    links.push({ id: "monitor", href: "/admin/accessi-calendario", label: "Accessi calendario" });
  }
  return (
    <div className={styles.workspace}>
      <AdminNav links={links} />
      <div className={styles.content}>{children}</div>
    </div>
  );
}
