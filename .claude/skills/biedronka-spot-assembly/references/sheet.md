# Таблиця CNC 2026 і проєкти

Терміни (W/T, A/B/C, блоки, UWAGI, борд проти фото пачки): глосарій `D:\Claude\Orka\biedronka-glossary.md`.

## Як читати
Коннектор Google Sheets (з 07.10.2026), лише читання: `ToolSearch select:mcp__9390ea30-1203-4c33-aa9d-0d3c13de1814__get_values,mcp__9390ea30-1203-4c33-aa9d-0d3c13de1814__get_spreadsheet`; `get_spreadsheet` з `fields:["properties.title","sheets.properties.sheetId","sheets.properties.title"]` дає список вкладок (~250), `get_values` з `spreadsheetId:14sx3NGmiSQVzUtOWI2aBmjG_xbHPhfWlQWPSDVFwvw4` і `range:"'CNC T42 oferty'!A1:N40"` повертає повний текст комірок (legal, механізм, ціни, WIZKI, UWAGI). Назву вкладки шукай у списку за номером тижня, не вгадуй написання. Скріни в комірках (галочки на пачках) коннектор не віддає: тоді питати користувача.

## Вкладки тижня
- **`CNC T<NN> oferty`** — борди (`dmp`): рядок на оферту: A тиждень/блок, B nr oferty, C produkt, D termin oddania, E termin oferty, F назва продукту, G mechanizm/cena, H cena regularna, I limit, J legal, K VO, L `STICKERY`, M `WIZKI / NR INDEKSÓW` (індекси продуктів = фото пачок), N `UWAGI` (з якого тижня брати борд; лінки transfernow чи сервера агенції = нові матеріали, вручну), у фестивалях ще O `UWAGI FOTO`. Тиждень ділиться на блоки (`T42A REG`, `T42A FRESH`, `T42B REG`, `T42B FRESH`): блок дає частину A/B. Викреслений рядок = не робити.
- **`CNC T<NN> TVC`** — споти (`compo`): `nazwa spotu` (`REG_T41A_1`, `FRESH_T41A_1`, `GANG_T41A_1`), `produkt 1/2/3(/4)`, дата здачі, примітки («(DN)» = Dzień Nauczyciela). Порядок продуктів у назві проєкту = порядок колонок.
- Інші вкладки: `FESTIWAL WĘDLIN T<NN> TVC` + `FESTIWAL WĘDLINY T<NN> oferty` (написання різне), `FESTIWAL NABIAŁU T<NN> TVC|oferty`, `WEEKEND T<NN>C TVC|oferty`, `OSTATNI DM T<NN>A …`, `10-ty miesiąca T<NN> …`, `CNC T<NN> … _ŚNIEGOWCE`, `CNC XMAS T<NN> TVC`. У фестивалях UWAGI: лінк на zip агенції `http://download.agencjadart.com/file/r_<дата>_<час>.zip` або «wizki z 37 festiwal wędlin» (борд з фестивалю T37).
- Таблиця не завжди актуальна (агенція оновлює пізно): звіряй з `client`, `dmp`, `output`.

## Три шоу CNC
- **REG** — звичайні оферти, 2 споти на частину (`_1_`, `_2_`).
- **FRESH** — м'ясо, риба + іноді оферта з REG.
- **GANG** — овочі й фрукти (Świeżaki).
Фестивалі й бампери в інших вкладках/запитах.

## Корені проєктів на X:
- REG і FRESH: `X:\BiedronkaPricesOnGoing2026_231510\vfx\shots\2026\NISKIE CENY\W<NN>\{dmp,compo}` і `…\2026\FRESH\W<NN>`; клієнт `…\client\{NISKIE CENY,FRESH}\YYYYMMDD_CENOWKI\HHMM` і `…_WIZKI\<Назва>`; вихід бордів `…\output\NISKIE_CENY|FRESH\YYYYMMDD\<project>\`; копія `_Alpha` у `…\vfx\_out\Plansze_Do_Spotu\<ШОУ>\W<NN>\` (її підхоплює IMPORT-скрипт); аудіо `…\audio\YYYYMMDD\`; кадри спотів `…\finals\T<NN>\`.
- Świeżaki: `X:\BiedronkaSwiezaki2026_231584`.
- Фестивалі: `X:\BiedronkaZawszeNiskieCeny2026_232084` (`FESTIWAL_NABIALU`, `FESTIWAL_WEDLIN`; фото пачок `client\YYYYMMDD_WIZKI\`).
- Weekend: `X:\BiedronkaWeekend2026_231673` (`vfx\shots\W<NN>\dmp`, вихід `vfx\_out\W<NN>\`).

## Борд = три PNG
`_Alpha` (продукт на альфі), `_Blat_Tlo` (стіл + фон), `_Full` (як виглядає). Версії ростуть від правок (v01 іде агенції першою). У PSD агенції ці PNG вбудовані шарами `…_Alpha` і `…_Blat_Tlo` (видно, яку версію борду взяла агенція). Перенос: `carry-over.md`.
