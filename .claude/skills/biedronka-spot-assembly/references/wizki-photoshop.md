# Фото пачок від агенції → PSD скриптом Photoshop

Агенція надсилає фото/візуалізації пачок (у таблиці «wizki»; JPG/PNG/TIFF, іноді з PSD) архівами transfernow. Їх зберігають у `client`, розпаковують і обробляють скриптом Photoshop; результат (PSD з маскою в смарт-об'єкті) імпортується в AE (кнопка PSD, `import_psd_products.jsx`) і йде в борд (`dmp`). Терміни: глосарій `D:\Claude\Orka\biedronka-glossary.md` (тут «wizka» = фото пачки). Для 2027 перше джерело фото пачок — база `X:\BiedronkaMojaMaWiecej2027_233050\vfx\assets\PRODUKTY\WIZKI_PNG_PSD\`.

## Структура в `client`
Корінь за шоу (користувач, 30.09.2026):
- REG: `X:\BiedronkaPricesOnGoing2026_231510\client\NISKIE CENY`
- FRESH: `X:\BiedronkaPricesOnGoing2026_231510\client\FRESH`
- фестивалі (FN/FW): `X:\BiedronkaZawszeNiskieCeny2026_232084\client`
Усередині: `YYYYMMDD_WIZKI\<Назва>\` (дата = день завантаження; назва латиницею без діакритики: `Losos`, `Kielbasa`, `Krewetki`). Підпапка `HHMM` лише для цінівок (`YYYYMMDD_CENOWKI\HHMM\`); старі `HHMM` у `_WIZKI` — не схема. У підпапці архів (`<ім'я>_TransferNow-<id>.zip`) і вийняті файли (іноді у вкладеній `TransferNow-<id>\`).

## Завантаження з лінка таблиці
Лише за командою і після «так» з назвою, джерелом і розміром; капчі та умови робить користувач. Claude in Chrome вимкнений в організації, тож скачує користувач або інший дозволений шлях; файл у `Downloads` без згоди не видаляти. Після: перевірити вміст zip (`ZipFile.OpenRead`), скопіювати в цільову папку з MD5, розпакувати поруч.

## Скрипт
`C:\Program Files\Adobe\Adobe Photoshop 2026\Presets\Scripts\ps_path_mask_script.js` (File > Scripts; копія для обміну між ПК в `<OneDrive>\_scripts_\photoshop`). Питає папку (`Folder.selectDialog`) і обробляє `png/jpg/jpeg/tif/tiff` цієї папки (без вкладених):
1. Є path: останній path → виділення → маска шару.
2. Path нема: альфа-канал → маска; або прозорість PNG без маски; або `Select Subject` (хмарний, фолбек на локальний).
3. Шар з маскою в смарт-об'єкт, полотно обрізається по масці (`CROP_PADDING = 0`).
4. Зберігає `<ім'я>.psd` поруч з оригіналом.
5. Проблемні (ERROR) і після `Select Subject` лишає відкритими; вже відкриті пропускає.
**Необроблене** = зображення без PSD з тим самим ім'ям у тій самій папці (користувач інколи перейменовує PSD: тоді дивитись вручну).

## Запуск скрипта з Claude (перевірено 02.10.2026, лише за командою)
COM Photoshop не зареєстрований. Робочий шлях: **копія** скрипта в scratchpad (оригінал не чіпати), у копії `Folder.selectDialog(...)` → `new Folder("X:/…/<папка>")` і фінальний `alert(message)` → запис у лог-файл, зберегти UTF-8 з BOM `.jsx`, `Start-Process "C:\Program Files\Adobe\Adobe Photoshop 2026\Photoshop.exe" -ArgumentList '"<шлях>.jsx"'`. Запущений Photoshop виконує скрипт сам, ~2 с на файл; результат у лозі й у папці. Приклад: `client\FRESH\20261002_WIZKI\Krewetki`: 2 JPG з path → PSD (152 і 84 МБ). Деякі пачки після скрипта ще потребують ручної роботи (Asia Flavours tempura): це робить користувач.
