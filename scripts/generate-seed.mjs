import { readFileSync, writeFileSync } from 'node:fs'
const catalog = JSON.parse(
  readFileSync('scripts/character-catalog.json', 'utf8'),
)
const defaults = JSON.parse(readFileSync('scripts/story-defaults.json', 'utf8'))
const q = (s) => "'" + String(s).replaceAll("'", "''") + "'"
let sql =
  '-- Idempotent catalog seed. Never overwrites parent customizations.\n'
for (const c of catalog) {
  sql += `insert into public.characters(day,slug,name,description,image_path,primary_color,secondary_color,particle_type) values(${c.day},${[c.slug, c.name, c.description, c.portrait, c.primary, c.secondary, c.particle].map(q).join(',')}) on conflict(day) do update set name=excluded.name,description=excluded.description,image_path=excluded.image_path;\n`
  const d = defaults.find((d) => d.day === c.day)
  sql += `insert into public.character_templates(day,introduction,default_mission,default_thank_you) values(${c.day},${[d.introduction, d.mission, d.thanks].map(q).join(',')}) on conflict(day) do nothing;\n`
  for (let n = 1; n <= 3; n++)
    sql += `insert into public.character_rooms(day,room_number,image_path,title) values(${c.day},${n},${q(`/assets/rooms/${String(c.day).padStart(2, '0')}/room-${n}.webp`)},${q(['Гостиная чудес', 'Мастерская волшебства', 'Комната добрых снов'][n - 1])}) on conflict(day,room_number) do nothing;\n`
}
writeFileSync('supabase/seed.sql', sql)
import { readdirSync } from 'node:fs'
const migrations = readdirSync('supabase/migrations')
  .filter((f) => f.endsWith('.sql'))
  .sort()
writeFileSync(
  'supabase/setup.sql',
  'begin;\n' +
    readFileSync('supabase/migrations/' + migrations[0], 'utf8') +
    '\n' +
    sql +
    '\n' +
    migrations
      .slice(1)
      .map((f) => readFileSync('supabase/migrations/' + f, 'utf8'))
      .join('\n') +
    '\ncommit;\n',
)
