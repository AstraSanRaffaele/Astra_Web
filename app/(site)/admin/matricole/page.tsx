import { requireAdminSection } from "../_lib/access";
import AdminMatricole from "./matricole-client";

export default async function Page() {
  await requireAdminSection("matricole");
  return <AdminMatricole />;
}
