import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { modeAt, syncCalendarRule } from "../api/astra-calendar-firewall.mjs";

const configuration = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url)));
const project = "prj_XSrKzTIqXcf17uOAawAE5GG4iXQr";
const ruleId = "rule_astra_aggiornamenti_calendario_studenti_log_usw8wy";
const day = () => new Date("2026-12-29T11:00:00Z");
const night = () => new Date("2026-12-29T19:00:00Z");

function fixture() {
  const conditions = ["If-None-Match", "If-Modified-Since"].map(key => ({
    conditions: [
      { op: "pre", type: "path", value: "/api/calendars/university/" },
      { op: "eq", type: "environment", value: "production" },
      { op: "inc", type: "method", value: ["GET", "HEAD"] },
      { op: "ex", type: "header", key },
    ],
  }));
  const rule = {
    id: ruleId, active: true, valid: true, name: "ASTRA - Aggiornamenti calendario studenti 20-08",
    conditionGroup: conditions, action: { mitigate: { action: "log" } },
  };
  const config = { firewallEnabled: true, projectKey: project + "#active", rules: [rule] };
  const writes = [];
  const send = async (url, init) => {
    const path = init.method === "GET" ? "/active" : "";
    assert.equal(url, `https://api.vercel.com/v1/security/firewall/config${path}?projectId=${project}`);
    assert.equal(init.redirect, "error");
    assert.equal(init.headers.Authorization, "Bearer test");
    if (init.method === "GET") return Response.json(config);
    assert.equal(init.method, "PATCH");
    const patch = JSON.parse(init.body);
    writes.push(patch);
    assert.equal(patch.id, ruleId);
    assert.equal(patch.action, "rules.update");
    assert.deepEqual(patch.value.conditionGroup, conditions);
    assert.equal(patch.value.active, true);
    assert.deepEqual(Object.keys(patch.value.action.mitigate), ["action"]);
    Object.assign(rule, patch.value);
    return Response.json({});
  };
  return { config, rule, send, writes };
}

test("private target with automatic checks at 08:00 and 20:00 in Rome", () => {
  const schedule = configuration.schedules["astra-calendar-firewall"];
  assert.equal(schedule.timezone, "Europe/Rome");
  assert.equal(schedule.schedule, "0,2,5,15,30,45 * * * *");
  assert.deepEqual(configuration.functions[schedule.function + ".mjs"].experimentalTriggers, [{ type: "schedule/v1beta" }]);
  assert.equal(schedule.path, undefined);
});

test("CET/CEST including the clock changes, boundaries included", () => {
  for (const [date, offset] of [["2026-12-29",1], ["2027-03-28",2], ["2027-07-12",2], ["2027-10-31",1]]) {
    for (const [hour, expected] of [[8, "log"], [20, "deny"]]) {
      const switchAt = Date.parse(date) + (hour - offset) * 3600000;
      assert.notEqual(modeAt(new Date(switchAt - 1)), expected);
      assert.equal(modeAt(new Date(switchAt)), expected);
    }
    assert.equal(modeAt(new Date(date + "T00:00:00Z")), "deny");
  }
});

test("repeated runs preserve the exact scope, no persistent action, no duplicate writes", async () => {
  const { send, writes } = fixture();
  for (const clock of [day, day, night, night, day, day]) await syncCalendarRule("test", send, clock);
  assert.deepEqual(writes.map(p => p.value.action.mitigate.action), ["log", "deny", "log"]);
});

test("late dispatch uses the actual time after reading the rule", async () => {
  const { send, writes } = fixture();
  let time = night;
  await syncCalendarRule("test", async (...args) => { time = day; return send(...args); }, () => time());
  assert.equal(writes[0].value.action.mitigate.action, "log");
});

test("deletion and manual disable stop the schedule from making changes", async () => {
  for (const mutate of [s => s.rule.active = false, s => s.config.firewallEnabled = false, s => s.config.rules = []]) {
    const sample = fixture();
    mutate(sample);
    assert.equal(await syncCalendarRule("test", sample.send, night), "disabled");
    assert.equal(sample.writes.length, 0);
  }
});

test("never touch a modified rule, another project, or an IP block", async () => {
  for (const mutate of [
    s => s.config.projectKey = "other#active",
    s => s.rule.conditionGroup[0].conditions.pop(),
    s => s.rule.conditionGroup[1].conditions[0].value = "/",
    s => s.rule.action.mitigate.actionDuration = "5m",
    s => s.rule.action.mitigate.action = "challenge",
    s => s.rule.valid = false,
  ]) {
    const sample = fixture();
    mutate(sample);
    await assert.rejects(syncCalendarRule("test", sample.send, night), /Unexpected/);
    assert.equal(sample.writes.length, 0);
  }
});

test("reject failed API calls and verify the actual state after writes", async () => {
  for (const code of [401, 403, 429, 503]) {
    await assert.rejects(syncCalendarRule("test", async () => new Response(null, {status:code}), night), /read failed/);
  }
  const { send } = fixture();
  await assert.rejects(syncCalendarRule("test", (url, init) =>
    init.method === "PATCH" ? Response.json({}) : send(url, init), night), /not verified/);
});
