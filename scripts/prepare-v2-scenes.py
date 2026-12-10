"""Artwork-audited 2.5D configuration. No invented room geometry or duplicate image depth layers."""
import json
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent
titles=[
['Гостиная чудес','Комната звёздных снов','Звёздная обсерватория'],
['Облачная гостиная','Уголок мягких объятий','Кухня пушистых облаков'],
['Гостиная звонких мелодий','Зал волшебных колокольчиков','Мастерская серебряного звона'],
['Мшистая лесная гостиная','Зал цветочного фонаря','Грибная оранжерея'],
['Гостиная водяных бликов','Жемчужный фонтан','Зал водяного органа'],
['Солнечная гостиная','Мастерская световых призм','Лаборатория солнечного луча'],
['Гостиная лёгких перьев','Ателье звёздных одеял','Ткацкая мастерская крыльев'],
['Гостиная утренней росы','Купель в зелёном листочке','Лаборатория капелек'],
['Шёлковая гостиная','Зал танцующих лент','Мастерская нежного шёлка'],
['Каменная гостиная','Уголок цветущих кристаллов','Мастерская драгоценных камней'],
['Снежная гостиная','Мастерская зимних пейзажей','Студия снежных скульптур'],
['Гостиная кристального эха','Зал волшебного граммофона','Кристальный музыкальный зал'],
['Гостиная ночных огоньков','Зал звёздных фонарей','Кабинет небесных карт'],
['Гостиная тихих историй','Кресло добрых сказок','Переплётная мастерская'],
['Гостиная песочных часов','Зал золотого времени','Лаборатория волшебного песка'],
['Цветущая гостиная','Мастерская цветочных венков','Ателье душистых букетов'],
['Лавандовая гостиная','Уголок тёплого пледа','Кухня уютных вечеров'],
['Гостиная добрых искр','Кузница тёплых фонарей','Янтарная мастерская'],
['Гостиная у ручья','Мастерская парусников','Лодочная мастерская'],
['Ягодная гостиная','Стол сладких угощений','Клубничная кондитерская'],
['Гостиная туманного водопада','Спальня за облачной вуалью','Купальня облачных струй'],
['Гостиная мягких клубочков','Комната волшебной прялки','Мастерская разноцветной пряжи'],
['Осенняя гостиная','Зал бумажных самолётиков','Мастерская крылатых листьев'],
['Гостиная ледяного дворца','Зал хрустального ключа','Мастерская морозных замков'],
['Радужная гостиная','Зал волшебной палитры','Лаборатория семи цветов'],
['Гостиная нежной музыки','Комната колыбельных','Мастерская музыкальных шкатулок'],
['Гостиная путешественников','Зал волшебного компаса','Кабинет открытий и карт'],
['Гостиная оживших снов','Комната волшебного проектора','Кинотеатр добрых грёз'],
['Гостиная заботы','Комната бережных подарков','Мастерская семейных сюрпризов'],
['Гостиная розового рассвета','Балкон золотого фонаря','Мастерская рассветных витражей'],
['Новогодняя гостиная','Зал волшебного мешка','Мастерская праздничных игрушек'],
]
# Only the first room in each group is a fireplace living room. Coordinates below
# were reviewed against the original illustrations, in the retained circular art.
fireplaces=[(86, 55), (81, 55), (85, 55), (82, 54), (84, 46), (84, 49), (85, 48), (82, 45), (77, 57), (67, 54), (72, 56), (83, 59), (80, 61), (83, 55), (82, 59), (83, 59), (78, 52), (83, 52), (85, 49), (82, 50), (82, 50), (78, 52), (84, 54), (85, 51), (84, 54), (78, 55), (80, 56), (78, 54), (80, 54), (77, 57), (76, 50)]
catalog=json.loads((ROOT/'scripts/character-catalog.json').read_text(encoding='utf-8'))
manifest=json.loads((ROOT/'docs/room-assignments.json').read_text(encoding='utf-8'))
scenes=[]
for day in range(1,32):
 for number in range(1,4):
  entry=next(r for r in manifest if r['day']==day and r['number']==number)
  env={'kind':catalog[day-1]['particle'],'window':{'x':48,'y':23,'width':32,'height':32},'glows':[{'x':50,'y':48,'size':24}]}
  if number==1:env['fireplace']={'x':fireplaces[day-1][0],'y':fireplaces[day-1][1],'width':14,'height':19}
  # Furniture and important feature stay visible; sprites occupy a modest foreground area.
  placement={'x':25 if number==1 else 22,'y':76,'width':23 if day!=31 else 25,'rotation':0,'entrance':'left' if number!=2 else 'mist'}
  if day==1 and number==2:placement={'x':23,'y':78,'width':22,'rotation':-2,'entrance':'mist'}
  scenes.append({'day':day,'number':number,'title':titles[day-1][number-1],'image':entry['output'],'source_filename':entry['source_filename'],'source_position':entry['position'],'character':placement,'environment':env,'dialogue':f"{catalog[day-1]['name']} приглашает тебя: «{titles[day-1][number-1]}». Осмотримся вместе?",'restored_dialogue':f"Спасибо, {{name}}! Посмотри, как сияет «{titles[day-1][number-1]}». Твоё доброе дело вернуло сюда свет!",'review':'original-source-and-printed-assignment-reviewed','technique':'single-artwork-with-procedural-light-and-foreground-parallax'})
(ROOT/'src/data/room-scenes.json').write_text(json.dumps(scenes,ensure_ascii=False,indent=2),encoding='utf-8')
(ROOT/'docs/room-scene-audit.json').write_text(json.dumps(scenes,ensure_ascii=False,indent=2),encoding='utf-8')
# Keep verified assignments unchanged; only their display titles change.
groups=[]
for c in catalog:
 groups.append({'day':c['day'],'assignment':'verified-printed-label','rooms':[{'number':s['number'],'title':s['title'],'path':s['image'],'source':s['source_filename'],'position':s['source_position']} for s in scenes if s['day']==c['day']]})
(ROOT/'src/data/room-manifest.ts').write_text('export const rooms = '+json.dumps(groups,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
sql='-- Audited room display names. Parent-specific room_customizations are deliberately untouched.\n'
for s in scenes:
 title=s['title'].replace("'","''")
 sql+=f"update public.character_rooms set title='{title}' where day={s['day']} and room_number={s['number']};\n"
(ROOT/'supabase/migrations/202612090005_room_scene_titles.sql').write_text(sql,encoding='utf-8')
print('93 scene configurations and corrected titles; assignments preserved.')
