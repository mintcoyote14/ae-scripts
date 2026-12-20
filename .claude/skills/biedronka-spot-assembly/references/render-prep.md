# Підготовка споту до рендеру (DPX)

**Хто запускає:** правила й слова «випусти» / «надпиши» / «запускай рендер» у `D:\Claude\CLAUDE.md`. Без цих слів я лише готую чергу, Render тисне користувач (`render.start` блокує AE: нема прев'ю й смуги прогресу). Виняток для бордів: `carry-over.md`. Без дозволу нічого в уже відрендереному споті не міняю. Після будь-якого рендеру — повний шлях до папки з кадрами окремим код-блоком.

## Що зробити
1. **Чиста черга:** `render.clear_queue` (у шаблонах лишаються старі пункти, напр. 3 × RYBY і пункт майстра зі шляхом старого тижня), `render.add_to_queue comp:<id майстра>`.
2. **Render Settings** `Best Settings`; **Output Module** `DPXseq` (DPX/Cineon Sequence, RGB, `Starting #` 0); Log: Errors Only. **Time Span ОБОВ'ЯЗКОВО `Work Area Only`** (не `Custom`: інакше «Duplicate with file name» рендерить увесь спот). У `render.set_output` НЕ передавати `timeSpanStart/timeSpanDuration`; `comp.set_work_area start:0 duration:<тривалість>` + `render.set_settings settings:{"Time Span":"Work Area Only"}`. Пункти DONE не редагуються: видалити й додати новий.
3. **Шлях:** `X:\BiedronkaPricesOnGoing2026_231510\finals\T<NN>\<ПАПКА-СПОТА>\<майстер>\<майстер>_[#####].dpx`.
   - `<ПАПКА-СПОТА>` зазвичай створює продюсер і кладе туди wav: якщо є, беру її. **Якщо нема, створюю сам, але лише за системою назв** (користувач, 20.12.2026), останнє число = тривалість:
     | Шоу | Схема (як у продюсерів T49–T53) | Приклад |
     |---|---|---|
     | REG | `BIEDR_REGULAR_W<NN><A\|B>_<N>_<тривалість>` | `BIEDR_REGULAR_W53A_1_30`, `BIEDR_REGULAR_PIWO_W53A_1_15` |
     | FRESH | `BIEDR_REG_FRESH_W<NN><A\|B>_<N>_<тривалість>` | `BIEDR_REG_FRESH_W53A_1_30` |
     | GANG (корінь Świeżaki) | `BIEDR_GANG_T<NN><A\|B>_<N>_<P1>_<P2>_<тривалість>` (продукти великими) | `BIEDR_GANG_T51B_1_MANDARYNKI_POMIDORY_30` |
     Перед створенням дивлюсь сусідні тижні в `finals`: якщо продюсери вже перейшли на іншу схему, беру її і кажу користувачу. Сезонні (XMAS, VOUCHER, TOYS) і старі назви (`BIEDR_REG_41B_1_30`, `BIEDR_FRESH_W41B_1_30`) не копіюю. Бампери: `bumper.md`; Świeżaki: корінь `X:\BiedronkaSwiezaki2026_231584\finals\…` (`swiezaki.md`).
   - **Кадри в підпапці з назвою майстра** («Save in subfolder»): `Base Path` = папка спота, `Subfolder Path` = ім'я майстра, `File Name` = `<майстер>_[#####].dpx`, `File Template` = `<майстер>\<майстер>_[#####].[fileExtension]`. Підпапку майстра створює `render.set_output`.
4. Зберегти проєкт. Статус: `render.status` (DONE, час); результат: кількість файлів (30 с = 750 кадрів), діапазон, mtime; для візуальної перевірки декод DPX у PNG.

## Як це зробити через MCP
```
render.clear_queue
render.add_to_queue comp:<id майстра>
comp.set_work_area comp:<майстер> start:0 duration:30
render.set_output  queueIndex:1 renderTemplate:"Best Settings" outputTemplate:"DPXseq"
                   outputPath:<повний шлях …\<майстер>\<майстер>_[#####].dpx> logType:"errorsOnly"   # БЕЗ timeSpan*
render.set_settings queueIndex:1 settings:{"Time Span":"Work Area Only"}
render.set_om_settings queueIndex:1 settings:{"Output File Info":{
    "Base Path":"X:\\…\\finals\\T41\\<папка спота>",
    "Subfolder Path":"<ім'я майстра>",
    "File Template":"<майстер>\\<майстер>_[#####].[fileExtension]"}}   # це і є «Save in subfolder»
render.get_settings queueIndex:1 format:"all" # звірити Base Path / Subfolder Path
ae_save_project
```
Сам `render.set_output` з повним шляхом лишає `Subfolder Path` порожнім: потрібен `set_om_settings`. Шаблон `DPXseq` має бути в `render.list_templates`. Зразок налаштувань: Quality Best, Resolution Full, Guide Layers All Off, Motion Blur/Frame Blending On for Checked Layers.
**Якщо запускаю сам:** спершу `render.status`/`render.get_settings` (шлях, тиждень і частина, Subfolder, у черзі лише цей пункт), попередити користувача. `render.start` блокує AE (30 с ≈ 3–4 хв); MCP-виклик може вилетіти по таймауту, а рендер іде: перевіряти кількість файлів; після таймауту AE буває не відповідає, тому проєкт збережений до старту.

## Поправки у відрендереному споті (часткова перерендерка)
1. Змінена видима частина + **5 кадрів запасу** з боків (25 fps → 0,2 с): `start = max(0, in − 0,2)`, `duration = (out − in) + 0,4`, у межах споту. Зазвичай робочу зону виставляє користувач (B/N): беру її.
2. `comp.set_work_area` майстра, зберегти.
3. **За замовчуванням** кажу користувачу діапазон, а він робить «Duplicate with file name» (дублікат з `Work Area Only` перезаписує лише змінені кадри, бо `Use Comp Frame Number`) і пускає рендер.
4. **Сам** лише на його пряму команду після підтвердження правок: «Duplicate with file name» скриптом не викликається, тому `render.duplicate_item queueIndex:<пункт майстра>`, і перед стартом звіряю: `Full Flat Path`, `Base Path`, `Subfolder Path`, `File Name`, `File Template` символ у символ як в оригіналу; папка існує й має кадри (кількість і `LastWriteTime` запам'ятати); `Use Comp Frame Number` = true, `Starting #` = 0 (AE може показувати старт робочої зони, напр. 462, це нормально), `Skip Existing Files` = false; очікуваний діапазон (start×25 … end×25) пораховано; дублікат увімкнений, оригінальний DONE ні. Будь-яка розбіжність — не рендерю. Після: нових файлів нема, оновився лише очікуваний діапазон.
5. Після перерендерки робочу зону повернути на весь спот (`start:0 duration:30`) і зберегти, якщо користувач не сказав лишити.
Приклад: правка дати в legal Praliny (`Oferta 3`, W41A_1): робоча зона 18,48–25,60 с, кадри 462–639, шлях `finals\T41\BIEDR_REG_41A_1_30\<майстер>\`.
