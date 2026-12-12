/* Témoignage : onglets « qui » (changer d'étudiant d'un clic sur le prénom)
   + sommaire latéral (.toc) avec surbrillance de la section au défilement.
   Indépendant du signalement : tourne sur toute page ayant un .toc. */
(() => {
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const toc = $('.toc'); if (!toc) return;   // pas une page témoignage
  let spy = null;
  function buildToc() {
    const iv = $('.iv:not([hidden])'); if (!iv) return;
    const secs = $$('.sec', iv);
    toc.innerHTML = '<b>Sommaire</b>' + secs.map(s => `<a href="#${s.id}">${esc($('h2', s).textContent)}</a>`).join('');
    spy && spy.disconnect();
    spy = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) $$('a', toc).forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + e.target.id));
    }), {rootMargin: '-30% 0px -60% 0px'});
    secs.forEach(s => spy.observe(s));
  }
  const wt = $$('.who-tab');
  wt.forEach(t => t.addEventListener('click', () => {
    wt.forEach(x => x.setAttribute('aria-selected', x === t));
    $$('.iv').forEach(iv => iv.hidden = iv.id !== t.dataset.iv);
    buildToc();
    const lec = $('#lecture');
    if (lec) { const top = lec.getBoundingClientRect().top + scrollY - 100; if (scrollY > top) scrollTo({top}); }
  }));
  buildToc();
})();

/* Signaler une erreur ou un contenu sur une page témoignage.
   N'apparaît que si l'API est renseignée (data-api sur <html>) : avant déploiement, rien. */
(() => {
  const API = 'https://script.google.com/macros/s/AKfycbyGVE7vv8TwVWr14qb3fZDFE423iQK6hwxx2kQSV-ZEtzwyMDTYe9ui1Dmg6FZAmOZqAg/exec';   // ← colle ici l'URL /exec du script Google après déploiement (une seule fois)
  if (!API) return;
  const RAISONS = ['Contenu inapproprié ou offensant', 'Informations personnelles', 'Faux témoignage ou spam', 'Erreur factuelle', 'Autre'];
  const slug = (location.pathname.split('/').filter(Boolean).pop()) || '';   // cible = dossier du témoignage

  const style = document.createElement('style');
  style.textContent = '.sig-link{background:none;border:0;color:inherit;text-decoration:underline;cursor:pointer;font:inherit;padding:0}'
    + '.sig-dlg{border:0;border-radius:16px;padding:0;max-width:440px;width:92%;box-shadow:0 20px 60px rgba(13,46,82,.25)}'
    + '.sig-dlg::backdrop{background:rgba(13,46,82,.45)}'
    + '.sig-box{padding:24px 24px 20px}.sig-box h2{margin:0 0 4px;font-size:1.2rem}.sig-box p{margin:.2rem 0 1rem;color:#56677c;font-size:.9rem}'
    + '.sig-box label{display:block;font-weight:600;font-size:.85rem;margin:.7rem 0 .25rem}'
    + '.sig-box select,.sig-box textarea,.sig-box input[type=email]{width:100%;box-sizing:border-box;border:1px solid #dfe8f2;border-radius:10px;padding:10px;font:inherit}'
    + '.sig-hp{position:absolute;left:-9999px}.sig-acts{display:flex;gap:10px;justify-content:flex-end;margin-top:1.1rem}'
    + '.sig-out{margin:.6rem 0 0;font-size:.9rem}';
  document.head.appendChild(style);

  const link = document.createElement('button');
  link.type = 'button'; link.className = 'sig-link'; link.textContent = 'Signaler une erreur ou un contenu';
  const legal = document.querySelector('.ftr .legal');
  if (legal) { const sp = document.createElement('span'); sp.append(' · ', link); (legal.firstElementChild || legal).after(sp); }
  else document.body.appendChild(link);

  let dlg;
  function build() {
    dlg = document.createElement('dialog'); dlg.className = 'sig-dlg';
    const opts = RAISONS.map((r, i) => '<option value="' + i + '">' + r + '</option>').join('');
    dlg.innerHTML = '<form method="dialog" class="sig-box">'
      + '<h2>Signaler</h2><p>Un contenu te semble faux, choquant ou dévoile des informations personnelles ? Dis-le-nous, l’équipe vérifie.</p>'
      + '<label for="sig-r">Raison</label><select id="sig-r">' + opts + '</select>'
      + '<label for="sig-t">Détails (facultatif)</label><textarea id="sig-t" rows="3" maxlength="1000"></textarea>'
      + '<label for="sig-e">Ton e-mail (facultatif, pour te répondre)</label><input id="sig-e" type="email" autocomplete="email">'
      + '<input class="sig-hp" tabindex="-1" aria-hidden="true" autocomplete="off" id="sig-hp">'
      + '<p class="sig-out" role="status"></p>'
      + '<div class="sig-acts"><button type="button" class="btn btn-ghost btn-sm" value="cancel">Annuler</button>'
      + '<button type="submit" class="btn btn-primary btn-sm">Envoyer</button></div></form>';
    document.body.appendChild(dlg);
    const form = dlg.querySelector('form'), out = dlg.querySelector('.sig-out'), send = dlg.querySelector('button[type=submit]');
    dlg.querySelector('[value=cancel]').addEventListener('click', () => dlg.close());
    form.addEventListener('submit', async ev => {
      ev.preventDefault();
      send.disabled = true; out.textContent = 'Envoi…';
      try {
        const r = await fetch(API, { method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer',
          body: JSON.stringify({ action: 'signaler', raison: dlg.querySelector('#sig-r').value, texte: dlg.querySelector('#sig-t').value.trim(),
            email: dlg.querySelector('#sig-e').value.trim(), page: location.pathname, cible: slug, hp: dlg.querySelector('#sig-hp').value }) });
        const res = await r.json();
        if (res.ok) { out.textContent = 'Merci, c’est envoyé. L’équipe va vérifier. ✓'; send.disabled = true; setTimeout(() => dlg.close(), 1600); }
        else { out.textContent = res.error || 'Erreur. Réessaie.'; send.disabled = false; }
      } catch (e) { out.textContent = 'Impossible de joindre le serveur.'; send.disabled = false; }
    });
  }
  link.addEventListener('click', () => { if (!dlg) build(); dlg.querySelector('.sig-out').textContent = ''; dlg.querySelector('button[type=submit]').disabled = false; dlg.showModal(); });
})();
