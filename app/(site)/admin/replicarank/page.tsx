import { requireAdminSection } from "../_lib/access";
import AdminReplicaRank from "./replicarank-client";

export const metadata = { title: "Gestione ReplicaRANK | ASTRA Admin" };

export default async function Page() {
  await requireAdminSection("replicarank");
  return <AdminReplicaRank />;
}
