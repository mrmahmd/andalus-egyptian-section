// Isolated: runs the migration on PGlite 0.6+ (set PGLITE_DIR, or npm i @electric-sql/pglite in tmp/copy-validation). Invented numbers only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const root = process.env.PGLITE_DIR ?? new URL("../tmp/copy-validation/node_modules/@electric-sql/pglite/dist/", import.meta.url).href;
const { PGlite } = await import(`${root}index.js`);
const { pgcrypto } = await import(`${root}contrib/pgcrypto.js`);
const sql = await readFile(new URL("../supabase/migrations/20261224090000_parent_accounts.sql", import.meta.url), "utf8");

async function database() {
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(`create role anon; create role authenticated; create schema private; grant usage on schema private to anon, authenticated;
    create table public.school_classes(id uuid primary key default gen_random_uuid(), grade smallint, section text, is_active boolean default true);
    insert into public.school_classes(grade, section) values (4,'A'),(2,'A'),(7,'B');
    create function private.is_active_staff(roles text[]) returns boolean language sql as $$ select current_setting('test.role', true) = any(roles) $$;`);
  await db.exec(sql);
  await db.exec(sql); // may run twice
  const call = async (fn, ...args) => (await db.query(`select public.${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
  const as = (role) => db.query("select set_config('test.role', $1, false)", [role]);
  return { db, call, as };
}
const rows = [
  { id_number: "0000000001", student_name: "Child One", grade: 4, section: "a" },
  { id_number: "0000000001", student_name: "Child Two", grade: 2, section: "A" },
  { id_number: "0000000002", student_name: "Child Three", grade: 7, section: "B" },
];
async function imported() {
  const ctx = await database();
  await ctx.as("super_admin");
  const result = await ctx.call("admin_import_parents", JSON.stringify(rows));
  await ctx.as("");
  return { ...ctx, result };
}

test("import groups siblings under one account and shows each PIN once", async () => {
  const { db, result, call, as } = await imported();
  assert.equal(result.status, "ok");
  assert.equal(result.students, 3);
  assert.equal(result.created.length, 2);
  for (const row of result.created) assert.match(row.pin, /^\d{6}$/);
  await as("super_admin");
  const again = await call("admin_import_parents", JSON.stringify([{ ...rows[0], grade: 7, section: "B" }]));
  assert.equal(again.created.length, 0, "an existing parent keeps the PIN");
  const list = await call("admin_list_parents");
  assert.equal(list.length, 2);
  assert.doesNotMatch(JSON.stringify(list), /pin_hash|0000000001/);
  const stored = JSON.stringify((await db.query("select a::text from private.parent_accounts a")).rows);
  assert.doesNotMatch(stored, /0000000001/, "the ID number is never stored");
  for (const row of result.created) assert.ok(!stored.includes(`,${row.pin},`));
});

test("a bad row stops the whole import", async () => {
  const { db, call, as } = await database();
  await as("super_admin");
  const result = await call("admin_import_parents", JSON.stringify([rows[0], { ...rows[1], id_number: "12" }, { ...rows[2], grade: 11 }]));
  assert.deepEqual(result.problems, [{ row: 2, problem: "id_number" }, { row: 3, problem: "class" }]);
  assert.equal((await db.query("select 1 from private.parent_accounts")).rows.length, 0);
});

test("sign in returns only the parent's own children, and the session can be ended", async () => {
  const { call, result } = await imported();
  const signedIn = await call("parent_sign_in", "0000000001", result.created[0].pin);
  assert.equal(signedIn.status, "ok");
  assert.equal(signedIn.must_change_pin, true);
  assert.deepEqual(signedIn.children.map((c) => `${c.name} ${c.grade}${c.section}`), ["Child One 4A", "Child Two 2A"]);
  assert.equal((await call("parent_session", signedIn.token)).children.length, 2);
  await call("parent_sign_out", signedIn.token);
  assert.deepEqual(await call("parent_session", signedIn.token), { status: "expired" });
  assert.deepEqual(await call("parent_session", null), { status: "expired" });
});

test("unknown number and wrong PIN look the same; five wrong PINs lock the account", async () => {
  const { db, call, result } = await imported();
  const pin = result.created[0].pin, wrong = pin === "555555" ? "555556" : "555555";
  assert.deepEqual(await call("parent_sign_in", "0000000009", wrong), { status: "invalid" });
  for (let i = 0; i < 4; i++) assert.deepEqual(await call("parent_sign_in", "0000000001", wrong), { status: "invalid" });
  assert.deepEqual(await call("parent_sign_in", "0000000001", wrong), { status: "locked" });
  assert.deepEqual(await call("parent_sign_in", "0000000001", pin), { status: "locked" }, "the right PIN waits too");
  await db.exec("update private.parent_accounts set locked_until = now() - interval '1 second'");
  assert.equal((await call("parent_sign_in", "0000000001", pin)).status, "ok");
});

test("changing the PIN rejects easy ones and signs other devices out", async () => {
  const { call, result } = await imported();
  const pin = result.created[0].pin;
  const phone = await call("parent_sign_in", "0000000001", pin), laptop = await call("parent_sign_in", "0000000001", pin);
  for (const easy of ["111111", "123456", "654321", "12345", "abcdef"]) assert.deepEqual(await call("parent_change_pin", phone.token, easy), { status: "weak" });
  assert.deepEqual(await call("parent_change_pin", phone.token, pin), { status: /^(.)\1{5}$/.test(pin) ? "weak" : "same" });
  const next = pin === "739204" ? "739205" : "739204";
  assert.deepEqual(await call("parent_change_pin", phone.token, next), { status: "ok" });
  assert.equal((await call("parent_session", phone.token)).must_change_pin, false);
  assert.equal((await call("parent_session", laptop.token)).status, "expired");
  assert.equal((await call("parent_sign_in", "0000000001", next)).status, "ok");
});

test("expired sessions, suspended accounts and PIN resets end access", async () => {
  const { db, call, as, result } = await imported();
  const [first] = result.created;
  let session = await call("parent_sign_in", "0000000001", first.pin);
  await db.exec("update private.parent_sessions set expires_at = now()");
  assert.equal((await call("parent_session", session.token)).status, "expired");
  session = await call("parent_sign_in", "0000000001", first.pin);
  await as("super_admin");
  const pin = await call("admin_reset_parent_pin", first.parent_id);
  assert.equal((await call("parent_session", session.token)).status, "expired");
  assert.equal((await call("parent_sign_in", "0000000001", pin)).must_change_pin, true);
  await call("admin_set_parent_active", first.parent_id, false);
  assert.deepEqual(await call("parent_sign_in", "0000000001", pin), { status: "invalid" });
});

test("visitors and staff cannot read the tables or use admin functions", async () => {
  const { db, as } = await imported();
  for (const role of ["anon", "authenticated"]) {
    await db.exec(`set role ${role}`);
    for (const table of ["parent_accounts", "parent_students", "parent_sessions", "parent_key"]) await assert.rejects(db.query(`select * from private.${table}`), /permission denied/);
    await assert.rejects(db.query("select private.parent_payload(gen_random_uuid())"), /permission denied/);
    await db.exec("reset role");
  }
  await db.exec("set role anon");
  await assert.rejects(db.query("select public.admin_list_parents()"), /permission denied/);
  await db.exec("reset role");
  await as("teacher");
  await db.exec("set role authenticated");
  for (const query of ["admin_list_parents()", "admin_import_parents('[]')", "admin_reset_parent_pin(gen_random_uuid())", "admin_set_parent_active(gen_random_uuid(), false)"])
    await assert.rejects(db.query(`select public.${query}`), /Super Admin access is required/);
});
