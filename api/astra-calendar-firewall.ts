import { handleSchedule } from "@vercel/schedules";
import { isDeepStrictEqual } from "node:util";

const project = "prj_XSrKzTIqXcf17uOAawAE5GG4iXQr";
const ruleId = "rule_astra_aggiornamenti_calendario_studenti_log_usw8wy";
const name = "ASTRA - Aggiornamenti calendario studenti 20-08";
const description = "Europe/Rome. Deny 20:00-08:00, Log 08:00-20:00. Solo controlli condizionali GET/HEAD in produzione. Disabilitare la regola per sospendere il blocco.";
const endpoint = "https://api.vercel.com/v1/security/firewall/config";
const clock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Rome", hour: "2-digit", hourCycle: "h23",
});

const groups = ["If-None-Match", "If-Modified-Since"].map(key => ({
  conditions: [
    { type: "path", op: "pre", value: "/api/calendars/university/" },
    { type: "environment", op: "eq", value: "production" },
    { type: "method", op: "inc", value: ["GET", "HEAD"] },
    { type: "header", op: "ex", key },
  ],
}));

type Mode = "log" | "deny";
type Config = {
  projectKey: string;
  firewallEnabled: boolean;
  rules: Array<{
    id: string;
    active: boolean;
    valid: boolean;
    name: string;
    description?: string;
    conditionGroup: unknown;
    action: { mitigate?: { action: string; actionDuration?: string | null } };
  }>;
};

export function modeAt(date: Date): Mode {
  const hour = Number(clock.format(date));
  return hour >= 20 || hour < 8 ? "deny" : "log";
}

// Use the current clock even after late or duplicate dispatches. PATCH updates
// one active rule in place, without publishing any unrelated dashboard draft.
export async function syncCalendarRule(token: string, send = fetch, now = () => new Date()) {
  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  async function request(path: string, body?: string) {
    const response = await send(`${endpoint}${path}?projectId=${project}`, {
      method: body ? "PATCH" : "GET", headers, body,
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error(`Calendar firewall ${body ? "write" : "read"} failed (${response.status})`);
    return response;
  }

  async function readRule() {
    const config: Config = await (await request("/active")).json();
    if (config.projectKey !== `${project}#active`) throw new Error("Unexpected firewall project");
    const rule = config.rules.find(r => r.id === ruleId);
    if (!config.firewallEnabled || !rule?.active) return null;
    const mitigation = rule.action.mitigate;
    if (rule.name !== name || !rule.valid || !isDeepStrictEqual(rule.conditionGroup, groups)
        || !mitigation || !["log", "deny"].includes(mitigation.action) || mitigation.actionDuration != null) {
      throw new Error("Unexpected calendar firewall rule, check configuration");
    }
    return { mode: mitigation.action, configured: rule.description === description };
  }

  const current = await readRule();
  if (!current) return "disabled"; // Manual emergency stop. Never recreate or enable a rule.
  const mode = modeAt(now());
  if (current.mode === mode && current.configured) return `unchanged-${mode}`;

  // Use only the approved conditions. Never attach a persistent IP action.
  await request("", JSON.stringify({
    action: "rules.update", id: ruleId,
    value: { name, description, active: true, conditionGroup: groups, action: { mitigate: { action: mode } } },
  }));
  const verified = await readRule();
  if (verified?.mode !== mode || !verified.configured) throw new Error("Calendar firewall change not verified");
  return `updated-${mode}`;
}

export const POST = handleSchedule(async event => {
  if (process.env.VERCEL_ENV !== "production") return;
  if (process.env.VERCEL_PROJECT_ID !== project || event.name !== "astra-calendar-firewall") {
    throw new Error("Unexpected calendar schedule target");
  }
  const token = process.env.ASTRA_CALENDAR_WAF_TOKEN?.trim();
  if (!token) throw new Error("Missing calendar firewall credential");
  const result = await syncCalendarRule(token);
  console.info("ASTRA calendar firewall", result);
});
