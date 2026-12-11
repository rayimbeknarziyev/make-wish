import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const db = new PGlite({ extensions: { pgcrypto } })
await db.exec(`create role anon; create role authenticated; create schema auth;
create table auth.users(id uuid primary key, is_anonymous boolean not null default false, email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated;`)
await db.exec(`create schema storage;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text,metadata jsonb);
alter table storage.objects enable row level security;
grant usage on schema storage to authenticated;grant select,insert,update,delete on storage.objects to authenticated;`)
await db.exec(
  readFileSync('supabase/migrations/202612090001_initial.sql', 'utf8'),
)
await db.exec(readFileSync('supabase/seed.sql', 'utf8'))
for (const f of readdirSync('supabase/migrations')
  .filter((f) => f.endsWith('.sql') && !f.startsWith('202612090001'))
  .sort())
  await db.exec(readFileSync('supabase/migrations/' + f, 'utf8'))
const ids = {
  parent: '00000000-0000-0000-0000-000000000001',
  other: '00000000-0000-0000-0000-000000000002',
  child: '00000000-0000-0000-0000-000000000003',
  child2: '00000000-0000-0000-0000-000000000004',
  attacker: '00000000-0000-0000-0000-000000000005',
  upgrade: '00000000-0000-0000-0000-000000000006',
}
for (const [role, id] of Object.entries(ids))
  await db.query(
    'insert into auth.users(id,is_anonymous,email_confirmed_at) values($1,$2,now())',
    [id, !['parent', 'other'].includes(role)],
  )
async function as(user, sql, params = []) {
  return db.transaction(async (tx) => {
    await tx.exec('set local role authenticated')
    await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [
      ids[user],
    ])
    return (await tx.query(sql, params)).rows
  })
}
const one = async (user, sql, params = []) =>
  Object.values((await as(user, sql, params))[0])[0]
const results = []
async function check(name, fn) {
  try {
    await fn()
    results.push({ name, passed: true })
    console.log('PASS', name)
  } catch (e) {
    results.push({ name, passed: false, error: e.message })
    console.error('FAIL', name, e.message)
  }
}
const child = await one(
  'parent',
  "select public.create_child('Миша',(now() at time zone 'Asia/Tashkent')::date,'Asia/Tashkent')",
)
const other = await one(
  'other',
  "select public.create_child('Аня',(now() at time zone 'Asia/Tashkent')::date,'Asia/Tashkent')",
)
let code
await check('31 characters and 93 rooms seeded', async () => {
  assert.equal(
    (await db.query('select count(*)::int n from public.characters')).rows[0].n,
    31,
  )
  assert.equal(
    (await db.query('select count(*)::int n from public.character_rooms'))
      .rows[0].n,
    93,
  )
})
await check('seed is idempotent', async () => {
  await db.exec(readFileSync('supabase/seed.sql', 'utf8'))
})
await check('all tables enforce RLS', async () => {
  assert.equal(
    (
      await db.query(
        "select count(*)::int n from pg_tables where schemaname='public' and not rowsecurity",
      )
    ).rows[0].n,
    0,
  )
})
await check(
  'parent creation initializes 31 missions and settings',
  async () => {
    const s = await one('parent', 'select public.adventure_state($1)', [child])
    assert.equal(s.missions.length, 31)
    assert.equal(s.completed, 0)
    assert.equal(s.unlocked_days.length, 1)
  },
)
await check('family isolation through RPC', async () => {
  await assert.rejects(() =>
    one('other', 'select public.adventure_state($1)', [child]),
  )
})
await check('family isolation through direct SELECT', async () => {
  assert.equal(
    (
      await as(
        'other',
        'select * from public.daily_missions where child_id=$1',
        [child],
      )
    ).length,
    0,
  )
})
await check('unpaired anonymous session has no adventure', async () => {
  await assert.rejects(() => one('child', 'select public.adventure_state()'))
})
await check('child cannot create parent profiles', async () => {
  await assert.rejects(() =>
    as('child', 'insert into public.profiles(id) values(auth.uid())'),
  )
})
await check('child cannot create children', async () => {
  await assert.rejects(() =>
    one('child', "select public.create_child('bad',current_date,'UTC')"),
  )
})
await check('anonymous upgrade cannot become parent', async () => {
  await db.query('update auth.users set is_anonymous=false where id=$1', [
    ids.upgrade,
  ])
  assert.equal(await one('upgrade', 'select public.is_parent()'), false)
})
await check('invalid timezone rejected', async () => {
  await assert.rejects(() =>
    one(
      'parent',
      "select public.update_child($1,'Миша',current_date,'bad/timezone')",
      [child],
    ),
  )
})
await check('parent generates hashed one-time pairing code', async () => {
  code = await one('parent', 'select public.generate_pairing_code($1)', [child])
  assert.match(code, /^[A-F0-9]{20}$/)
  const r = await db.query('select code_hash from public.pairing_codes')
  assert.notEqual(r.rows[0].code_hash, code)
})
await check('pairing codes cannot be read directly', async () => {
  await assert.rejects(() => as('child', 'select * from public.pairing_codes'))
})
await check('parent cannot redeem a child code', async () => {
  await assert.rejects(() =>
    one('parent', 'select public.redeem_pairing_code($1)', [code]),
  )
})
await check('anonymous child pairs to exactly one profile', async () => {
  assert.equal(
    await one('child', 'select public.redeem_pairing_code($1)', [code]),
    child,
  )
})
await check('pairing code cannot be reused', async () => {
  assert.equal(
    await one('child2', 'select public.redeem_pairing_code($1)', [code]),
    null,
  )
})
await check('child sees only unlocked mission content', async () => {
  const s = await one('child', 'select public.adventure_state()')
  assert.equal(s.missions.length, 1)
  assert.equal(s.missions[0].day, 1)
})
await check('future missions cannot be queried directly', async () => {
  assert.equal(
    (await as('child', 'select * from public.daily_missions where day=31'))
      .length,
    0,
  )
})
await check('default stories cannot be queried', async () => {
  await assert.rejects(() =>
    as('child', 'select * from public.character_templates'),
  )
})
await check('child cannot approve a mission', async () => {
  await assert.rejects(() =>
    one('child', 'select public.approve_mission($1,1)', [child]),
  )
})
await check('child cannot edit mission content', async () => {
  await assert.rejects(() =>
    as(
      'child',
      "update public.daily_missions set mission_text='bad' where child_id=$1",
      [child],
    ),
  )
})
await check('child cannot modify dates', async () => {
  await assert.rejects(() =>
    as(
      'child',
      'update public.children set adventure_start_date=current_date-30 where id=$1',
      [child],
    ),
  )
})
await check('child cannot manually unlock a day', async () => {
  await assert.rejects(() =>
    one('child', 'select public.unlock_day($1,31)', [child]),
  )
})
await check('future submission rejected by database clock', async () => {
  await assert.rejects(() =>
    one('child', 'select public.submit_mission($1,31)', [child]),
  )
})
await check('child submits unlocked mission', async () => {
  await one('child', 'select public.submit_mission($1,1)', [child])
  const s = await one('child', 'select public.adventure_state()')
  assert.equal(s.missions[0].status, 'pending')
})
await check('parent approves and awards derived star', async () => {
  await one('parent', 'select public.approve_mission($1,1)', [child])
  assert.equal(
    (await one('child', 'select public.adventure_state()')).completed,
    1,
  )
})
let event = (await one('child', 'select public.adventure_state()')).missions[0]
  .completion_event_id
await check('duplicate approvals retain one star and event', async () => {
  await one('parent', 'select public.approve_mission($1,1)', [child])
  const s = await one('child', 'select public.adventure_state()')
  assert.equal(s.completed, 1)
  assert.equal(s.missions[0].completion_event_id, event)
})
await check('locked parent approval rejected', async () => {
  await assert.rejects(() =>
    one('parent', 'select public.approve_mission($1,31)', [child]),
  )
})
await check('manual unlock validated for ownership', async () => {
  await assert.rejects(() =>
    one('other', 'select public.unlock_day($1,2)', [child]),
  )
  await one('parent', 'select public.unlock_day($1,2)', [child])
  assert.equal(
    (await one('child', 'select public.adventure_state()')).missions.length,
    2,
  )
})
await check('direct approval without child submission', async () => {
  await one('parent', 'select public.approve_mission($1,2)', [child])
  assert.equal(
    (await one('child', 'select public.adventure_state()')).completed,
    2,
  )
})
await check(
  'approval reversal removes star and approval metadata',
  async () => {
    await one('parent', 'select public.reverse_approval($1,1)', [child])
    const s = await one('child', 'select public.adventure_state()')
    assert.equal(s.completed, 1)
    assert.equal(s.missions[0].completion_event_id, null)
  },
)
await check('reapproval issues a new celebration event', async () => {
  await one('parent', 'select public.approve_mission($1,1)', [child])
  assert.notEqual(
    (await one('child', 'select public.adventure_state()')).missions[0]
      .completion_event_id,
    event,
  )
})
await check('expired pairing code rejected', async () => {
  const expired = await one(
    'other',
    'select public.generate_pairing_code($1)',
    [other],
  )
  await db.exec(
    "update public.pairing_codes set expires_at=now()-interval '1 second' where consumed_at is null",
  )
  assert.equal(
    await one('child2', 'select public.redeem_pairing_code($1)', [expired]),
    null,
  )
})
await check('pairing failures persist and throttle', async () => {
  for (let i = 0; i < 8; i++)
    await one(
      'attacker',
      "select public.redeem_pairing_code('00000000000000000000')",
    )
  const n = (
    await db.query(
      'select count(*)::int n from public.pairing_attempts where auth_user_id=$1',
      [ids.attacker],
    )
  ).rows[0].n
  assert.equal(n, 6)
})
await check('parent can edit dialogue and three rooms', async () => {
  await one(
    'parent',
    "select public.edit_mission($1,1,'Новое дело','Привет','Спасибо',array['Раз','Два','Три'],array['Свет','Цвет','Тепло'])",
    [child],
  )
  const s = await one('child', 'select public.adventure_state()')
  assert.equal(s.missions[0].mission_text, 'Новое дело')
  assert.deepEqual(s.missions[0].room_titles, ['Раз', 'Два', 'Три'])
})
await check('progress reset only affects selected child', async () => {
  await one('parent', 'select public.reset_progress($1)', [child])
  assert.equal(
    (await one('child', 'select public.adventure_state()')).completed,
    0,
  )
  assert.deepEqual(
    (await one('child', 'select public.adventure_state()')).unlocked_days,
    [1],
  )
  assert.equal(
    (await one('other', 'select public.adventure_state($1)', [other])).missions
      .length,
    31,
  )
})
await check(
  'multiple same-day overrides are immediate, idempotent and reward-safe',
  async () => {
    const before = await one('child', 'select public.adventure_state()')
    await one('child', 'select public.submit_mission($1,1)', [child])
    await one('parent', 'select public.approve_mission($1,1)', [child])
    for (const day of [2, 3, 4]) {
      await one('parent', 'select public.unlock_day($1,$2)', [child, day])
      const first = (
        await db.query(
          'select updated_at from public.daily_missions where child_id=$1 and day=$2',
          [child, day],
        )
      ).rows[0].updated_at
      await one('parent', 'select public.unlock_day($1,$2)', [child, day])
      const duplicate = (
        await db.query(
          'select updated_at from public.daily_missions where child_id=$1 and day=$2',
          [child, day],
        )
      ).rows[0].updated_at
      assert.equal(String(duplicate), String(first))
      const s = await one('child', 'select public.adventure_state()')
      assert.equal(s.current_day, before.current_day)
      assert.equal(
        s.completed,
        day - 1,
        'unlock itself must not complete or award a star',
      )
      assert.ok(s.unlocked_days.includes(day))
      assert.equal(s.missions.find((m) => m.day === day).manual_unlock, true)
      await one('child', 'select public.submit_mission($1,$2)', [child, day])
      await one('parent', 'select public.approve_mission($1,$2)', [child, day])
    }
    const after = await one('child', 'select public.adventure_state()')
    assert.deepEqual(after.unlocked_days, [1, 2, 3, 4])
    assert.equal(after.completed, 4)
    assert.equal(
      new Set(after.missions.map((m) => m.completion_event_id)).size,
      4,
    )
    assert.ok(after.next_unlock_at, 'normal calendar must continue')
    await assert.rejects(() =>
      one('child', 'select public.submit_mission($1,5)', [child]),
    )
    for (const invalid of [0, 32, null])
      await assert.rejects(() =>
        one('parent', 'select public.unlock_day($1,$2)', [child, invalid]),
      )
    await one('parent', 'select public.reset_progress($1)', [child])
    assert.deepEqual(
      (await one('child', 'select public.adventure_state()')).unlocked_days,
      [1],
    )
  },
)
await check(
  'paired device revocation removes RPC and table access',
  async () => {
    const d = (
      await as('parent', 'select * from public.list_devices($1)', [child])
    )[0]
    await one('parent', 'select public.revoke_device($1)', [d.id])
    await assert.rejects(() => one('child', 'select public.adventure_state()'))
    assert.equal(
      (await as('child', 'select * from public.mission_progress')).length,
      0,
    )
  },
)
await check(
  'untrusted approval metadata cannot be written directly',
  async () => {
    await assert.rejects(() =>
      as(
        'parent',
        "update public.mission_progress set status='completed' where child_id=$1",
        [child],
      ),
    )
  },
)
await check('trigger helpers are not executable by clients', async () => {
  for (const name of [
    'require_owner(uuid)',
    'register_parent()',
    'touch_updated_at()',
  ]) {
    const r = await db.query(
      "select has_function_privilege('authenticated',$1,'execute') ok",
      ['public.' + name],
    )
    assert.equal(r.rows[0].ok, false)
  }
})
// Cinematics must never become an alternate route to completion or rewards.
const storyChild = await one(
  'parent',
  "select public.create_child('?????',current_date-40,'Asia/Tashkent')",
)
const storyOther = await one(
  'parent',
  "select public.create_child('?????',current_date-40,'Asia/Tashkent')",
)
await check(
  'story: independent persisted intro state and authorized access',
  async () => {
    assert.equal(
      (await one('parent', 'select public.story_state($1)', [storyChild]))
        .intro_seen,
      false,
    )
    await one('parent', "select public.mark_story_seen($1,'intro')", [
      storyChild,
    ])
    assert.equal(
      (await one('parent', 'select public.story_state($1)', [storyChild]))
        .intro_seen,
      true,
    )
    assert.equal(
      (await one('parent', 'select public.story_state($1)', [storyOther]))
        .intro_seen,
      false,
    )
    await assert.rejects(() =>
      one('other', 'select public.story_state($1)', [storyChild]),
    )
    await assert.rejects(() =>
      one('other', "select public.mark_story_seen($1,'intro')", [storyChild]),
    )
    await assert.rejects(() =>
      as(
        'parent',
        "update public.child_story_views set finale_seen_signature='fake' where child_id=$1",
        [storyChild],
      ),
    )
  },
)
await check(
  'story: day 31 calendar and 30 approvals cannot trigger finale',
  async () => {
    await assert.rejects(() =>
      one('parent', "select public.mark_story_seen($1,'finale')", [storyChild]),
    )
    for (let day = 1; day <= 30; day++)
      await one('parent', 'select public.approve_mission($1,$2)', [
        storyChild,
        day,
      ])
    assert.equal(
      (await one('parent', 'select public.story_state($1)', [storyChild]))
        .complete,
      false,
    )
    await assert.rejects(() =>
      one('parent', "select public.mark_story_seen($1,'finale')", [storyChild]),
    )
  },
)
await check(
  'story: 31 approvals unlock finale; views and repeated marking grant no rewards',
  async () => {
    await one('parent', 'select public.approve_mission($1,31)', [storyChild])
    const state = await one('parent', 'select public.story_state($1)', [
      storyChild,
    ])
    assert.equal(state.complete, true)
    assert.equal(state.deeds, 31)
    assert.equal(state.rooms, 93)
    assert.equal(state.stars, 31)
    const before = await one('parent', 'select public.shop_state($1)', [
      storyChild,
    ])
    for (let i = 0; i < 3; i++)
      await one('parent', "select public.mark_story_seen($1,'finale')", [
        storyChild,
      ])
    assert.equal(
      (await one('parent', 'select public.story_state($1)', [storyChild]))
        .finale_seen,
      true,
    )
    const after = await one('parent', 'select public.shop_state($1)', [
      storyChild,
    ])
    assert.deepEqual(after.wallet, before.wallet)
    assert.deepEqual(after.transactions, before.transactions)
  },
)
await check(
  'story: reversed and reapproved adventure has a new finale signature',
  async () => {
    const before = await one('parent', 'select public.story_state($1)', [
      storyChild,
    ])
    await one('parent', 'select public.reverse_approval($1,31)', [storyChild])
    assert.equal(
      (await one('parent', 'select public.story_state($1)', [storyChild]))
        .complete,
      false,
    )
    await one('parent', 'select public.approve_mission($1,31)', [storyChild])
    const after = await one('parent', 'select public.story_state($1)', [
      storyChild,
    ])
    assert.notEqual(after.completion_signature, before.completion_signature)
    assert.equal(after.finale_seen, false)
  },
)
mkdirSync('artifacts', { recursive: true })
writeFileSync(
  'artifacts/database-tests.json',
  JSON.stringify(
    {
      engine:
        'PGlite PostgreSQL; simulated Supabase auth schema; no live Auth or Realtime',
      results,
    },
    null,
    2,
  ),
)
await db.close()
console.log(
  `${results.filter((r) => r.passed).length}/${results.length} database checks passed`,
)
if (results.some((r) => !r.passed)) process.exitCode = 1
