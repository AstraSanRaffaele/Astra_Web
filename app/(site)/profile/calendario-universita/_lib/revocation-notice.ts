export const REVOKED_CALENDAR_NOTICE = {
  title: "Il tuo link è stato disattivato",
  description: "Questo link è stato disattivato dall’amministratore. Genera un nuovo link personale per continuare a usare il calendario e non condividerlo.",
} as const;

export const DAILY_LIMIT_CALENDAR_NOTICE = {
  title: "Il tuo link è stato disattivato",
  description: "Questo link è stato disattivato da una precedente regola automatica ora rimossa. Genera un nuovo link personale per continuare a usare il calendario e non condividerlo.",
} as const;

export function calendarRevocationNotice(reason?: string | null) {
  return reason === "daily_limit" ? DAILY_LIMIT_CALENDAR_NOTICE : REVOKED_CALENDAR_NOTICE;
}
