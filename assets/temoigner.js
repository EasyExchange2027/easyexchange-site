/* Questionnaire de témoignage intégré : les réponses sont envoyées au formulaire Google existant. */
(() => {
  const form = document.querySelector('.qform');
  if (!form) return;
  const steps = [...form.querySelectorAll('.qs[data-step]')].filter(s => /^\d+$/.test(s.dataset.step));
  const N = steps.length;
  const $prev = form.querySelector('[data-prev]'), $next = form.querySelector('[data-next]');
  const $nav = form.querySelector('.qnav2'), $bar = form.querySelector('.qbar-track i'), $n = form.querySelector('.qbar-n b');
  const $save = form.querySelector('.qsave'), $legal = form.querySelector('.qlegal');
  const KEY = 'ee-temoignage-v1';
  const EN = (document.documentElement.lang || '').toLowerCase().startsWith('en');
  const NEXT_HTML = $next.innerHTML;
  const SEND_HTML = NEXT_HTML.replace('Continuer', 'Envoyer mon témoignage');
  let cur = 0, sending = false, timer = null;

  const store = {
    get() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } },
    set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); return true; } catch (e) { return false; } },
    del() { try { localStorage.removeItem(KEY); } catch (e) {} }
  };
  const fold = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

  /* ---------- étapes ---------- */
  function show(i, focus) {
    cur = i;
    steps.forEach((s, k) => { s.hidden = k !== i; });
    $prev.hidden = i === 0;
    $next.innerHTML = i === N - 1 ? SEND_HTML : NEXT_HTML;
    $n.textContent = i + 1;
    $bar.style.width = ((i + 1) / N * 100) + '%';
    if (focus) {
      const top = form.getBoundingClientRect().top + scrollY - 100;
      if (Math.abs(scrollY - top) > 40) scrollTo({ top, behavior: 'smooth' });
      const h = steps[i].querySelector('h2'); if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
    }
    if (focus) save();
  }

  /* ---------- validation ---------- */
  function err(q, msg) { q.classList.toggle('bad', !!msg); const p = q.querySelector('.fq-err'); if (p) p.textContent = msg || ''; }
  /* questions conditionnelles : data-if="nom=valeur" (ex. l'e-mail n'apparaît que si on accepte d'être recontacté) */
  function syncIf() {
    form.querySelectorAll('.fq[data-if]').forEach(q => {
      const [n, v] = q.dataset.if.split('=');
      const c = form.querySelector('input[name="' + n + '"]:checked');
      const on = !!c && c.value === v;
      q.hidden = !on;
      if (!on) { q.querySelectorAll('input, textarea').forEach(el => { if (el.type !== 'radio' && el.type !== 'checkbox') el.value = ''; }); err(q, ''); }
    });
  }
  form.addEventListener('change', syncIf);
  function check(q) {
    if (q.hidden) return err(q, ''), true;
    const k = q.dataset.k, req = q.dataset.req === '1';
    if (k === 'radio' || k === 'check' || k === 'rating') {
      const on = [...q.querySelectorAll('input[type=radio]:checked, input[type=checkbox]:checked')];
      if (req && !on.length) return err(q, k === 'rating' ? 'Choisis une note de 1 à 5.' : 'Choisis une réponse.'), false;
      const o = q.querySelector('.fq-other');
      if (o && on.some(x => 'other' in x.dataset) && !o.value.trim()) return err(q, 'Précise ta réponse.'), false;
      return err(q, ''), true;
    }
    const inp = k === 'uni' ? q.querySelector('input[type=hidden]') : q.querySelector('.fq-in');
    const v = (inp.value || '').trim();
    if (k === 'uni' && !v && q.querySelector('.uni-in').value.trim()) return err(q, (EN ? 'Pick your university from the list (or the “not in the list” option).' : 'Choisis ton université dans la liste (ou l’option « pas dans la liste »).')), false;
    if (req && !v) return err(q, k === 'uni' ? (EN ? 'Pick your university from the list (or the “not in the list” option).' : 'Choisis ton université dans la liste (ou l’option « pas dans la liste »).') : 'Ce champ est obligatoire.'), false;
    if (v && k === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return err(q, 'Indique une adresse e-mail valide.'), false;
    if (v && k === 'number' && !/^\d+([.,]\d+)?$/.test(v.replace(/\s/g, ''))) return err(q, 'Indique un nombre (en euros).'), false;
    return err(q, ''), true;
  }
  function checkStep(i) {
    const bad = [...steps[i].querySelectorAll('.fq')].filter(q => !check(q));
    if (bad.length) {
      const f = bad[0].querySelector('input:not([type=hidden]), textarea');
      bad[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (f) setTimeout(() => f.focus({ preventScroll: true }), 300);
    }
    return !bad.length;
  }
  form.addEventListener('change', ev => { const q = ev.target.closest('.fq'); if (q && q.classList.contains('bad')) check(q); });
  form.addEventListener('input', ev => { const q = ev.target.closest('.fq'); if (q && q.classList.contains('bad')) check(q); });

  /* ---------- « Autre » et étoiles ---------- */
  const LBL = ['', 'Décevant', 'Bof', 'Correct', 'Très bien', 'Exceptionnel'];
  function syncOther(q) {
    const o = q.querySelector('.fq-other'); if (!o) return;
    const on = q.querySelector('input[data-other]').checked;
    o.hidden = !on; if (!on) o.value = '';
  }
  function syncRate(q) {
    const c = q.querySelector('input:checked'), v = c ? +c.value : 0;
    q.querySelectorAll('.st').forEach((s, k) => s.classList.toggle('on', k < v));
    q.querySelector('.rate-lbl').textContent = v ? v + '/5 · ' + LBL[v] : '';
  }
  form.querySelectorAll('.fq').forEach(q => {
    if (q.querySelector('.fq-other')) q.addEventListener('change', ev => { syncOther(q); if ('other' in ev.target.dataset && ev.target.checked) q.querySelector('.fq-other').focus(); });
    if (q.dataset.k === 'rating') {
      q.addEventListener('change', () => syncRate(q));
      const sts = [...q.querySelectorAll('.st')];
      sts.forEach((s, k) => {
        s.addEventListener('mouseenter', () => sts.forEach((x, j) => x.classList.toggle('hov', j <= k)));
        s.addEventListener('mouseleave', () => sts.forEach(x => x.classList.remove('hov')));
      });
    }
  });

  /* ---------- université (liste de recherche) ---------- */
  let UNIS = [];
  try { UNIS = JSON.parse(document.getElementById('uni-data').textContent); } catch (e) {}
  UNIS.forEach(u => { u.k = fold(u.n + ' ' + u.f + ' ' + u.c + ' ' + u.r); });
  const uq = form.querySelector('.fq[data-k=uni]');
  const uIn = uq.querySelector('.uni-in'), uHid = uq.querySelector('input[type=hidden]'), uList = uq.querySelector('.uni-list');
  let uRes = [], uAct = -1;
  const label = u => u.n + (u.f ? ' · ' + u.f : '') + ' (' + u.c + ')';
  function pick(u) { uHid.value = u.r; uIn.value = u.free ? u.n : u.n + ' (' + u.c + ')'; close(); check(uq); save(); }
  function close() { uList.hidden = true; uIn.setAttribute('aria-expanded', 'false'); uAct = -1; }
  function render() {
    const words = fold(uIn.value).split(/\s+/).filter(Boolean);
    uRes = (words.length ? UNIS.filter(u => words.every(w => u.k.includes(w))) : UNIS).slice(0, 8);
    uList.innerHTML = '';
    const typed = uIn.value.trim();
    if (!uRes.length) { uList.innerHTML = '<li class="none">' + (EN ? 'No university found. Try the city or the country.' : 'Aucune université trouvée. Essaie la ville ou le pays.') + '</li>'; }
    uRes.forEach((u, k) => {
      const li = document.createElement('li');
      li.id = 'uo' + k; li.setAttribute('role', 'option');
      li.innerHTML = '<b></b><small></small>';
      li.querySelector('b').textContent = u.n;
      li.querySelector('small').textContent = (u.f ? u.f + ' · ' : '') + u.c;
      li.addEventListener('mousedown', ev => { ev.preventDefault(); pick(u); });
      uList.appendChild(li);
    });
    /* université absente de la liste : on l'accepte quand même, l'équipe vérifie à la main avant publication */
    if (typed.length >= 3) {
      const free = { n: typed, f: '', c: EN ? 'not in the list' : 'hors liste', r: 'Hors liste : ' + typed, free: true };
      uRes.push(free);
      const li = document.createElement('li');
      li.id = 'uo' + (uRes.length - 1); li.setAttribute('role', 'option'); li.className = 'free';
      li.innerHTML = '<b></b><small></small>';
      li.querySelector('b').textContent = (EN ? 'My university is not in the list: ' : 'Mon université n’est pas dans la liste : ') + '« ' + typed + ' »';
      li.querySelector('small').textContent = EN ? 'Type its full name and city, we will check it' : 'Écris son nom complet et sa ville, on vérifiera';
      li.addEventListener('mousedown', ev => { ev.preventDefault(); pick(free); });
      uList.appendChild(li);
    }
    uList.hidden = false; uIn.setAttribute('aria-expanded', 'true');
  }
  function act(k) {
    const lis = uList.querySelectorAll('li[role=option]'); if (!lis.length) return;
    uAct = (k + lis.length) % lis.length;
    lis.forEach((l, j) => l.classList.toggle('act', j === uAct));
    uIn.setAttribute('aria-activedescendant', 'uo' + uAct);
    lis[uAct].scrollIntoView({ block: 'nearest' });
  }
  uIn.addEventListener('input', () => { uHid.value = ''; render(); });
  uIn.addEventListener('focus', render);
  uIn.addEventListener('blur', () => setTimeout(close, 120));
  uIn.addEventListener('keydown', ev => {
    if (ev.key === 'ArrowDown') { ev.preventDefault(); if (uList.hidden) render(); act(uAct + 1); }
    else if (ev.key === 'ArrowUp') { ev.preventDefault(); act(uAct - 1); }
    else if (ev.key === 'Enter') { ev.preventDefault(); if (uRes[uAct >= 0 ? uAct : 0]) pick(uRes[uAct >= 0 ? uAct : 0]); }
    else if (ev.key === 'Escape') close();
  });

  /* ---------- brouillon ---------- */
  function collect() {
    const o = {};
    form.querySelectorAll('.fq input[name], .fq textarea[name]').forEach(el => {
      if ((el.type === 'radio' || el.type === 'checkbox')) { if (el.checked) (o[el.name] = o[el.name] || []).push(el.value); }
      else if (el.value) o[el.name] = el.value;
    });
    return o;
  }
  let saveT;
  function save() {
    clearTimeout(saveT);
    saveT = setTimeout(() => {
      const d = collect();
      if (!Object.keys(d).length) return;
      if (store.set({ d, step: cur, uni: uIn.value, t: Date.now() })) $save.textContent = 'Brouillon enregistré sur cet appareil';
    }, 400);
  }
  form.addEventListener('input', save); form.addEventListener('change', save);
  function restore() {
    const s = store.get(); if (!s || !s.d) return false;
    Object.entries(s.d).forEach(([name, v]) => {
      const els = form.querySelectorAll('[name="' + CSS.escape(name) + '"]');
      els.forEach(el => {
        if (el.type === 'radio' || el.type === 'checkbox') el.checked = [].concat(v).includes(el.value);
        else el.value = v;
      });
    });
    if (s.uni && uHid.value) uIn.value = s.uni;
    form.querySelectorAll('.fq').forEach(q => { syncOther(q); if (q.dataset.k === 'rating') syncRate(q); });
    syncIf();
    $save.textContent = 'On a repris ton brouillon là où tu l’avais laissé';
    return Math.min(s.step || 0, N - 1);
  }

  /* ---------- envoi ---------- */
  const API = form.dataset.api || document.documentElement.dataset.rappelApi || '';   // l'URL vient de data-api dans le HTML (déploiement Google Apps Script)
  let jeton = '';   // jeton de session : le serveur refuse un témoignage sans lui
  const PREVIEW = /claudeusercontent\.com$|claude\.ai$|^localhost$|^127\.|^\[?::1\]?$|\.local$/.test(location.hostname);
  function payload() {
    const d = {};
    form.querySelectorAll('.fq').forEach(q => {
      const k = q.dataset.e, kind = q.dataset.k;
      if (q.hidden) { d[k] = ''; return; }
      if (kind === 'check') { d[k] = [...q.querySelectorAll('input:checked')].map(i => i.value); return; }
      if (kind === 'radio' || kind === 'rating') {
        const c = q.querySelector('input:checked'); let v = c ? c.value : '';
        if (c && 'other' in c.dataset) v = (q.querySelector('.fq-other').value || '').trim() || 'Autre';
        d[k] = kind === 'rating' && v ? +v : v; return;
      }
      const el = kind === 'uni' ? q.querySelector('input[type=hidden]') : q.querySelector('.fq-in');
      let v = (el.value || '').trim();
      if (kind === 'number' && v) v = v.replace(/\s/g, '').replace(',', '.');
      d[k] = v;
    });
    try { const ss = JSON.parse(localStorage.getItem('ee-session') || 'null'); if (ss && ss.email) { d.compte = ss.email; jeton = ss.jeton || ''; } } catch (_) {}
    return d;
  }
  function end(kind, msg) {
    sending = false;
    steps.forEach(s => s.hidden = true);
    form.querySelector('.qdone').hidden = kind !== 'done';
    const mailLine = form.querySelector('[data-if-email]'); if (mailLine) mailLine.hidden = !(form.querySelector('#q-email') || {}).value;
    form.querySelector('.qfail').hidden = kind !== 'fail';
    if (kind === 'fail' && msg) form.querySelector('.qfail-msg').textContent = msg;
    $nav.hidden = true; $legal.hidden = kind === 'done';
    form.querySelector('.qbar').hidden = kind === 'done';
    if (kind === 'done') store.del();
    $next.disabled = false;
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  async function send() {
    if (sending) return;
    if (PREVIEW) return end('fail', 'Tu es sur l’aperçu du site : l’envoi est désactivé ici et ne fonctionnera que sur le site en ligne. Tes réponses sont gardées sur cet appareil.');
    if (!API) return end('fail', 'Le questionnaire n’est pas encore relié à notre base de témoignages. Réessaie un peu plus tard : tes réponses sont gardées sur cet appareil.');
    sending = true; $next.disabled = true; $next.textContent = 'Envoi en cours…';
    const ctrl = 'AbortController' in window ? new AbortController() : null;
    const t = setTimeout(() => ctrl && ctrl.abort(), 25000);
    try {
      const r = await fetch(API, { method: 'POST', body: JSON.stringify({ action: 'submit', data: payload(), jeton, hp: (form.querySelector('[name=hp_site]') || {}).value || '' }), signal: ctrl ? ctrl.signal : undefined });
      const res = await r.json();
      clearTimeout(t);
      if (res && res.ok) { end('done'); try { const se = JSON.parse(localStorage.getItem('ee-session') || 'null'); if (se) localStorage.setItem('ee-retour:' + se.email, JSON.stringify({fait: Date.now()})); } catch (_) {} }
      else end('fail', (res && res.error) ? res.error + ' Tes réponses sont gardées sur cet appareil.' : undefined);
    } catch (e) {
      clearTimeout(t);
      end('fail');
    }
  }

  $next.addEventListener('click', () => {
    if (!checkStep(cur)) return;
    if (cur < N - 1) show(cur + 1, true);
    else send();
  });
  $prev.addEventListener('click', () => show(Math.max(0, cur - 1), true));
  form.addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.target.tagName === 'INPUT') ev.preventDefault(); });
  form.addEventListener('submit', ev => ev.preventDefault());
  form.querySelector('[data-send-again]').addEventListener('click', () => send());
  form.querySelector('[data-retry]').addEventListener('click', () => {
    form.querySelector('.qfail').hidden = true; $nav.hidden = false; $legal.hidden = false;
    $next.disabled = false; show(N - 1, true);
  });
  form.querySelector('[data-share]').addEventListener('click', async ev => {
    const url = location.href.split('#')[0].split('?')[0] + '#questionnaire';
    try {
      if (navigator.share) await navigator.share({ title: 'Raconte ton échange', text: 'Tu es parti en échange ? Raconte-le en 10 minutes pour aider les prochains Kedgers :', url });
      else { await navigator.clipboard.writeText(url); ev.currentTarget.textContent = 'Lien copié !'; }
    } catch (e) {}
  });

  /* ---------- démarrage ---------- */
  let start = restore() || 0;
  const pre = new URLSearchParams(location.search).get('u');
  if (pre) {
    const u = UNIS.find(x => x.r === pre.replace(/\s+/g, ' ').trim());
    if (u) { uHid.value = u.r; uIn.value = u.n + ' (' + u.c + ')'; save(); }
    try { const url = new URL(location.href); url.searchParams.delete('u'); history.replaceState(null, '', url.pathname + url.search + url.hash); } catch (e) {}
  }
  show(start, false);
  $save.textContent = $save.textContent || '';
})();
