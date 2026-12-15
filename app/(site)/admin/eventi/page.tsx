import { requireAdminSection } from "../_lib/access";
import AdminEventi from "./eventi-client";

export const metadata = { title: "Gestione eventi | ASTRA Admin" };

export default async function Page() {
  await requireAdminSection("eventi");
  return <AdminEventi />;
}
