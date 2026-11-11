import "server-only";
import { revalidatePath, revalidateTag } from "next/cache";
import { FRESHERS_PUBLIC_TAG } from "./public-settings";

export function invalidatePublicFreshersSettings() {
  revalidateTag(FRESHERS_PUBLIC_TAG, { expire: 0 });
  revalidatePath("/api/matricole/status");
  revalidatePath("/api/matricole/course-settings");
}
