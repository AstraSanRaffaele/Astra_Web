import { requireAdminSection } from "../_lib/access";
import AdminReplicaRank from "./replicarank-client";

export default async function Page() {
  await requireAdminSection("replicarank");
  return <AdminReplicaRank />;
}
