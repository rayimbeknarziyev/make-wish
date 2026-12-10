import { readFileSync, writeFileSync } from 'node:fs'
const rooms = JSON.parse(readFileSync('docs/room-assignments.json', 'utf8'))
if (
  rooms.length !== 93 ||
  new Set(rooms.map((r) => `${r.day}:${r.number}`)).size !== 93
)
  throw new Error('Invalid verified manifest')
const q = (s) => "'" + String(s).replaceAll("'", "''") + "'"
let sql = `-- Verified against all 24 native-resolution printed source footers. Adds provenance; preserves family customizations.
alter table public.character_rooms add column source_filename text, add column crop_position text, add column crop_box jsonb, add column original_label text, add column assignment_verified boolean not null default false;
`
for (const r of rooms)
  sql += `update public.character_rooms set image_path=${q(r.output)}, source_filename=${q(r.source_filename)},crop_position=${q(r.position)},crop_box=${q(JSON.stringify(r.box))}::jsonb,original_label=${q(r.original_label)},assignment_verified=true where day=${r.day} and room_number=${r.number};\n`
sql +=
  'create unique index character_rooms_source_position_idx on public.character_rooms(source_filename,crop_position);\n'
writeFileSync(
  'supabase/migrations/202612090002_verified_room_provenance.sql',
  sql,
)
