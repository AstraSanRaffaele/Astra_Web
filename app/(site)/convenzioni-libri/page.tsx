import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/admin-users-server";
import { bookStoreIsOpen } from "@/lib/book-convention";
import BookStoreLanding from "./book-store-landing";
import BookConventionClient from "./book-convention-client";

export const metadata: Metadata = {
  title: "Convenzioni Libri | ASTRA San Raffaele",
  description:
    "Consulta le proposte disponibili per il tuo corso e invia la tua adesione alla convenzione libri ASTRA.",
};

export default async function BookConventionPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    const { data } = await createAdminClient().from("book_store_collections")
      .select("id, number, opened_at, closed_at").order("number", { ascending: false }).limit(1).maybeSingle();
    if (data && !bookStoreIsOpen(data)) return <BookStoreLanding />;
    redirect(`/login?next=${encodeURIComponent("/convenzioni-libri")}`);
  }

  return <BookConventionClient />;
}
