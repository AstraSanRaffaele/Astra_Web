import { requireAdminSection } from "../_lib/access";
import AdminMatricole from "./matricole-client";

export const metadata = { title: "Gestione matricole | ASTRA Admin" };

export default async function Page() {
  await requireAdminSection("matricole");
  return <AdminMatricole />;
}
