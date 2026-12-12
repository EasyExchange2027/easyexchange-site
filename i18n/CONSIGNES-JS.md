# Brief: translating the interface text inside the JavaScript files (French → English)

The English site (`en/`) loads copies of the scripts from `assets/*.js`. In those copies, a build script replaces
French text with English text using a list of pairs. You write that list. You must NOT edit the JS files.

## Output
A JSON file `{"<file name>.js": [{"fr": "...", "en": "..."}, ...], ...}`, where each `fr` is an exact substring of that file.
The build script replaces **every** occurrence of `fr` with `en`, in the order of the list.

## Rules
1. Translate only the text a visitor sees or hears: element text in HTML templates, `textContent`/`innerHTML` strings,
   `aria-label`, `title`, `placeholder` and `alt` values, alerts, messages and quiz questions/answers/explanations,
   and date or number wording.
2. Never change anything the code uses as a value: object keys, `localStorage` keys, CSS classes, ids, `data-*`
   names, URLs, API field names, `===` comparisons, `switch` cases, regexes, or values sent to the server (`action: 'submit'`…).
   If a French word is used BOTH as a key or comparison value AND as displayed text (e.g. a country or region name
   that the code compares with `data-s` or with data from search.json), do NOT translate it. List it in `doubts` instead.
3. Make each `fr` long enough to be unique and unambiguous: include the surrounding quotes or tags, e.g.
   `">Annuler</button>` → `">Cancel</button>`. Always copy the exact characters, including typographic apostrophes (’)
   and non-breaking spaces. Make sure each `fr` really appears in the file. Check with Python
   (`fr in open(f).read()`) and count how often it appears.
4. Keep the JS valid. Inside a '…' string, an English apostrophe must be written \' or as the typographic ’;
   use ’ in visible text. Keep `${…}` expressions exactly as they are.
5. Tone: friendly and direct, addressing the reader as "you", in British English. Glossary: Liste de vœux → Wishlist ·
   Favoris → Favourites · Comparateur → Comparison tool · Témoigner → Share your experience · Mon espace → My space ·
   Affectation → placement · Pays → Country · Université(s) → University/Universities · Témoignage → Testimonial.
   Country and region names should be translated into English only where they are display-only (see rule 2).
6. Dates: if the code uses `toLocaleDateString('fr-FR'…)` or `'fr'` for formatting, you may replace that locale with
   `'en-GB'` only if the result is only displayed.
7. Ignore code comments (// …).

## Final answer
Pairs per file, plus the list of doubts (strings you left in French because they are also used as values), one line each.
