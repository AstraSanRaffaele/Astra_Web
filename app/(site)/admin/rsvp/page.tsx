import { requireAdminSection } from "../_lib/access";
import AdminRsvp from "./rsvp-client";

export default async function Page() {
  await requireAdminSection("rsvp");
  return <AdminRsvp />;
}
