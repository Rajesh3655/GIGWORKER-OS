import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { test } from 'node:test'
import { PGlite } from '@electric-sql/pglite'

const a = '10000000-0000-4000-8000-000000000001'
const b = '10000000-0000-4000-8000-000000000002'
const p = '10000000-0000-4000-8000-000000000003'

test('PostgreSQL applies migration, isolates records, invalidates reviews, and imports atomically', async () => {
  const pg = new PGlite()
  try {
    await pg.exec(`
      create role anon;
      create role authenticated;
      create schema auth;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as
        $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      create schema storage;
      create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
      create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text);
      create function storage.foldername(text) returns text[] language sql immutable as $$ select string_to_array($1, '/') $$;
      alter table storage.objects enable row level security;
      grant usage on schema auth, storage to anon, authenticated;
      grant select, insert, delete on storage.objects to authenticated;
      insert into auth.users(id) values ('${a}'), ('${b}');
    `)
    for (const migration of (await readdir('supabase/migrations')).sort()) {
      await pg.exec(await readFile('supabase/migrations/' + migration, 'utf8'))
    }
    await pg.exec(`
      set role authenticated;
      set request.jwt.claim.sub = '${a}';
      select public.complete_onboarding(
        '{"full_name":"Test Rider","city":"Bengaluru","locale":"en","vehicle":"Scooter"}',
        '[{"provider":"swiggy","name":"Swiggy"}]', 'swiggy');
      insert into platforms (id, provider, name) values ('${p}', 'zomato', 'Zomato');
      select public.set_primary('${p}');
      insert into expenses (work_date, amount, category, payment) values ('2024-02-29', 35, 'Petrol', 'Cash');
      insert into day_reviews (work_date) values ('2024-02-29');
      update expenses set amount = 50;
    `)
    assert.equal((await pg.query('select * from day_reviews')).rows.length, 0)
    assert.equal((await pg.query('select * from platforms where is_primary')).rows.length, 1)
    await assert.rejects(pg.exec(`insert into expenses (work_date, amount, category, payment) values ('2200-01-01', 25, 'Petrol', 'Cash')`))
    await assert.rejects(pg.exec(`insert into expenses (work_date, amount, category, payment, receipt_path)
      values ('2024-01-30', 25, 'Petrol', 'Cash', '${b}/receipt.jpg')`))
    const input = JSON.stringify({ work_date: '2024-02-29', base: 500, incentives: 0, bonuses: 0, tips: 0, other: 0, deductions: 0, minutes: 0, deliveries: 0, notes: '' })
    const imported = await pg.query('select public.import_earnings($1,$2,$3) as result', [p, 'test.csv', `[${input},${input}]`])
    assert.deepEqual(imported.rows, [{ result: { imported: 1, duplicates: 1 } }])
    const repeated = await pg.query('select public.import_earnings($1,$2,$3) as result', [p, 'test.csv', `[${input}]`])
    assert.deepEqual(repeated.rows, [{ result: { imported: 0, duplicates: 1 } }])
    await assert.rejects(pg.query('select public.import_earnings($1,$2,$3)', [p, 'bad.csv', `[${input},{"work_date":"2024-02-30"}]`]))
    assert.equal((await pg.query('select * from imports')).rows.length, 2)
    await pg.exec(`insert into storage.objects(bucket_id, name) values ('receipts', '${a}/1a.jpg');`)
    await assert.rejects(pg.exec(`insert into storage.objects(bucket_id, name) values ('receipts', '${a}/nested/1b.jpg')`))
    await pg.exec(`select public.reserve_assistant_request();`)
    await assert.rejects(pg.exec('select public.reserve_assistant_request()'))
    await pg.exec(`set request.jwt.claim.sub = '${b}'`)
    for (const table of ['profiles', 'platforms', 'expenses', 'earnings', 'day_reviews', 'imports', 'storage.objects']) {
      assert.equal((await pg.query(`select * from ${table}`)).rows.length, 0)
    }
    await assert.rejects(pg.exec(`insert into expenses (user_id, work_date, amount, category, payment) values ('${a}', '2024-02-29', 25, 'Petrol', 'Cash')`), /row-level security/)
    await assert.rejects(pg.exec(`insert into earnings (platform_id, work_date) values ('${p}', '2024-02-29')`), /foreign key/)
    await assert.rejects(pg.exec(`insert into storage.objects(bucket_id, name) values ('receipts', '${a}/1b.jpg')`))
    await pg.exec('set role anon')
    await assert.rejects(pg.exec('select * from earnings'), /permission denied/)
    await pg.exec(`reset role; delete from auth.users where id = '${a}'`)
    assert.equal((await pg.query('select * from earnings')).rows.length, 0)
  } finally { await pg.close() }
})
