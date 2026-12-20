# REG (NISKIE CENY): повна схема

Корінь `X:\BiedronkaPricesOnGoing2026_231510\vfx\shots\2026\NISKIE CENY\`: споти в `W<NN>\compo` (робота в `compo\_ai_progress`), борди в `W<NN>\dmp`; шаблони `_TEMPLATE\` (список і правило вибору: `pipeline-rules.md` §9). Цінівки `…\client\NISKIE CENY\YYYYMMDD_CENOWKI\HHMM\`, аудіо `…\audio\YYYYMMDD\`. Терміни: `D:\Claude\Orka\biedronka-glossary.md`.

## Кроки
1. **Копія і імена.** `W41A_1_Makarony_Kawa_Praliny_v01.aep`; майстер `BIEDR_REG_T41A_1_Makarony_Kawa_Praliny_30` (`project.rename scope:items itemTypes:["CompItem"] map:{...}` або `item.set_props`). Другий майстер шаблону `BIEDR_REG_TXX_X_Produkt_6` — для бамперів. Продукти з вкладки TVC; назви в імені файлу беру за іменами бордів у `dmp` (`Dallmayer`, `Raffaello`, `Ptasie_Mleczko`), не за написанням у таблиці.
2. **Цінівки.** Імпорт `compRetainLayerSizes` → комп `W41A_Makarony_v03` + папка `… Layers` → обидва в `_CENOWKI` (id папки: `item.list type:FolderItem nameContains:_CENOWKI`; якщо папки нема, створити). Назви файлів різні (`Kawy` ↔ Kawa, `CNC_w41B_<NAME>.psd` без версії, `DALLMYAR`), версії `_vNN`. Одразу 25 fps і `outPoint:"comp"` (`pipeline-rules.md` §1.5). Аудіо в `_AUDIO`.
3. **Структура PSD-компу** (різна між продуктами, шукай за ознаками): `nowy mieszaj` (стікер MD), `sticker gramow`/`stiker-gramatura` (стікер ваги), `data OK`/`data` (comp), legal (шар `Limit dzienny…`, `*Przy zakupie…`, `Oferta obowiązuje…`), механізм: comp `Mechanizm`/`mechanizm`/`X+X GRATIS KA 1`/`DRUGI XX TANIEJ z KA`/`przy zakupie X SUPERCENA z KA` з шаром механізму (`mechanizm NEW`, `Vector Smart Object`, `Inteligentny obiekt wektorowy`, `XX procent taniej`) і статичним KA (`z karta lub appka`, `z KiA kopia 2`, `KA kopia 3`), або механізм одразу шаром у PSD-компі; `plansza` (comp: `…_Alpha` + `…_Blat_Tlo`, іноді третій шар `Layer 1/2`). У `X+X GRATIS` старий шар механізму вимкнений: беру ввімкнений.
4. **Копії в Oferta — внутрішні шари, не прекомпи** (користувач, 24.11.2026): `layer.copy_to_comp comp:<внутрішній комп> layer:<шар>`: дата з `data OK`, legal з PSD-компу, шар механізму з `Mechanizm` (статичний KA НЕ брати), з `plansza` лише `…_Alpha` (не `…_Blat_Tlo`: він закриває наш фон); якщо в `plansza` є `Layer 1/2` (1920×480, верх 600 px), копіюю його над столом під `Alpha`, інакше нижня смуга відрізняється. Прекомпи цілими не класти: це статика під анімацією і зв'язок з комп-ом клієнта. Позиції в PSD = координати Oferta (компи однакового розміру). **`layer.copy_to_comp` ставить копію над ВИБРАНИМ шаром** цільового комп-у: перед копіюванням перевіряти `selectedLayers`, після `layer.move`. Порядок: прев'ю, data, legal, `Cenowka <N>`, механізм, `…_Alpha`, стіл, фони.
5. **Анімовані елементи цінівки — у комп-і `Cenowka <N>` (шаблони v10+/XMAS; користувач, 24.11.2026, ВАЖЛИВО).** У `compo_assets` для кожної оферти комп `Cenowka Pierwsza/Druga/Trzecia/Czwarta` (1920×1500, 25 fps, 10 с): `Cenowka` (KA-анімація), `Cenowka_APP`, `Cenowka_MB_APP`, `Aplikacja`, `MD`, `pakowany 2`, `produktpolski 2`, `Sticker_mieszaj_dowolnie_zolty 2`, стікери `sticker_LG 5_N`/`sticker_PG 2_N`/`sticker_LD 2_N`/`sticker_PD 3_N` (`_N` = власна копія цієї оферти), `RECYKLOMAT_*`, `produkt_chlodzony`/`produkty_chlodzone`/`produkt_mrozony`/`produkty_mrozone.mov`, тексти-підказки. **Не збирати стікери, MD і Cenowka окремими шарами в `Oferta N`** (так помилково зроблено у W49A_1 v01/v02), а вмикати шар `Cenowka <N>` у `Oferta N` і всередині лишати лише потрібні шари (решту вимкнути), підміняючи вміст стікера (`layer.replace_source` шару `sticker gramow` у `sticker_LG 5_1` на PSD-стікер) і позиції за PSD. Анімовані стікери зсуваються на 0,4 с (`layer.set_timing startTime:0.4`), не обрізаються. Статичні KA і стікери з PSD в `Oferta` не класти (якщо статичний KA вже скопійований у `Mechanizm` всередині Oferta, вимкнути/видалити його там, не в комп-і цінівки).
   - **`Cenowka`** Position = позиція шару KA в PSD (бувало 1412/137, 1421/108, 1421/179, 1424/179: завжди міряти). Нема «z kartą» → Cenowka вимкнена. Власний таймінг і Time Remap не міняти.
   - **`MD`** Position = `nowy mieszaj` + (−0,24; −2,42), scale 66,19 (у шаблонах 66,19 або 66,60), старт 0,4 с. Нема `nowy mieszaj` → MD вимкнений.
   - **Стікер ваги:** хвостик збігається з PSD (`sticker_LG` = хвостик знизу праворуч, «600 g»); у старих шаблонах без `Cenowka <N>`: шар 2D, scale 100, 0,4–9,68 с, Position = центр стікера в PSD + (93,5; 109); другий такий стікер у споті = `comp.duplicate` (`sticker_LG 6`). Точність у рендері ≤0,3% відмінних пікселів. Деталі: `stickers.md`.
6. **Стіл:** `Blat_Niskie_Ceny.png` Position 960/**586**, scale 54,857%, маска шаблону, однаковий у всіх офертах; край стільниці ≈597 px. Шаблони мають 608 у деяких `Oferta 2/3/4`: виставити 586. Чек: `layer.info … layer:"Blat_Niskie_Ceny.png" detail:summary` у кожній оферті. Висота за цінівками тижня: `pipeline-rules.md` §4.
7. **Фон:** під заблокованим `TLA Warstwy ukryte` один увімкнений шар, решта (≈19, разом з `RYBY`, `LOSOS`, `NAPOJE`, `KONSERWY`) вимкнені за іменем (`layer.set_enabled`); у шаблонах буває кілька увімкнених.
   | Продукт | Фон |
   |---|---|
   | макарони | `MAKI_MAKARONY` |
   | кава, чай | `KAWA_HERBATA_Precomp` |
   | солодощі (праліни, Ptasie Mleczko, Raffaello, Merci) | `SLODYCZE` |
   | снеки, бакалія (Bakador) | `PRZEKASKI` |
   | косметика, зубні пасти | `KOSMETYKI_Precomp` |
   | **миючі засоби й порошки (Perwoll, Finish)** | **`EDEN`**, не `CHEMIA_Precomp` (користувач 01.10.2026) |
   | **сир** (і ведлини) | **`WEDLINY_SER_Precomp`** (фон оферти, не beautyshot) |
   | ведлини | `WEDLINY_Precomp` |
   | готові страви (Vital Fresh) | `READY TO EAT` |
   | троянди / свято | фону в бібліотеці нема: агенція брала `vfx\assets\BEAUTYSHOT_TLA\2026\DZIEN_KOBIET\_OUT\Salon.png` (імпорт у `TLA`) |
   Невідомий тип: звір з `…_Blat_Tlo` цінівки або спитай.
8. **Людина у фоні:** шари `woman_NN`/`man_NN` (кліп 8,04 с); у фон-комп-ах шаблону часто вимкнені `Roto 1.mov`/`man_04.mov` (не з дозволеного набору) → `layer.replace_source` на `woman_NN`/`man_NN` + enable; якщо шару нема, `layer.create_footage` верхнім шаром. Чергувати жінка/чоловік, у кожній оферті інша людина. **Розмір однаковий у всіх офертах** (користувач, 24.11.2026): ефективний масштаб = Scale людини у фон-компі × Scale фон-компу в Oferta ≈ 100%: 1920×1080-комп-и (`WEDLINY_Precomp`) — людина 100%; 2752×1536-комп-и (`EDEN` у Oferta 70%, `READY TO EAT` 70,06%) — людина 142,74–142,857%, у центрі (1376/768). Шаблонні 150%/119% не підходять.
9. **Beautyshot:** див. нижче. **Аудіо:** `audio\YYYYMMDD\BIEDR_CNC_REG_W41A_1_<PRODUCTS>_EMIS_TV_-23LUFS_<date>.wav`: за збігом оферт, довжиною 30 і номером спота; береться найновіший за часом файлу (дата в назві ненадійна). Аудіо часто ще нема на момент збірки.
10. **Невикористані шари майстра** (користувач, 06.10.2026): у 3-офертних спотах `Oferta 4` і `Czwarty_Beautyshot` вимкнені + shy (`layer.set_props props:{enabled:false, shy:true}`), так само `Drugi/Trzeci_Beautyshot`, якщо замість них перехід.

## Майстер (як виглядає готовий)
Шари зверху: аудіо (0–30 с), `Transition_LOGO_05` (вхід в outro, 24,64 с), `OUTRO_SUPER_SHORT`, `Opening` (0–6,04 с), `Transition_LOGO_01–04`, `Blur_Przejscia_outro`, `Outro_Beautyshot`, `Logo_ROG`, `AI_LEGAL.png` (вимкнений), `KONTROLA CENOWEK` (заблокований), `Oferta 4`, `Czwarty_Beautyshot`, `Oferta 3`, `Trzeci_Beautyshot`, `Oferta 2`, `Drugi_Beautyshot`, `Oferta 1`, `Pierwszy_Beautyshot`. Oferta N лежить над своїм beautyshot. Типові старти (W41A_1): Oferta 1/2/3 = 7,48 / 11,68 / 18,88 с, по 10 с; `Transition_LOGO_01` 11–12,2 с; `_05` 24,64–25,76 с; `Logo_ROG` 4,76–25,76 с. Якість `Oferta N` у шаблоні [4,4]: для звірки 1:1 ставити [1,1] і повертати. `layer.set_props layer:"all"` друкує всі ~49 імен, це нормально.

## Монтаж по голосу (робить користувач, я знаю правила)
- Перед Oferta 1 завжди beautyshot; Oferta 1 входить на слово «Wszystkie» (або на згадці оферти).
- Перед Oferta 2/3: одне-два короткі слова («a», «a do środy», «tylko z kartą i aplikacją») → короткий `Transition_LOGO` (використовується `_01`…): маркер переходу (0,68 с від старту шару) = старт оферти, startTime = старт оферти − 0,68 с, тривалість 1,2 с. Ціла фраза → beautyshot.
- **Або перехід, або beautyshot, не обидва.** Beautyshot лежить **під** Oferta N. Beautyshot замість короткого переходу: вікно 1,2 с, startTime = старт оферти − 0,68 с (після узгодження з користувачем).
- Невикористані `Transition_LOGO_NN` вимкнути й поставити на 0-й кадр (не за межі майстра).

## Beautyshot
Кожен `*_Beautyshot` комп має ~48–49 кліпів, усі ввімкнені; потрібний вибирається `solo`: спершу `layer.set_props layer:"all" props:{solo:false}`, далі `solo:true`. Композиція 200 кадрів (`comp.set_props props:{duration:8}`), кліпи не розтягувати. Рендер кліпа для вибору: `solo` + `ae_render_frame` комп-а.
| Продукт | Кліп |
|---|---|
| макарони | `Fussini.mov` |
| праліни, Ptasie Mleczko, Raffaello | `Czekolady_Range.mov` |
| кава | `Kawa_Range.mov` / `Kawa.mov` |
| ведлини | `Szynka.mov` |
| фарш, VAC | `Miesa_VAC.mov` |
| консерви | `Majonez_Range.mov` |
| снеки (Bakador) | `Chipsy_Range.mov` |
| зубні пасти | `Cosmetic_Range.mov` |
| лада | шар 46 `LADA_Miesna` |
| корм для тварин | `Range.mov` (Kitty) у `Pierwszy_Beautyshot`; `Dada.mov` = памперси |
**Миючі засоби (Perwoll):** кліпа нема, `Cosmetic_Range` не брати (користувач 01.10.2026) → короткий перехід, якщо не можна перекрити загальним (`Przejazd_Aleja` з возиком).

## Остання інфо-оферта «niedziela handlowa» / «wydłużone godziny handlu» (користувач, 02.11 і 24.11.2026)
Інформаційна картка (`…_niedziela_handlowa`, `CC_…handlowa_wydluz_godz`) іде останньою офертою (`Oferta 4`) і **не має свого фону**: той самий фон-комп, що в попередній оферті (W45B_1 `CHEMIA_Precomp`, W49A_1 `EDEN`), отже й та сама людина, що має **продовжувати рух** через перехід.
- Склад: прев'ю (за нашою схемою), плашка (`Vector Smart Object` 942×580 або шари `handlowa niedziela red/yellow` + текст), legal `*Szczegóły na biedronka.pl…`, `Blat_Niskie_Ceny.png` (Y 586, у шаблоні 608), фон.
- **Таймінг фону:** `startTime_фону_в_Oferta4 = startTime_того_ж_фону_в_Oferta3 + (старт Oferta 3 − старт Oferta 4)` у майстрі. Рахувати після монтажу й перевіряти стик кадрами до і після переходу; значення, яке поставив користувач (W45B_1 −6,44 замість −6,48; W49A_1 −4,4 замість −4,0), без потреби не міняти.
- `…_Blat_Tlo` з PSD цієї картки не використовувати (у W45B 1920×**1078**): стіл і фон наші.

## Святкова оферта (DN тощо)
Стікер свята в `Oferta` не кладу: анімація значка в `Logo_ROG` + спецперехід, `stickers.md`. Кажу користувачу, якщо в цінівці є шар свята.

## Помилки PSD агенції, про які казати користувачу
Legal Praliny і Wedliny W41: «do 10.08.2026» замість 10.10; Kawa (W40B) лише `Kawy_v02.jpg` без psd; чужий механізм у Majonez W44B; `Blat_Tlo` 1920×1078 у CC handlowa W45B. Legal переноситься як є, тож сигналізуй.

## Звірка 1:1
`scripts/compare_frames.ps1 -PathA <оферта> -PathB <цінівка>` (метод у `replace-cenowka.md`). Нормально: legal, дати, механізм, нижня смуга 0% відмінностей; фон наш; край столу може відрізнятись на кілька px (агенція не тримає однакову висоту: 594 проти 595–600 у W41B) → питання за схемою `pipeline-rules.md` §4.

## Приклад: W49A_1 (24.11.2026), XMAS-шаблон
`NISKIE CENY\W49\compo\_ai_progress\W49A_1_Zywiecka_VitalFresh_Finish_v02.aep` (v01 на `REG_Template_SPOT_v11`, v02 на `XMAS_Template_SPOT_v01`: ялинковий `Opening_ProRes_v03_ALT_Migawka_XMAS`, `Logo_ROG` з `LOGO_PingPong_XMAS`; структура оферт, майстрів і ID комп-ів та сама). Майстер `BIEDR_REG_T49A_1_Zywiecka_VitalFresh_Finish_30`; Oferta 4 = niedziela handlowa (`W49A_REG1_niedziela_handlowa_v01`, фон як у Finish = EDEN). Фони: WEDLINY → woman_01, READY TO EAT → man_04, EDEN → woman_02 (і в Oferta 4). Cenowka 1424/179. Помилки v01/v02, які користувач виправив сам: стікери/MD/Cenowka окремими шарами замість `Cenowka <N>`, скопійовані цілі прекомпи `Mechanizm` і `data OK`, статичний KA під анімацією. Для бордів REG/FRESH у сезон XMAS теж XMAS-лого (`LOGO_ROG_XMAS.png` + `_Fresh`).
