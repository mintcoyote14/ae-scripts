# Бампери (6 с)

Бампер — 6-секундний digital-спот: коротке інтро + одна оферта + аутро. Збираю лише коли користувач попросив. Терміни: глосарій `D:\Claude\Orka\biedronka-glossary.md`.

## Як робиться
1. **Окремий проєкт:** копія найновішого спот-проєкту з `compo` (MD5) у `_ai_progress` як `W<NN><A|B>_<N>_Bumper_<Offer>_v01.aep`, щоб правки не впливали на спот. **З регуляра в регуляр, з фреша у фреш** (користувач, 02.10.2026). 30-с майстер у копії лишаю.
2. **6-с майстер** уже є в проєкті (`BIEDR_REG_TXX_X_Produkt_6`, FRESH `BIEDR_FRESH_TXX_X_Produkt_6`, фестивалі `BIEDR_FESTIWAL_WEDLIN_WXX_Produkt_6` / `BIEDR_FESTIWAL_NABIALU_XXX_6`, Świeżaki `Bumper_6`): перейменувати (`item.set_props`) на `BIEDR_REG_T41A_1_Makarony_6`. **Літера частини обов'язкова** (не `T40_1`); `_6` = тривалість. GANG: дубль `Bumper_6` → `BIEDR_GANG_T46A_1_Pomarancze_6` (так з T46A; у W40–W41 було без `BIEDR_`: `GANG_T41A_1_WINOGRONA_6`).
3. **Одна оферта:** лишити ввімкненою лише `Oferta N` потрібного продукту (`layer.set_enabled`), решта вимкнені, `Oferta 1` під нею не тримаємо.
4. **Аудіо:** окремий digital-wav шаром 1 (`layer.create_footage`, у `_AUDIO`), шукати за `DIGITAL`/`6S`/`_6_`/`5s19`: `BIEDR_CNC_BUMPER_W41A_<NAZWA>_6_EMIS_0DB_<date>.wav`, `BIEDR_<…>_5s19[f]_EMIS_0DB_<date>.wav`, фестивалі `BIEDR_FW_T40_6S_<OFFER>_EMIS_0DB_<date>_.wav`, GANG `BIEDR_GANG_W41A_WINOGRONA_6s_EMIS_DIGITAL_0Db_<date>.wav`. Лежить в `audio\<дата>\` або в папці продюсера.
5. Опенінг, `Logo_ROG`, outro лишити як у шаблоні. Перевірка: `ae_render_frame` на 0,2 / 1 / 2 / 3,5 / 5 / 5,8 с з `contactSheet {columns:3}`.

## ПРАВИЛО: бампер = 144 кадри (користувач, 02.10.2026; Agnieszka Smolińska «poniżej 150 klatek»)
Робоча зона 6-с майстра `0 … 5,76 с` (`comp.set_work_area start:0 duration:5.76`), `Work Area Only`, кадри `…_00000`–`…_00143`. Аудіо може бути 6,00 с; кадри після 5,76 не потрібні. Старі проєкти (шаблон v08) мали зону 0–6: виправляти.

## Будова 6-с майстра REG
аудіо (0–5,76 с), `OUTRO_SUPER_SHORT` (4,84–6 с), `Opening` (startTime −4,2: видно лише останні 0,88 с), `Blur_Przejscia_outro`, `Logo_ROG`, `Oferta 1..4`. Старт оферт: старі шаблони 0,44 с (REG) / 0,4 с (FRESH); з шаблонів 05.11.2026 **0,4 с REG і 0,36 с FRESH** (виправлено «порожній кадр»); старі бампери (T46A Kinder) перевірені покадрово: порожніх кадрів нема, перерендер не потрібен. У `Bumper_6` Świeżaki: `transition_znc_02.mov`, `OUTRO_SUPER_SHORT`, `Adjustment Layer 20`, `Logo_ROG`, оферти.
У проєктах бамперів `item.list` може повертати порожньо: майстри й оферти шукати через `ae_project_info` (результат у файл, читати PowerShell `ConvertFrom-Json`).

## Святковий значок (DN) у бампері (Raffaello W41B_2, 06.10.2026)
`Logo_ROG` спільний із 30-с майстром, тому для бампера дублюю його (`comp.duplicate` → `Logo_ROG_bumper`), підміняю джерело шару `Logo_ROG` у 6-с майстрі (`layer.replace_source`) і правлю ключі лише в дублі. Час у `Logo_ROG` = час майстра − старт шару (0,44). Цикл (Swivel): стікер 0,64 (−90) → 1,28 (0, hold) → 2,78 (0) → 3,42 (90, hold); `LOGO_PingPong` 0 (0) → 0,64 (90, hold) → 3,42 (−90) → 4,06 (0, hold); червоний лого на місці до ≈4,5 с. **Побажання користувача:** анімація не стартує одразу, початкові ключі пізніше (S ≥ 1,0 с у часі `Logo_ROG`); його правки в `W41B_2_Bumper_Raffaello_v01` не відкочувати. Формули DN: `stickers.md`.

## Рендер бамперів
- Шлях: `X:\BiedronkaPricesOnGoing2026_231510\finals\T<NN>\DIGITAL_<NN>A_6\<назва аудіо без _EMIS… / _5s19…>\<майстер>\<майстер>_[#####].dpx`; wav лежить у тій самій папці `<назва аудіо>`. `Base Path` = папка аудіо, `Subfolder Path` = майстер. Продюсер зазвичай створює папку бамперів тижня і підпапки сам; якщо нема, створюю сам, але за схемою, яку продюсери вживають у сусідніх тижнях (T41–T46 `DIGITAL_<NN>A_6`, T52 `DIGITAL6_<NN><A|B>`; підпапки за назвою аудіо: `BIEDR_CNC_BUMPER_W41A_<NAZWA>_6`, `BIEDR_W46A_KINDER`, `BIEDR_GANG_W46_POMARANCZE`), і кажу користувачу, яку назву взяв. mp4 у корені `DIGITAL_…` робить хтось інший.
- **GANG-бампери теж у `BiedronkaPricesOnGoing…\finals`**, не в корені Świeżaki.
- Черга як у `render-prep.md`: `clear_queue`, `add_to_queue`, Best Settings + `DPXseq`, Work Area Only 0–5,76, одна черга на проєкт; перевірити 144 файли на диску. Запуск за правилами рендеру (CLAUDE.md); після рендеру проєкт копіюється з `_ai_progress` у `compo` (MD5), коли користувач просить.

## Приклади
- W41A (02.10.2026): Makarony (REG `W41A_1_Makarony_Kawa_Praliny_v01`, Oferta 1), Praliny (той самий, Oferta 3), Wedliny (`W41A_2_Ser_Wedliny_Reczniki_v04`, Oferta 2), Schab (FRESH `W41A_1_Wedliny_UdoPodudzie_Schab_v02`, Oferta 4 лада), Winogrona GANG (`X:\BiedronkaSwiezaki2026_231584\vfx\shots\W41\compo\_ai_progress\W41A_1_Bumper_Winogrona_v01.aep`, `Oferta 1` у дублі `Bumper_6`).
- T46A (06–09.11.2026): Kinder (`W46A_1_Zywiecka_Pepsi_Kinder_v04`, Oferta 3), Pizze (`W46A_2_Gouda_Pizze_MegaSweep_v02`, Oferta 2), Pomarańcze (Świeżaki `W46A_1_Pomarancze_Jablka_v01`, Oferta 3 у `Bumper_6`).
