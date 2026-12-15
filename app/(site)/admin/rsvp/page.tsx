import { requireAdminSection } from "../_lib/access";
import AdminRsvp from "./rsvp-client";

export const metadata = { title: "Partecipanti agli eventi | ASTRA Admin" };

export default async function Page() {
  await requireAdminSection("rsvp");
  return <AdminRsvp />;
}
