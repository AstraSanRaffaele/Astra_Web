import { requireAdminSection } from "../_lib/access";
import AdminConventionManager from "../_components/admin-convention-manager";

export const metadata = { title: "Gestione convenzioni | ASTRA Admin" };

export default async function AdminGeneralConventionsPage() {
  await requireAdminSection("convenzioni");
  return <AdminConventionManager scope="general" />;
}
