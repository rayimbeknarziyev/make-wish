import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const db = new PGlite({ extensions: { pgcrypto } })
await db.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key,is_anonymous boolean not null default false,email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;
create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text,metadata jsonb);alter table storage.objects enable row level security;
grant usage on schema storage to authenticated;grant select,insert,update,delete on storage.objects to authenticated;`)
const migrations = readdirSync('supabase/migrations')
  .filter((f) => f.endsWith('.sql'))
  .sort()
await db.exec(readFileSync('supabase/migrations/' + migrations[0], 'utf8'))
await db.exec(readFileSync('supabase/seed.sql', 'utf8'))
const ids = {
  parent: '10000000-0000-0000-0000-000000000001',
  other: '10000000-0000-0000-0000-000000000002',
  child: '10000000-0000-0000-0000-000000000003',
  second: '10000000-0000-0000-0000-000000000004',
}
for (const [name, id] of Object.entries(ids))
  await db.query(
    'insert into auth.users(id,is_anonymous,email_confirmed_at) values($1,$2,now())',
    [id, ['child', 'second'].includes(name)],
  )
async function as(user, sql, args = []) {
  return db.transaction(async (tx) => {
    await tx.exec('set local role authenticated')
    await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [
      ids[user],
    ])
    return (await tx.query(sql, args)).rows
  })
}
const one = async (user, sql, args = []) =>
  Object.values((await as(user, sql, args))[0])[0]
const child = await one(
  'parent',
  "select public.create_child('Первый',current_date,'UTC')",
)
await one('parent', 'select public.approve_mission($1,1)', [child])
for (const file of migrations.slice(1))
  await db.exec(readFileSync('supabase/migrations/' + file, 'utf8'))
const other = await one(
  'other',
  "select public.create_child('Другой',current_date,'UTC')",
)
for (const [user, childId, owner] of [
  ['child', child, 'parent'],
  ['second', other, 'other'],
]) {
  const code = await one(owner, 'select public.generate_pairing_code($1)', [
    childId,
  ])
  await one(user, 'select public.redeem_pairing_code($1)', [code])
}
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
const state = () => one('child', 'select public.shop_state()')
const settings = (reward = 50) => ({
  reward_per_room: reward,
  shop_enabled: true,
  shop_available_from: null,
  delivery_occasion: 'Семейный праздник',
  holiday_date: '2026-12-31',
  candy_sound: true,
  celebrations: true,
  overrides: [],
})
const giftData = (price = 100, status = 'active', extra = {}) => ({
  name: 'Семейная игра',
  description: 'Вместе за столом',
  image_path: null,
  candy_price: price,
  available_quantity: 2,
  allow_multiple_redemptions: false,
  status,
  available_from: null,
  available_until: null,
  delivery_occasion: 'Семейный праздник',
  parent_committed: true,
  ...extra,
})
const saveGift = (data) =>
  one('parent', 'select public.save_gift($1,$2::jsonb)', [
    child,
    JSON.stringify(data),
  ])
const request = (id) =>
  one('child', 'select public.redeem_gift($1,$2,$3,gen_random_uuid())', [
    child,
    id,
    100,
  ])
let gift, redemption, snapshot
await check('existing completed mission backfilled exactly once', async () => {
  assert.equal((await state()).wallet.balance, 150)
  assert.equal(
    (await state()).transactions[0].transaction_type,
    'migration_reward',
  )
  assert.equal(
    (await db.query('select public.backfill_candy_rewards() n')).rows[0].n,
    0,
  )
  assert.equal((await state()).wallet.balance, 150)
})
await check(
  'default room reward is 50 and future excludes completed',
  async () => {
    const s = await state()
    assert.equal(s.wallet.reward_per_room, 50)
    assert.equal(s.wallet.daily_reward, 150)
    assert.equal(s.wallet.future.length, 30)
    assert.equal(
      s.wallet.balance + s.wallet.future.reduce((sum, r) => sum + r.amount, 0),
      4650,
    )
  },
)
await check('child cannot modify rewards or ledger', async () => {
  await assert.rejects(() =>
    as(
      'child',
      'update public.candy_reward_settings set reward_per_room=900 where child_id=$1',
      [child],
    ),
  )
  await assert.rejects(() =>
    as(
      'child',
      "insert into public.candy_transactions(child_id,transaction_type,signed_amount,idempotency_key,description) values($1,'mission_reward',900,'fake','fake')",
      [child],
    ),
  )
})
await check('child cannot call historical reward backfill', async () => {
  await assert.rejects(() =>
    one('child', 'select public.backfill_candy_rewards()'),
  )
})
await check('parent configures shop without rewriting history', async () => {
  await one('parent', 'select public.save_reward_settings($1,$2::jsonb)', [
    child,
    JSON.stringify(settings()),
  ])
  assert.equal((await state()).wallet.balance, 150)
})
await check('draft gifts hidden from children', async () => {
  const id = await saveGift(giftData(999999, 'draft'))
  assert.equal(
    (await as('child', 'select * from public.gifts where id=$1', [id])).length,
    0,
  )
})
await check('unattainable active gift blocked, draft allowed', async () => {
  await assert.rejects(() => saveGift(giftData(100000)))
  assert.ok(await saveGift(giftData(100000, 'draft')))
})
await check('zero negative and unsafe gift prices rejected', async () => {
  for (const n of [0, -1, 100000001])
    await assert.rejects(() => saveGift(giftData(n, 'draft')))
})
await check('parent commitment required for publication', async () => {
  await assert.rejects(() =>
    saveGift(giftData(100, 'active', { parent_committed: false })),
  )
})
await check(
  'publishes individually attainable gifts even combined excess',
  async () => {
    await saveGift(giftData(3000))
    await saveGift(giftData(3000))
    gift = await saveGift(giftData())
    assert.ok(gift)
  },
)
await check('child cannot create or reprice gifts', async () => {
  await assert.rejects(() => saveGift.call(null, giftData(-1)))
  await assert.rejects(() =>
    as('child', 'update public.gifts set candy_price=1 where id=$1', [gift]),
  )
  await assert.rejects(() =>
    one('child', 'select public.save_gift($1,$2::jsonb)', [
      child,
      JSON.stringify(giftData()),
    ]),
  )
})
await check('cross-family shop access denied', async () => {
  await assert.rejects(() =>
    one('second', 'select public.shop_state($1)', [child]),
  )
  assert.equal(
    (
      await as('second', 'select * from public.gifts where child_id=$1', [
        child,
      ])
    ).length,
    0,
  )
})
await check('favorite does not reserve or deduct candies', async () => {
  await one('child', 'select public.favorite_gift($1,$2)', [child, gift])
  assert.equal((await state()).favorite, gift)
  assert.equal((await state()).wallet.balance, 150)
})
await check(
  'price change requires reconfirmation without spending',
  async () => {
    const r = await one(
      'child',
      'select public.redeem_gift($1,$2,99,gen_random_uuid())',
      [child, gift],
    )
    assert.equal(r.code, 'PRICE_CHANGED')
    assert.equal(r.price, 100)
    assert.equal((await state()).wallet.balance, 150)
  },
)
await check(
  'atomic redemption deducts candies and preserves stars',
  async () => {
    const r = await request(gift)
    redemption = r.redemption
    assert.equal(r.balance, 50)
    assert.equal((await state()).wallet.completed, 1)
    assert.equal((await state()).redemptions.length, 1)
    snapshot = redemption.gift_name_snapshot
  },
)
await check(
  'same idempotency key returns same receipt without spending',
  async () => {
    const r = await one('child', 'select public.redeem_gift($1,$2,100,$3)', [
      child,
      gift,
      redemption.redemption_request_id,
    ])
    assert.equal(r.redemption.id, redemption.id)
    assert.equal((await state()).wallet.balance, 50)
  },
)
await check(
  'unique gift cannot be purchased twice across requests',
  async () => {
    await assert.rejects(() => request(gift))
    assert.equal((await state()).wallet.balance, 50)
  },
)
await check('insufficient balance rejected', async () => {
  const id = await saveGift(giftData(100))
  await assert.rejects(() => request(id))
})
await check('stock reduced exactly once', async () => {
  const r = await as(
    'parent',
    'select available_quantity from public.gifts where id=$1',
    [gift],
  )
  assert.equal(r[0].available_quantity, 1)
})
await check(
  'parent notified and private notes never child readable',
  async () => {
    await one(
      'parent',
      "select public.set_gift_fulfillment($1,'wrapped','PRIVATE_STORE_AND_RECEIPT')",
      [redemption.id],
    )
    const s = await state()
    assert.equal(s.fulfillment.length, 0)
    assert.equal(s.notifications.length, 0)
    assert.ok(!JSON.stringify(s).includes('PRIVATE_STORE'))
    assert.equal(
      (await as('child', 'select * from public.gift_fulfillment')).length,
      0,
    )
    const p = await one('parent', 'select public.shop_state($1)', [child])
    assert.ok(
      p.notifications.some((n) => n.notification_type === 'gift_selected'),
    )
  },
)
await check('another parent cannot access order preparation', async () => {
  await assert.rejects(() =>
    one('other', "select public.set_gift_fulfillment($1,'delivered','bad')", [
      redemption.id,
    ]),
  )
  assert.equal(
    (await as('other', 'select * from public.gift_fulfillment')).length,
    0,
  )
})
await check(
  'spent reward reversal blocked without cancelling a gift',
  async () => {
    await assert.rejects(() =>
      one('parent', 'select public.reverse_approval($1,1)', [child]),
    )
    assert.equal((await state()).wallet.balance, 50)
  },
)
await check('reset blocked while gifts remain selected', async () => {
  await assert.rejects(() =>
    one('parent', 'select public.reset_progress($1)', [child]),
  )
})
await check('historical gift snapshots survive catalog edits', async () => {
  await one('parent', 'select public.save_gift($1,$2::jsonb,$3)', [
    child,
    JSON.stringify(giftData(120, 'hidden', { name: 'Новое название' })),
    gift,
  ])
  assert.equal((await state()).redemptions[0].gift_name_snapshot, snapshot)
  assert.equal((await state()).redemptions[0].candy_price_paid, 100)
})
await check('cancellation refunds once and restores one stock', async () => {
  await one('parent', 'select public.cancel_gift_redemption($1)', [
    redemption.id,
  ])
  assert.equal((await state()).wallet.balance, 150)
  await one('parent', 'select public.cancel_gift_redemption($1)', [
    redemption.id,
  ])
  assert.equal((await state()).wallet.balance, 150)
  assert.equal(
    (
      await as(
        'parent',
        'select available_quantity from public.gifts where id=$1',
        [gift],
      )
    )[0].available_quantity,
    3,
  )
})
await check(
  'reversal writes compensation, does not delete ledger',
  async () => {
    await one('parent', 'select public.reverse_approval($1,1)', [child])
    assert.equal((await state()).wallet.balance, 0)
    assert.ok(
      (await state()).transactions.some(
        (t) => t.transaction_type === 'reward_reversal',
      ),
    )
  },
)
await check('new future rate applies once to reapproval', async () => {
  await one('parent', 'select public.save_reward_settings($1,$2::jsonb)', [
    child,
    JSON.stringify(settings(75)),
  ])
  await one('parent', 'select public.approve_mission($1,1)', [child])
  await one('parent', 'select public.approve_mission($1,1)', [child])
  assert.equal((await state()).wallet.balance, 225)
  assert.equal(
    (await state()).transactions.filter(
      (t) => t.transaction_type === 'mission_reward',
    ).length,
    1,
  )
})
await check(
  'individual future rewards and zero rewards supported',
  async () => {
    await one('parent', 'select public.save_reward_settings($1,$2::jsonb)', [
      child,
      JSON.stringify({
        ...settings(0),
        overrides: [{ day: 2, reward_per_room: 20 }],
      }),
    ])
    const s = await state()
    assert.equal(s.wallet.balance, 225)
    assert.equal(s.wallet.future.find((r) => r.day === 2).amount, 60)
    assert.equal(s.wallet.future.find((r) => r.day === 3).amount, 0)
  },
)
await check(
  'competing redemptions cannot overspend or overdraw stock',
  async () => {
    const id = await saveGift(
      giftData(200, 'active', {
        available_quantity: 1,
        allow_multiple_redemptions: true,
      }),
    )
    const result = await Promise.allSettled([
      one('child', 'select public.redeem_gift($1,$2,200,gen_random_uuid())', [
        child,
        id,
      ]),
      one('child', 'select public.redeem_gift($1,$2,200,gen_random_uuid())', [
        child,
        id,
      ]),
    ])
    assert.equal(result.filter((r) => r.status === 'fulfilled').length, 1)
    assert.equal((await state()).wallet.balance, 25)
  },
)
await check('delivered gifts cannot be refunded or auto-reset', async () => {
  const r = (await state()).redemptions.find((r) => !r.cancelled_at)
  await one(
    'parent',
    "select public.set_gift_fulfillment($1,'delivered','ready')",
    [r.id],
  )
  await assert.rejects(() =>
    one('parent', 'select public.cancel_gift_redemption($1)', [r.id]),
  )
  await assert.rejects(() =>
    one('parent', 'select public.reset_progress($1)', [child]),
  )
  assert.equal(
    (await state()).redemptions.find((v) => v.id === r.id).public_status,
    'received',
  )
})
await check('private image upload only into owned child folder', async () => {
  const path =
    ids.parent + '/' + child + '/20000000-0000-0000-0000-000000000001.webp'
  await as(
    'parent',
    "insert into storage.objects(bucket_id,name) values('gift-images',$1)",
    [path],
  )
  await assert.rejects(() =>
    as(
      'child',
      "insert into storage.objects(bucket_id,name) values('gift-images',$1)",
      [path.replace('000001.webp', '000002.webp')],
    ),
  )
  await assert.rejects(() =>
    as(
      'other',
      "insert into storage.objects(bucket_id,name) values('gift-images',$1)",
      [path.replace('000001.webp', '000003.webp')],
    ),
  )
})
await check(
  'unreferenced private images inaccessible to children',
  async () => {
    assert.equal(
      (
        await as(
          'child',
          "select * from storage.objects where bucket_id='gift-images'",
        )
      ).length,
      0,
    )
    assert.equal(
      (
        await as(
          'other',
          "select * from storage.objects where bucket_id='gift-images'",
        )
      ).length,
      0,
    )
  },
)
await check('expired active gift cannot be published', async () => {
  await assert.rejects(
    () => saveGift(giftData(1, 'active', { available_until: '2000-01-01' })),
    /GIFT_AVAILABILITY_ENDED/,
  )
})
await check('publication rejects missing storage object', async () => {
  await assert.rejects(
    () =>
      saveGift(
        giftData(1, 'active', {
          image_path: `${ids.parent}/${child}/20000000-0000-0000-0000-000000000099.webp`,
        }),
      ),
    /GIFT_IMAGE_NOT_UPLOADED/,
  )
})
await check(
  'published private image is child-readable and cannot be deleted while referenced',
  async () => {
    const path = `${ids.parent}/${child}/20000000-0000-0000-0000-000000000001.webp`
    const id = await saveGift(giftData(1, 'active', { image_path: path }))
    assert.equal(
      (
        await as(
          'child',
          "select * from storage.objects where bucket_id='gift-images' and name=$1",
          [path],
        )
      ).length,
      1,
    )
    assert.equal(
      (
        await as(
          'parent',
          "delete from storage.objects where bucket_id='gift-images' and name=$1 returning name",
          [path],
        )
      ).length,
      0,
    )
    await one('parent', 'select public.save_gift($1,$2::jsonb,$3)', [
      child,
      JSON.stringify(giftData(1, 'hidden', { image_path: path })),
      id,
    ])
    assert.equal(
      (
        await as(
          'child',
          "select * from storage.objects where bucket_id='gift-images' and name=$1",
          [path],
        )
      ).length,
      0,
    )
  },
)
await check('revoked child cannot read economy or redeem', async () => {
  const device = (
    await as('parent', 'select * from public.list_devices($1)', [child])
  )[0]
  await one('parent', 'select public.revoke_device($1)', [device.id])
  await assert.rejects(() => state())
  await assert.rejects(() => request(gift))
  assert.equal(
    (await as('child', 'select * from public.candy_transactions')).length,
    0,
  )
})
await check(
  'ledger equals exact sum of immutable transaction history',
  async () => {
    const rows = await as(
      'parent',
      'select sum(signed_amount)::int as balance from public.candy_transactions where child_id=$1',
      [child],
    )
    assert.equal(rows[0].balance, 25)
    await assert.rejects(() =>
      as(
        'parent',
        'update public.candy_transactions set signed_amount=999 where child_id=$1',
        [child],
      ),
    )
  },
)
mkdirSync('artifacts', { recursive: true })
writeFileSync(
  'artifacts/economy-tests.json',
  JSON.stringify(
    {
      engine: 'PostgreSQL/PGlite; simulated Auth and Storage schemas',
      results,
    },
    null,
    2,
  ),
)
await db.close()
console.log(
  `${results.filter((r) => r.passed).length}/${results.length} economy checks passed`,
)
if (results.some((r) => !r.passed)) process.exitCode = 1
