import { requireAdminSection } from "../_lib/access";
import AdminEventi from "./eventi-client";

export default async function Page() {
  await requireAdminSection("eventi");
  return <AdminEventi />;
}
