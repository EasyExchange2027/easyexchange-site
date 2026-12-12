# Translation brief: EasyExchange, French → English

EasyExchange is a free guide to KEDGE Business School exchange programmes, written by students for students.
Audience: international and French students. Tone: friendly, clear and direct. Address the reader as "you".
Use British English spelling (programme, organise, favourite).

## Input and output
- Input: a JSON list of `{"fr": "...", "en": "", "page": "..."}`. `page` is only context, to tell which page the segment is on.
- Output: the same list with `en` filled in, in the same order. Write it in parts, rewriting the full file every ~150 segments, so that an interruption loses nothing.
- Check at the end that it parses with `python3 -c "import json;json.load(open(...))"`. Also check that every `en` contains exactly the same tags as its `fr` (see below).

## Tags: never break them
- `<1>…</1>`, `<2>…</2>` and `<3/>` stand for the original HTML tags (links, bold, icons). Keep every one, with the same numbers, and wrap the matching words in them. You may move a tag pair if the English word order needs it. Never add a tag, delete one or renumber them.
- Keep HTML entities such as `&amp;`, `&nbsp;` and `&#x27;` as they are; they may be written in their decoded form (`'`).

## What to translate, and what to leave alone
- Translate everything into natural English, without word-for-word calques.
- Never translate: school and university names (University of Porto, Universidad Austral…), names of people, names of programmes and degrees given in their original language, URLs, e-mail addresses, `EasyExchange`, `KEDGE`, `KEDGE Business School`, or accreditation acronyms (AACSB, EQUIS, AMBA). Keep `Triple couronne` as "Triple Crown".
- Translate country, city and region names into their English form: Japon → Japan, Pays-Bas → Netherlands, Corée du Sud → South Korea, Séoul → Seoul, Pékin → Beijing, Royaume-Uni → United Kingdom, Amérique Latine → Latin America, Afrique & Moyen-Orient → Africa & Middle East, Océanie → Oceania.
- If a segment needs no translation (a proper name, a number), copy it into `en` unchanged.

## Site glossary (use these consistently)
- Destinations → Destinations · Comparateur → Comparison tool · Quiz → Quiz · Liste de vœux → Wishlist
- Le projet → The project · L'équipe → The team · Mon espace → My space · Accueil → Home
- Témoigner / Partager mon expérience / Partage ton expérience → Share your experience
- Témoignage(s) → Testimonial(s) / student story · Lire les témoignages → Read the testimonials
- Rechercher → Search · Ajouter à mes favoris → Add to my favourites · Favoris → Favourites
- Découvrir l'école → Discover the school · Fiche (de l'école) → School profile
- Avant de partir (en X) → Before you leave (for X) · Son histoire → Its story
- Carte d'identité → ID card · Ce qui la rend unique → What makes it unique · Ils y sont passés → Notable alumni
- Reconnaissance (accréditations et classements) → Recognition (accreditations and rankings)
- Affectation → placement (the exchange destination you are assigned) · Vœux → choices / wishes
- Semestre d'échange → exchange semester · Année de césure → gap year · Logement → housing / accommodation
- Programme Grande École (PGE) → keep "Programme Grande École (PGE)" · licence → bachelor's degree · master → master's degree
- Établissement → institution · Faculté → faculty · École → school
- Mentions légales → Legal notice · CGU → Terms of use · Confidentialité → Privacy
- Aller au contenu → Skip to content

## History stories (« Son histoire » scenes, taglines)
These are short stories with an epic, cinematic tone, written in the present tense. Keep the rhythm, the present tense and the drama. Do not add or remove any fact, number, date or name.

## Student testimonials
Translate faithfully and keep the student's voice, including their humour, informality and opinions. Do not correct, soften or add anything. Prices stay in their currency (e.g. "450 €" → "€450"). Use English number formats (1 200 → 1,200; 3,5 → 3.5).

## Your final answer
The number of segments translated, plus any doubts, one line each.
