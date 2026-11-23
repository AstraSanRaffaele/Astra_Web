export const ADMIN_SECTIONS = [
  { id: "convenzioni", label: "Convenzioni generali", description: "Partner e convenzioni non librarie", href: "/admin/convenzioni" },
  { id: "libri", label: "Convenzioni libri", description: "Catalogo, raccolte ordini, adesioni ed esportazioni", href: "/admin/convenzione-libri" },
  { id: "eventi", label: "Eventi", description: "Creazione e modifica degli eventi", href: "/admin/eventi" },
  { id: "rsvp", label: "RSVP", description: "Partecipanti e adesioni agli eventi", href: "/admin/rsvp" },
  { id: "utenti", label: "Utenti", description: "Profili degli utenti e gestione degli account", href: "/admin/utenti" },
  { id: "replicarank", label: "ReplicaRANK", description: "Edizioni, esami, partecipanti e graduatoria", href: "/admin/replicarank" },
  { id: "matricole", label: "Matricole", description: "Pagina matricole, banner e link dei corsi", href: "/admin/matricole" },
] as const;

export type AdminSection = (typeof ADMIN_SECTIONS)[number]["id"];
export const ADMIN_SECTION_IDS: AdminSection[] = ADMIN_SECTIONS.map(section => section.id);

// Verified account IDs: ownership never depends on editable profile names or metadata.
const ACCESS_MANAGERS = new Set([
  "d708a8df-daa5-4139-afd3-70638daccef8",
  "8b6fc3db-b5b4-4bea-9b45-615ff67fdd31",
]);

export function isAdminAccessManager(userId: string) {
  return ACCESS_MANAGERS.has(userId);
}

export function parseAdminPermissions(value: unknown): AdminSection[] | null {
  if (!Array.isArray(value) || value.some(item => !ADMIN_SECTION_IDS.includes(item))) return null;
  return ADMIN_SECTION_IDS.filter(section => value.includes(section));
}

export type AdminAccess = {
  userId: string;
  isManager: boolean;
  permissions: AdminSection[];
};

export function hasAdminPermission(access: AdminAccess | null, section: AdminSection) {
  return Boolean(access?.permissions.includes(section));
}

export type AdminPermissionRecord = {
  userId: string;
  permissions: AdminSection[];
  revision: number;
};
