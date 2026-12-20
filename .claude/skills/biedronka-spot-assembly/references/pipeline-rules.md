# Зведення правил пайплайну Biedronka (оновлено 20.12.2026)

Єдиний чекліст «що робити завжди». Терміни: `D:\Claude\Orka\biedronka-glossary.md`. Деталі по шоу: reg.md, fresh.md, swiezaki.md, carry-over.md, replace-cenowka.md, stickers.md, render-prep.md, ae-mcp.md.

## 0. Межі
- Я: збірка з шаблону, імпорт цінівок, оформлення Oferta N, beautyshot, заміна цінівок, перенос бордів і їх рендер. Користувач: монтаж по голосу, кнопка Render спотів.
- Рендер: правила й слова «випусти»/«надпиши» в `D:\Claude\CLAUDE.md`; без команди лише черга.
- Робота в `W<NN>\compo\_ai_progress\`; у compo лише затверджене. Правка в compo лише з явним дозволом, спершу резерв у `_ai_progress\_backup` + MD5.
- X: максимально обережно (CLAUDE.md). Папки й файли, що створюю я, латиницею без діакритики.
- Викреслена оферта в таблиці = пропустити; вже зроблені файли не видаляти.

## 1. Чекліст оферти перед звітом (після будь-якої збірки чи підміни цінівки)
Перевіряти читанням (`layer.info`/`property.get`), а не за відповіддю операції:
1. Прев'ю = комп нової цінівки першим шаром: enabled, guide, Opacity 50 (`property.set ["Transform","Opacity"]`, перевірити `property.get`; `layer.set_props opacity` НЕ працює), blend Normal, outPoint до кінця оферти.
2. `data` і legal завжди нові (з нової цінівки), навіть якщо зміст той самий; текст і дати звірені з таблицею й наліпкою `data`, legal без помилок.
3. Джерела legal, data, механізм, `…_Alpha` з нової цінівки (sourceName містить нову папку/дату); копії внутрішніх шарів, не прекомпи; статичні KA і стікери з PSD не лежать під анімованими.
4. Анімовані стікери й MD (`sticker_*`, `pakowany_anim`, `produkty_chlodzone.mov`) ЗСУНУТІ початком на кадр 10 (0,4 с), не обрізані: `inPoint == startTime`, перший ключ на 0,4 с.
5. Все 25 fps: PSD-комп-и одразу 25 fps з тривалістю оферти, `layer.set_timing layer:"all" outPoint:"comp"` у PSD-компі та `data`/`plansza`/механізмі; 24-кадрові комп-и `comp.set_props frameRate:25`, футажі `footage.interpret conformFrameRate:25`.
6. Рендер кадру оферти проти комп-а цінівки (legal, ціна, механізм, стіл, стікери); кадр ~9,5 с показує дату й legal.
7. Старі шари вимкнені + shy; один фон; у кожній оферті спота інша людина (довгі рукави, без шортів; фон-комп дублювати).
У звіті коротко: що пройшло чекліст.

## 2. Імпорт цінівок (PSD агенції)
- Імпорт `compRetainLayerSizes`, у `_CENOWKI`; агенція шле один кадр, тож fps не перевіряти, а одразу ставити 25 (див. §1.5).
- Цінівки колег класти в `_CENOWKI\_`, замінені версії в `_CENOWKI\_OLD`. Чужі споти доводити до нашої схеми.

## 3. Перевірка файлів агенції (вони часто помиляються)
Розміри (Blat_Tlo/Alpha 1920×1080; CC handlowa Blat_Tlo була 1920×1078), краї альфи, зайві шари (чужий механізм «1+1 GRATIS Eden» у Majonez), legal і дати, висота столу. Про знайдене коротко казати користувачу.
- Дефект: фони KREACJA з напівпрозорими краями (alpha 246: Dada, Eden, Konserwy, Pet_Food, Przekazki, Queen, Ready_To_Eat, Slodycze; Maka 253) та `_OUT\FRESH\Do_Plansz_Kreacja` (Ryby 246, Mieso_Lada 251, Warzywa 253) дають «дірку 1 px» в експортованих бордах. Рішення по виправленню файлів за користувачем; скан PNG через LockBits.

## 4. Висота столів
Агенція міняє її щотижня (T44 PSD 619/871, м'ясо 619/866; T45 597/845). Порівнювати профіль рендеру PSD з нашим (колонки x=40/1700). Схема (користувач, 01.10 і 20.10.2026): (1) як у цінівках цього тижня; (2) якщо цінівки розходяться, обрати спільну по масці й висоті; (3) **перед вирівнюванням спитати** з вимірами. Ніколи не переносити виправлення з іншого тижня; у відрендерені споти наосліп не лізти.

## 5. Борди (dmp, «візки»)
- Перенос у новий тиждень: лише за командою, процедура в carry-over.md (Save As, майстер `W<old>`→`W<new>`, DONE з черги, дублі перших 4 UNQUEUED-шаблонів з "png + a", рендер, звірка файлів на диску).
- Рендер спершу БЕЗ жертовного пункту; якщо перший `_Full` вилетів `ERR_STOPPED`: видалити пункт, додати жертовний у scratchpad + новий Full (індекси зсуваються після `remove_item`: sacrifice=8, новий Full=9), після рендеру жертовний прибрати, зберегти, scratchpad почистити.
- Старі борди (до ~W40) на нижчих столах: перед рендером дивитись `_Full`, пачки мають стояти на стільниці; виправлення `Null 12` −20 px лише з виміром і згодою (carry-over.md).
- Перед створенням: перевірити, чи вже не було в `Plansze_Do_Spotu`; з таблиці дивитись, звідки робили базовий борд.
- Борди FRESH: у `TŁA_DO_ZMIANY` кілька тл, видиме верхнє ввімкнене; після переносу ЗАВЖДИ рендерити кадр `PLANSZA_EXPORT` і перевіряти фон (фрукти `Owoce`, м'ясо `Mieso_*`, риба `Ryby`, овочі `Warzywa`). Існуючий свій `_Full.png` не перезаписується (ERR_STOPPED): свіжий свій видалити й рендерити знову.

## 6. FRESH
Дивись fresh.md: Mieso_VAC, MEGA PAKA, Ryby, `produkty_chlodzone.mov`, «pakowany» sticker, REG-подібні оферти (`Blat_Niskie_Ceny` + `WEDLINY_SER_Precomp`/`WEDLINY_Precomp`, blur 6), `Opening_Ryby_kolko` якщо перша оферта риба.

## 7. Motion Tools Pro (кнопки)
Конфіг `C:\Users\a.popyk\AppData\Roaming\MDS\Motion_Tools_Pro\configs\userConfig.json` (після правки перезапустити панель/AE). Кнопки (скрипти в `D:\_SCRIPTS_\_motion_tools\`): MD `MT_MD_duplicate_parent.jsx`; T `MT_T_guide_opacity50.jsx`; Fo `MT_Fo_reflection_hdr.jsx`; FF `MT_FF_freeze_frame.jsx`; CD `X:\_users\ArtemP\_AE_\scripts\change_comp_duration.jsx`. Бекапи конфігу в `D:\_SCRIPTS_\_task_archive\`. Перед правкою перечитати з диска.

## 8. AE MCP: короткі пастки
`item.set_props` (name напряму), `property.set {property:[…]}`, `render.start` без параметрів, `layer.copy_to_comp` кладе копію над вибраним шаром, результат перевіряти рендером кадру, зберігати після кожного кроку. Детально: ae-mcp.md.

## 9. Шаблони (стан диска 20.12.2026)
Брати найновіший за датою в папці `_TEMPLATE` шоу; сезонні (XMAS, SYLWESTER, PIWO) лише в свій сезон; якщо неясно, питати. Шаблони спотів робить Maksym Kuznietsov: збої в шаблоні повідомляти йому (через користувача).
| Шоу | Папка | Файли на 20.12 |
|---|---|---|
| REG спот / борд | `X:\BiedronkaPricesOnGoing2026_231510\vfx\shots\2026\NISKIE CENY\_TEMPLATE\` | `REG_Template_SPOT_v11.aep`, `REG_Template_PRODUCTS_v01.aep`; `XMAS_…`, `SYLWESTER_…`, `PIWO_…`; старі в `Old\`, `Backup\` |
| FRESH спот / борд, GANG борд | `X:\BiedronkaPricesOnGoing2026_231510\vfx\shots\2026\FRESH\_TEMPLATE\` | `FRESH_Template_SPOT_Fresh_v11.aep` (28.10, актуальний: підтвердив користувач 20.12; колишній `Template_SPOT_Fresh_v13- beta`), `FRESH_Template_PRODUCTS_v02.aep`, `GANG_Template_PRODUCTS_v02.aep`; `XMAS_…`, `XMAS_RED_LOGO_…`, `SYLWESTER_…`; старі в `old\` |
| Świeżaki | `X:\BiedronkaSwiezaki2026_231584\vfx\shots\_template\compo\` | `Template_spot_7.aep` (див. swiezaki.md) |
| Фестивалі | `X:\BiedronkaZawszeNiskieCeny2026_232084\vfx\shots\FESTIWAL_*\_TEMPLATE\` | див. festiwale.md |
Новинка REG v10+/FRESH: комп-и `Cenowka Pierwsza/Druga/Trzecia/Czwarta` (1920×1500) з анімацією цінівки та власними стікерами `_1…_4`; правило збірки в reg.md («Cenowka <N>»). У 6-с майстрах оферти з 0,4 с (REG) / 0,36 с (FRESH), робоча зона 0–5,76.

## 10. Після кожного рендеру давати лінк на кадри (користувач, 24.11.2026)
У відповіді писати повний шлях до папки з кадрами (код-блок, щоб скопіювати), для бордів шляхи `output\…` і `Plansze_Do_Spotu\…`, а також шлях до проєкту в `compo`.
