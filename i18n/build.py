"""Version anglaise d'EasyExchange, générée à partir des pages françaises.

  python3 i18n/build.py extract   -> i18n/todo.json : segments français pas encore traduits
  python3 i18n/build.py build     -> régénère tout le dossier en/ à partir de i18n/en.json

  python3 i18n/build.py merge     -> ajoute les traductions de todo.json à en.json (repères vérifiés)
  python3 i18n/build.py test      -> vérifie le découpage et le recollage des balises

Le français reste la source. Après une modification du site : extract, traduire todo.json
(remplir les « en »), merge, puis build. Un segment non traduit reste en français.
Dans un segment, <1>…</1> et <2/> remplacent les balises d'origine (liens, gras, icônes) :
la traduction doit garder ces repères.
"""
import sys, re, json, html, pathlib, shutil

ROOT = pathlib.Path(__file__).resolve().parent.parent
I18N = ROOT / 'i18n'
BASE = 'https://easyexchange.fr/'
SKIP_DIRS = {'en', 'i18n', 'admin', '.git', '.impeccable', '.ruff_cache', 'assets', 'img'}
INLINE = {'a', 'b', 'strong', 'em', 'i', 'span', 'small', 'br', 'code', 'sup', 'sub', 'abbr', 'kbd', 'u',
          'mark', 'time', 'q', 's', 'wbr', 'img', 'svg', 'bdi', 'cite', 'del', 'ins', 'data', 'var'}
RAW = {'script', 'style', 'svg'}
ATTRS = ('alt', 'title', 'aria-label', 'placeholder', 'aria-description')
TOK = re.compile(r'<!--.*?-->|<svg\b.*?</svg>|<script\b.*?</script>|<style\b.*?</style>|<[^>]+>|[^<]+', re.S)
LETTER = re.compile(r'[A-Za-zÀ-ÿ]{2}')

def pages():
    for p in sorted(ROOT.rglob('*.html')):
        rel = p.relative_to(ROOT)
        if rel.parts[0] in SKIP_DIRS or rel.name.startswith('_') or rel.name.startswith('email-'): continue
        s = p.read_text(encoding='utf-8')
        if 'http-equiv="refresh"' in s: continue  # anciennes adresses : simples redirections
        yield rel, s

def tagname(t):
    m = re.match(r'</?\s*([a-zA-Z0-9-]+)', t)
    return m.group(1).lower() if m else ''

def runs(s):
    """Découpe le HTML en morceaux ; renvoie la liste des tokens et les plages (début, fin) des segments de texte."""
    toks = TOK.findall(s)
    out, cur, in_head_title = [], [], False
    def flush():
        if cur:
            out.append((cur[0], cur[-1] + 1)); cur.clear()
    for i, t in enumerate(toks):
        if t.startswith('<'):
            n = tagname(t)
            if t.startswith('<!--') or n in ('script', 'style'):
                flush(); continue
            if n in INLINE and not t.startswith('<!'):
                cur.append(i); continue
            flush()
        else:
            cur.append(i)
    flush()
    return toks, out

def key_of(parts):
    """Segment -> (clé avec repères numérotés, liste des balises d'origine)."""
    tags, k, stack = [], [], []
    for t in parts:
        if t.startswith('<'):
            n = tagname(t)
            if t.startswith('</'):
                num = stack.pop() if stack else 0
                k.append(f'</{num}>')
            elif t.endswith('/>') or n in ('br', 'img', 'wbr', 'svg'):
                tags.append(t); k.append(f'<{len(tags)}/>')
            else:
                tags.append(t); stack.append(len(tags)); k.append(f'<{len(tags)}>')
        else:
            k.append(t)
    key = re.sub(r'\s+', ' ', ''.join(k)).strip()
    return key, tags

def segments(s):
    """Tous les segments traduisibles d'une page : (clé, remplaçant(trad) -> html)."""
    toks, rs = runs(s)
    segs = []
    for a, b in rs:
        parts = toks[a:b]
        text = ''.join(x for x in parts if not x.startswith('<'))
        if not LETTER.search(html.unescape(text)): continue
        # retire les balises en bord de segment qui ne contiennent pas de texte (icônes)
        while parts and parts[0].startswith('<') and (tagname(parts[0]) in ('svg', 'img', 'br') or parts[0].startswith('</')) and a < b:
            a += 1; parts = toks[a:b]
        while parts and parts[-1].startswith('<') and (tagname(parts[-1]) in ('svg', 'img', 'br')) and a < b:
            b -= 1; parts = toks[a:b]
        lead = re.match(r'\s*', parts[0]).group(0) if parts and not parts[0].startswith('<') else ''
        trail = re.search(r'\s*$', parts[-1]).group(0) if parts and not parts[-1].startswith('<') else ''
        key, _ = key_of(parts)
        if LETTER.search(html.unescape(re.sub(r'</?\d+/?>', '', key))):
            segs.append((a, b, key, parts, lead, trail))
    return toks, segs

def fill(tr, parts):
    """Remet les balises d'origine à la place des repères de la traduction."""
    opens, closes, single = {}, {}, {}
    n, stack, orphans = 0, [], []  # orphans : balises fermantes ouvertes avant le segment (repère </0>)
    for t in parts:
        if not t.startswith('<'): continue
        nm = tagname(t)
        if t.startswith('</'):
            if stack: closes[stack.pop()] = t
            else: orphans.append(t)
        elif t.endswith('/>') or nm in ('br', 'img', 'wbr', 'svg'):
            n += 1; single[n] = t
        else:
            n += 1; opens[n] = t; stack.append(n)
    def rep(m):
        num = int(m.group(2))
        if num == 0: return orphans.pop(0) if orphans else ''
        if m.group(3): return single[num]
        return closes[num] if m.group(1) else opens[num]
    return re.sub(r'<(/?)(\d+)(/?)>', rep, tr)

ATTR_RE = re.compile(r'(\s(?:' + '|'.join(ATTRS) + r')=")([^"]*)(")')
META_RE = re.compile(r'(<meta\s+(?:name|property)="(?:description|og:title|og:description|twitter:title|twitter:description)"\s+content=")([^"]*)(")')

def attr_values(s):
    s2 = re.sub(r'<svg\b.*?</svg>|<script\b.*?</script>|<style\b.*?</style>', '', s, flags=re.S)
    vals = [m.group(2) for m in ATTR_RE.finditer(s2)] + [m.group(2) for m in META_RE.finditer(s2)]
    return [v for v in vals if LETTER.search(html.unescape(v))]

def norm(v): return re.sub(r'\s+', ' ', html.unescape(v)).strip()

def extract():
    D = load()
    todo, seen = {}, set()
    for rel, s in pages():
        _, segs = segments(s)
        for *_, key, parts, lead, trail in segs:
            if key not in D and key not in seen: seen.add(key); todo[key] = str(rel)
        for v in attr_values(s):
            k = norm(v)
            if k not in D and k not in seen: seen.add(k); todo[k] = str(rel)
    (I18N / 'todo.json').write_text(json.dumps([{'fr': k, 'en': '', 'page': p} for k, p in todo.items()], ensure_ascii=False, indent=1), encoding='utf-8')
    words = sum(len(re.sub(r'</?\d+/?>', ' ', k).split()) for k in todo)
    print(f'{len(todo)} segments à traduire ({words} mots) -> i18n/todo.json')

def load():
    p = I18N / 'en.json'
    return json.loads(p.read_text(encoding='utf-8')) if p.exists() else {}

import posixpath
URL_ATTR = re.compile(r'(\s(?:href|src|data-src|poster|action)=")([^"]*)(")')

def page_url(rel):  # chemin public d'une page : universites/x/index.html -> universites/x/
    r = str(rel).replace('\\', '/')
    return '' if r == 'index.html' else r[:-len('index.html')] if r.endswith('/index.html') else r

def rewrite_urls(s, rel, mirrored):
    """Dans une page anglaise : les liens vers des pages traduites restent dans en/, le reste (images, styles…) remonte à la racine."""
    here = posixpath.dirname(str(rel))
    def fix(m):
        u = m.group(2)
        if not u or re.match(r'[a-z]+:|#|//|data:', u) or u.startswith('/'): return m.group(0)
        path = re.split(r'[?#]', u)[0]
        target = posixpath.normpath(posixpath.join(here, path)) if path else here
        if target == '.': target = ''
        if path.endswith('/') or path in ('', '.', './') or target in mirrored or target + '/' in mirrored:
            t = (target + '/' if target and not target.endswith('.html') else target)
            if t in mirrored or t + 'index.html' in mirrored or target == '' or (t.rstrip('/') + '/index.html') in mirrored:
                return m.group(0)
        if target.startswith('assets/') and target.endswith('.js'): return m.group(0)  # scripts anglais : en/assets/
        return m.group(1) + '../' + u + m.group(3)
    return URL_ATTR.sub(fix, s)

# Langues du menu : (code, dossier, drapeau, nom dans sa langue). Ajouter une langue = une ligne ici + son dictionnaire.
LANGS = [('fr', '', 'fr', 'Français'), ('en', 'en/', 'gb', 'English')]
LANG_BTN = re.compile(r'<details class="lang-menu">.*?</details>\s*|<a class="lang-btn"[^>]*>.*?</a>\s*', re.S)

def switcher(s, rel, to_en):
    # to_en=True : page française (on y est en « fr ») ; False : page anglaise
    root = re.search(r'data-root="([^"]*)"', s)
    root = root.group(1) if root else ''
    site = root if to_en else root + '../'  # racine du site, quelle que soit la langue de la page
    cur = 'fr' if to_en else 'en'
    url = page_url(rel)
    flag = lambda f: f'<img src="{site}assets/flags/{f}.svg" alt="" width="20" height="20">'
    c = next(l for l in LANGS if l[0] == cur)
    items = ''.join(
        f'<li><a href="{site}{d}{url}" hreflang="{code}" lang="{code}"' + (' aria-current="true"' if code == cur else '') + f'>{flag(f)}{name}</a></li>'
        for code, d, f, name in LANGS)
    menu = (f'<details class="lang-menu"><summary class="lang-btn" aria-label="{"Langue : " if to_en else "Language: "}{c[3]}" title="{"Changer de langue" if to_en else "Change language"}">'
            f'{flag(c[2])}{cur.upper()}<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></summary>'
            f'<ul>{items}</ul></details>')
    s = LANG_BTN.sub('', s)
    # EasyExchange : le menu se place dans .hdr-actions, juste avant le bouton « Témoigner »
    return s.replace('<a class="btn btn-primary btn-sm hdr-cta"', menu + '\n    <a class="btn btn-primary btn-sm hdr-cta"', 1)

def alternates(s, rel, to_en=False):
    # Régénère canonical + hreflang depuis BASE à chaque build (suit un changement de domaine).
    url = page_url(rel)
    canon = f'<link rel="canonical" href="{BASE}{"en/" if to_en else ""}{url}">'
    alt = (f'<link rel="alternate" hreflang="fr" href="{BASE}{url}"><link rel="alternate" hreflang="en" href="{BASE}en/{url}">'
           f'<link rel="alternate" hreflang="x-default" href="{BASE}{url}">')
    # retire canonical + alternates existants (avec les sauts de ligne autour), puis réinsère à neuf
    s = re.sub(r'\n*(?:<link rel="alternate" hreflang="[^"]*" href="[^"]*">)+\n*', '', s)
    if '<link rel="canonical"' in s:
        return re.sub(r'<link rel="canonical" href="[^"]*">', lambda m: canon + '\n' + alt, s, count=1)
    return re.sub(r'(</title>)', lambda m: m.group(1) + '\n' + canon + '\n' + alt, s, count=1)  # pages sans canonical : après <title>

def translate_page(s, rel, D, mirrored, miss):
    toks, segs = segments(s)
    out, last = [], 0
    for a, b, key, parts, lead, trail in segs:
        out.append(''.join(toks[last:a]))
        tr = D.get(key)
        if tr is None:
            miss[key] = str(rel); out.append(lead + ''.join(parts).strip() + trail)
        else:
            out.append(lead + fill(tr, parts) + trail)
        last = b
    out.append(''.join(toks[last:]))
    s = ''.join(out)
    def tattr(m):
        k = norm(m.group(2))
        if not LETTER.search(k): return m.group(0)
        tr = D.get(k)
        if tr is None: miss[k] = str(rel); return m.group(0)
        return m.group(1) + html.escape(tr, quote=True) + m.group(3)
    head, body = s.split('<body', 1) if '<body' in s else (s, '')
    # attributs hors <svg>/<script> : on protège ces blocs
    def protect(x, f):
        parts = re.split(r'(<svg\b.*?</svg>|<script\b.*?</script>|<style\b.*?</style>)', x, flags=re.S)
        return ''.join(p if i % 2 else f(p) for i, p in enumerate(parts))
    s = protect(s, lambda x: META_RE.sub(tattr, ATTR_RE.sub(tattr, x)))
    s = s.replace('<html lang="fr"', '<html lang="en"', 1).replace('"inLanguage": "fr"', '"inLanguage": "en"')
    url = page_url(rel)
    s = s.replace(f'href="{BASE}{url}"', f'href="{BASE}en/{url}"').replace(f'content="{BASE}{url}"', f'content="{BASE}en/{url}"')
    s = alternates(s, rel, to_en=True)
    s = rewrite_urls(s, rel, mirrored)
    return switcher(s, rel, False)

GLOBE_DATA = re.compile(r'(<script[^>]*id="globe-countries"[^>]*>)(.*?)(</script>)', re.S)

def globe_data_en(js):
    # noms de pays affichés dans l'infobulle du globe ; le slug « s » reste français (ancre /temoignages/#c-...)
    C = json.loads((I18N / 'pays-en.json').read_text(encoding='utf-8'))
    d = json.loads(js)
    for v in d.values():
        if isinstance(v, dict) and 'n' in v: v['n'] = C.get(v['n'], v['n'])
    return json.dumps(d, ensure_ascii=False, separators=(',', ':'))

ASSET_REF = re.compile(r'(assets/[\w-]+\.(?:css|js))(?:\?v=\w+)?"')

def asset_version():
    # empreinte des styles/scripts : change à chaque modification, pour que les navigateurs ne gardent pas l'ancienne version en cache
    import hashlib
    h = hashlib.sha1()
    for f in sorted((ROOT / 'assets').glob('*.css')) + sorted((ROOT / 'assets').glob('*.js')) + [I18N / 'js-en.json']:
        if f.exists(): h.update(f.read_bytes())
    return h.hexdigest()[:8]

# Menu de langue en <details> : fermeture au clic extérieur et à Échap (natif sinon). Injecté une fois avant </body>.
MENU_JS = ('<script>document.addEventListener("click",e=>document.querySelectorAll("details.lang-menu[open]").forEach(d=>{if(!d.contains(e.target))d.open=false}));'
           'document.addEventListener("keydown",e=>{if(e.key==="Escape")document.querySelectorAll("details.lang-menu[open]").forEach(d=>{d.open=false;d.querySelector("summary").focus()})});</script>')

def menu_js(s):
    if 'details.lang-menu[open]' in s: return s  # idempotent
    return s.replace('</body>', MENU_JS + '</body>', 1)

def build():
    D = load()
    P = list(pages())
    mirrored = {str(r) for r, _ in P}
    out = ROOT / 'en'
    if out.exists(): shutil.rmtree(out)
    miss = {}
    v = asset_version()
    for rel, s in P:
        # page française : liens hreflang + menu de langue + version des styles/scripts (idempotent)
        fr = menu_js(ASSET_REF.sub(lambda m: f'{m.group(1)}?v={v}"', switcher(alternates(s, rel), rel, True)))
        if fr != s: (ROOT / rel).write_text(fr, encoding='utf-8')
        en = translate_page(LANG_BTN.sub('', fr), rel, D, mirrored, miss)  # sans le bouton : les segments restent ceux du dictionnaire
        en = GLOBE_DATA.sub(lambda m: m.group(1) + globe_data_en(m.group(2)) + m.group(3), en)
        dst = out / rel; dst.parent.mkdir(parents=True, exist_ok=True); dst.write_text(en, encoding='utf-8')
    build_assets(D, out)
    print(f'{len(P)} pages anglaises générées dans en/ ; {len(miss)} segments encore en français')
    (I18N / 'manquants.json').write_text(json.dumps(miss, ensure_ascii=False, indent=1), encoding='utf-8')

# Scripts : copie dans en/assets/ avec les textes affichés remplacés via i18n/js-en.json
def build_assets(D, out):
    (out / 'assets').mkdir(parents=True, exist_ok=True)
    J = json.loads((I18N / 'js-en.json').read_text(encoding='utf-8')) if (I18N / 'js-en.json').exists() else {}
    lost = []  # phrase JS modifiée sans sa traduction : la version anglaise afficherait du français
    for js in sorted((ROOT / 'assets').glob('*.js')):
        t = js.read_text(encoding='utf-8')
        for pair in J.get(js.name, []):
            if pair['fr'] not in t: lost.append(js.name + ' : ' + pair['fr'][:60]); continue
            t = t.replace(pair['fr'], pair['en'])
        (out / 'assets' / js.name).write_text(t, encoding='utf-8')
    if lost: sys.exit('Traductions JS introuvables (mettre à jour i18n/js-en.json) :\n  ' + '\n  '.join(lost))

def merge(path=None):
    """Ajoute les traductions d'un fichier [{fr, en}] (todo.json rempli) à en.json.
    Refuse une traduction dont les repères <n> ne sont pas exactement ceux du français."""
    import collections
    reperes = lambda t: collections.Counter(re.findall(r'</?\d+/?>', t))
    D = load(); ok, refus = 0, []
    for it in json.loads(pathlib.Path(path or I18N / 'todo.json').read_text(encoding='utf-8')):
        fr, en = it.get('fr', ''), (it.get('en') or '').strip()
        if not en: continue
        if reperes(fr) != reperes(en): refus.append(fr); continue
        D[fr] = en; ok += 1
    (I18N / 'en.json').write_text(json.dumps(D, ensure_ascii=False, indent=0, sort_keys=True), encoding='utf-8')
    print(f'{ok} traductions ajoutées, {len(refus)} refusées (repères différents)')
    for fr in refus[:20]: print('  refusé :', fr[:90])

def test():
    """Vérifie que le découpage en segments et le recollage des balises restent justes."""
    def aller_retour(h, tr):
        toks, segs = segments(h)
        a, b, key, parts, lead, trail = segs[0]
        return key, ''.join(toks[:a]) + lead + fill(tr(key), parts) + trail + ''.join(toks[b:])
    # lien et gras gardés, numérotés dans l'ordre
    key, out = aller_retour('<p>Va <a href="x/">ici</a> et <b>là</b>.</p>', lambda k: k.replace('Va', 'Go').replace('ici', 'here').replace(' et ', ' and ').replace('là', 'there'))
    assert key == 'Va <1>ici</1> et <2>là</2>.', key
    assert out == '<p>Go <a href="x/">here</a> and <b>there</b>.</p>', out
    # balise orpheline et balise seule (br) restituées
    key, out = aller_retour('<p>Un<br>deux</p>', lambda k: k.replace('Un', 'One').replace('deux', 'two'))
    assert key == 'Un<1/>deux' and out == '<p>One<br>two</p>', (key, out)
    # le bouton de langue est retiré avant traduction : il ne doit pas changer les clés
    assert LANG_BTN.sub('', '<details class="lang-menu"><summary>x</summary></details>\n    <a>y</a>') == '<a>y</a>'
    # EasyExchange : alternates() ajoute un canonical aux pages qui n'en ont pas, puis les liens hreflang
    a = alternates('<head><title>T</title></head>', pathlib.Path('le-projet/index.html'))
    assert f'<link rel="canonical" href="{BASE}le-projet/">' in a and 'hreflang="x-default"' in a, a
    assert a.count('<link rel="canonical"') == 1, a  # pas de doublon sur une page déjà traitée
    assert alternates(a, pathlib.Path('le-projet/index.html')).count('<link rel="canonical"') == 1
    print('tests OK')

if __name__ == '__main__':
    cmd = {'extract': extract, 'build': build, 'merge': merge, 'test': test}[sys.argv[1]]
    cmd(*sys.argv[2:])
