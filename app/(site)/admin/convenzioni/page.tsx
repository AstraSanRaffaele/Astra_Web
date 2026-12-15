import { requireAdminSection } from "../_lib/access";
import { hasAdminPermission } from "../_lib/permissions";
import AdminConventionManager from "../_components/admin-convention-manager";

export const metadata = { title: "Gestione convenzioni | ASTRA Admin" };

export default async function AdminGeneralConventionsPage() {
  const access = await requireAdminSection("convenzioni");
  return <AdminConventionManager scope="general" canAccessBooks={hasAdminPermission(access, "libri")} />;
}
