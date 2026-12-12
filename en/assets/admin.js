/* Page admin : lire, corriger, publier ou refuser les témoignages, traiter les signalements. */
(() => {
  const app = document.querySelector('.adm-app');
  if (!app) return;
  const API = app.dataset.api;
  const $login = app.querySelector('.adm-login'), $pw = app.querySelector('#adm-pw'), $msg = app.querySelector('.adm-msg');
  const $main = app.querySelector('.adm-main'), $tabs = app.querySelector('.adm-tabs'), $list = app.querySelector('.adm-list'), $status = app.querySelector('.adm-status');
  const ST = [['En attente', 'À valider'], ['Publié', 'Publiés'], ['Refusé', 'Refusés']];
  const LONG = ['demarche', 'academique', 'logement_recit', 'amis', 'choc_culturel', 'cours_recit', 'recommandation', 'conseil', 'souvenir', 'developpement'];
  let token = '', nonce = '', items = [], fields = [], reports = [], moi = null, tab = 'En attente';
  const $em = app.querySelector('#adm-em'), $who = app.querySelector('.adm-who'), $par = app.querySelector('.adm-par'), $parIn = $par.querySelector('input');
  const par = () => $parIn.value.trim();
  const PAR = 'ee-admin-par';   // prénom et nom retenus sur cet appareil (compte partagé par l'asso)
  try { $parIn.value = localStorage.getItem(PAR) || ''; } catch (e) {}
  const savePar = v => { $parIn.value = v; try { localStorage.setItem(PAR, v); } catch (e) {} };
  $parIn.addEventListener('change', () => savePar($parIn.value.trim()));
  // première connexion sur cet appareil : prénom et nom obligatoires avant de travailler
  function askPar() {
    $list.innerHTML = ''; const c = el('form', 'adm-card adm-ask');
    c.appendChild(el('b', '', 'Avant de commencer : qui es-tu ?'));
    c.appendChild(el('p', 'muted', 'Le compte admin est partagé par l’asso. Ton prénom et ton nom sont enregistrés avec chacune de tes décisions, pour savoir qui a fait quoi. Ils restent retenus sur cet appareil.'));
    const w = el('label', 'adm-f'), i = el('input'); w.appendChild(el('span', '', 'Prénom et nom')); i.required = true; i.maxLength = 40; i.autocomplete = 'name'; w.appendChild(i); c.appendChild(w);
    const out = el('p', 'muted'), b = el('button', 'btn btn-primary btn-sm', 'Continuer'); b.type = 'submit'; c.appendChild(b); c.appendChild(out);
    c.addEventListener('submit', ev => { ev.preventDefault(); const v = i.value.trim().replace(/\s+/g, ' ');
      if (v.split(' ').length < 2 || v.length < 4) { out.textContent = 'Indique ton prénom et ton nom.'; return; }
      savePar(v); render(); });
    $list.appendChild(c); i.focus();
  }
  // compte partagé par l'asso : chaque décision porte un prénom
  const needPar = () => { if (!par()) { $status.textContent = 'Indique ton prénom et ton nom dans « Décidé par » avant de décider.'; $parIn.focus(); return true; } return false; };
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };

  if (!API || /claudeusercontent\.com$|claude\.ai$/.test(location.hostname)) {
    $msg.textContent = !API ? 'La page admin n’est pas encore reliée au script Google (URL à renseigner dans data-api).' : 'Aperçu : la page admin ne fonctionne que sur le site en ligne.';
    $login.querySelector('button').disabled = true;
    return;
  }

  async function call(body) {
    const r = await fetch(API, { method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', body: JSON.stringify(Object.assign({ action: 'admin', token }, body)) });
    return r.json();
  }

  async function load(silent) {
    if (!silent) $status.textContent = 'Chargement…';
    try {
      const res = await call({ op: 'list' });
      if (!res.ok) {
        if (res.auth === false) { logout(res.error); return; }
        $status.textContent = res.error || 'Erreur.'; return;
      }
      items = res.items || []; fields = res.fields || []; moi = res.moi || { ecole: 'ee', nom: '' };
      $who.textContent = 'Connecté : ' + moi.nom; $par.hidden = false;
      const rp = await call({ op: 'reports' }); reports = rp.ok ? rp.items || [] : [];
      $status.textContent = '';
      render();
    } catch (e) { $status.textContent = 'Impossible de joindre le serveur. Vérifie ta connexion.'; }
  }

  function render() {
    if (!par()) { $tabs.innerHTML = ''; return askPar(); }
    $tabs.innerHTML = '';
    ST.forEach(([s, label]) => {
      const n = items.filter(i => i.statut === s).length;
      const b = el('button', 'adm-tab' + (s === tab ? ' on' : ''), label + ' (' + n + ')');
      b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', s === tab);
      b.addEventListener('click', () => { tab = s; render(); });
      $tabs.appendChild(b);
    });
    const todo = reports.filter(r => r.statut === 'À traiter').length;
    const sg = el('button', 'adm-tab' + (tab === 'SG' ? ' on' : ''), 'Signalements (' + todo + ' à traiter)');
    sg.type = 'button'; sg.setAttribute('role', 'tab'); sg.setAttribute('aria-selected', tab === 'SG');
    sg.addEventListener('click', () => { tab = 'SG'; render(); }); $tabs.appendChild(sg);
    $list.innerHTML = '';
    if (tab === 'SG') {
      if (!reports.length) { $list.appendChild(el('p', 'muted adm-empty', 'Aucun signalement.')); return; }
      reports.slice().sort((a, b) => (a.statut === 'À traiter' ? 0 : 1) - (b.statut === 'À traiter' ? 0 : 1)).forEach(r => $list.appendChild(reportCard(r)));
      return;
    }
    const rows = items.filter(i => i.statut === tab).sort((a, b) => String(b.recu).localeCompare(String(a.recu)));
    if (!rows.length) { $list.appendChild(el('p', 'muted adm-empty', tab === 'En attente' ? 'Aucun témoignage à valider. 🎉' : 'Rien ici pour l’instant.')); return; }
    rows.forEach(it => $list.appendChild(card(it)));
  }

  function card(it) {
    const c = el('article', 'adm-card');
    const head = el('div', 'adm-head');
    const who = el('div');
    who.appendChild(el('b', '', it.nom || '(sans nom)'));
    who.appendChild(el('span', 'muted', it.universite));
    const d = it.recu ? new Date(it.recu) : null;
    who.appendChild(el('small', 'muted', 'Reçu le ' + (d && !isNaN(d) ? d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : it.recu) + ' · ' + it.id));
    head.appendChild(who);
    const acts = el('div', 'adm-acts');
    const mk = (label, cls, status) => { const b = el('button', 'btn btn-sm ' + cls, label); b.type = 'button'; b.addEventListener('click', () => setStatus(it, status, b)); return b; };
    if (it.statut !== 'Publié') acts.appendChild(mk('Publier', 'btn-primary', 'publish'));
    if (it.statut !== 'Refusé') acts.appendChild(mk('Refuser', 'btn-ghost adm-no', 'refuse'));
    if (it.statut !== 'En attente') acts.appendChild(mk('Remettre en attente', 'btn-ghost', 'pending'));
    head.appendChild(acts);
    c.appendChild(head);
    if (it.conseil) c.appendChild(el('p', 'adm-quote', '« ' + it.conseil + ' »'));

    const det = el('details', 'adm-det'); det.appendChild(el('summary', '', 'Voir et corriger toutes les réponses'));
    const f = el('form', 'adm-form');
    fields.forEach(fd => {
      const w = el('label', 'adm-f' + (LONG.includes(fd.key) ? ' wide' : ''));
      w.appendChild(el('span', '', fd.label + (fd.public ? '' : ' (privé)')));
      const inp = LONG.includes(fd.key) ? el('textarea') : el('input');
      if (inp.tagName === 'TEXTAREA') inp.rows = 3;
      inp.name = fd.key; inp.value = it[fd.key] || '';
      w.appendChild(inp); f.appendChild(w);
    });
    const nw = el('label', 'adm-f wide'); nw.appendChild(el('span', '', 'Note interne (jamais publiée)'));
    const note = el('textarea'); note.rows = 2; note.name = '__note'; note.value = it.note_admin || ''; nw.appendChild(note); f.appendChild(nw);
    const save = el('button', 'btn btn-primary btn-sm', 'Enregistrer les corrections'); save.type = 'submit';
    const out = el('span', 'muted adm-saved');
    const bar = el('div', 'adm-save'); bar.appendChild(save); bar.appendChild(out); f.appendChild(bar);
    f.addEventListener('submit', async ev => {
      ev.preventDefault();
      const data = {};
      fields.forEach(fd => { const v = f.elements[fd.key].value; if (v !== (it[fd.key] || '')) data[fd.key] = v; });
      const nv = f.elements.__note.value;
      if (!Object.keys(data).length && nv === (it.note_admin || '')) { out.textContent = 'Aucune modification.'; return; }
      save.disabled = true; out.textContent = 'Enregistrement…';
      try {
        const res = await call({ op: 'update', id: it.id, data, note: nv });
        if (res.ok) { Object.assign(it, data); it.note_admin = nv; out.textContent = 'Corrections enregistrées ✓'; }
        else out.textContent = res.error || 'Erreur.';
      } catch (e) { out.textContent = 'Échec de l’enregistrement.'; }
      save.disabled = false;
    });
    det.appendChild(f); c.appendChild(det);
    return c;
  }

  // Signalement : on lit, on décide ; le serveur applique le retrait et prévient le signaleur par e-mail.
  function reportCard(r) {
    const c = el('article', 'adm-card'), head = el('div', 'adm-head'), who = el('div');
    who.appendChild(el('b', '', r.type + ' · ' + r.raison));
    const d = new Date(r.recu); who.appendChild(el('small', 'muted', 'Reçu le ' + (isNaN(d) ? r.recu : d.toLocaleString('fr-FR')) + ' · par ' + r.par + ' · ' + r.statut));
    head.appendChild(who); c.appendChild(head);
    if (r.page) { const u = (r.page.charAt(0) === '/' ? '' : '../') + r.page; const a = el('a', '', r.page); a.href = u; a.target = '_blank'; a.rel = 'noopener'; const p = el('p'); p.append('Page : ', a); c.appendChild(p); }
    c.appendChild(el('p', 'muted', 'Cible : ' + r.cible));
    if (r.texte) c.appendChild(el('p', 'adm-quote', '« ' + r.texte + ' »'));
    if (r.statut !== 'À traiter') { c.appendChild(el('p', 'muted', 'Décision : ' + r.statut + (r.par_qui ? ' (par ' + r.par_qui + ')' : '') + (r.note ? ' · ' + r.note : ''))); return c; }
    const f = el('form', 'adm-form'), nw = el('label', 'adm-f wide');
    nw.appendChild(el('span', '', 'Message au signaleur (facultatif, envoyé avec la décision)'));
    const msg = el('textarea'); msg.rows = 2; nw.appendChild(msg); f.appendChild(nw);
    const acts = el('div', 'adm-acts'), out = el('span', 'muted adm-saved');
    const choix = [['Retirer le contenu', 'retire', 'btn-primary'], ['Rejeter', 'rejete', 'btn-ghost adm-no']];
    choix.forEach(([label, decision, cls]) => { const b = el('button', 'btn btn-sm ' + cls, label); b.type = 'button';
      b.addEventListener('click', async () => {
        if (needPar()) return;
        acts.querySelectorAll('button').forEach(x => x.disabled = true); out.textContent = 'Envoi…';
        try {
          const res = await call({ op: 'report-decide', id: r.id, decision, message: msg.value.trim(), note: msg.value.trim(), par: par() });
          if (res.ok) { r.statut = res.statut; r.note = msg.value.trim(); $status.textContent = 'Décision enregistrée ✓' + (decision === 'retire' && !/^T\d/.test(r.cible) ? ' Témoignage de page fixe : il faut aussi le retirer de la page du site.' : ''); render(); }
          else { out.textContent = res.error || 'Erreur.'; acts.querySelectorAll('button').forEach(x => x.disabled = false); }
        } catch (e) { out.textContent = 'Impossible de joindre le serveur.'; acts.querySelectorAll('button').forEach(x => x.disabled = false); }
      }); acts.appendChild(b); });
    acts.appendChild(out); f.appendChild(acts); c.appendChild(f);
    return c;
  }

  async function setStatus(it, status, btn) {
    if (needPar()) return;
    btn.disabled = true; const old = btn.textContent; btn.textContent = '…';
    try {
      const res = await call({ op: 'status', id: it.id, status, par: par() });
      if (res.ok) {
        it.statut = { publish: 'Publié', refuse: 'Refusé', pending: 'En attente' }[status];
        $status.textContent = status === 'publish' ? 'Publié ✓ Il apparaît sur le site d’ici 5 minutes.' : status === 'refuse' ? 'Témoignage refusé.' : 'Remis en attente.';
        render();
      } else { $status.textContent = res.error || 'Erreur.'; btn.disabled = false; btn.textContent = old; }
    } catch (e) { $status.textContent = 'Impossible de joindre le serveur.'; btn.disabled = false; btn.textContent = old; }
  }

  const $lbl = $login.querySelector('label');
  function step(code) { // étape 1 : mot de passe ; étape 2 (si activée côté serveur) : code reçu par e-mail
    $lbl.textContent = code ? 'Code à 6 chiffres reçu par e-mail' : 'Mot de passe admin';
    $pw.type = code ? 'text' : 'password'; $pw.inputMode = code ? 'numeric' : ''; $pw.autocomplete = code ? 'one-time-code' : 'current-password';
    $pw.maxLength = code ? 6 : 200; $pw.value = ''; $em.parentNode.hidden = code; $em.required = !code; (code || $em.value ? $pw : $em).focus();
  }
  function logout(msg, remote) {
    if (remote && token) call({ op: 'logout' }).catch(() => {});
    token = ''; nonce = ''; items = []; reports = []; moi = null; tab = 'En attente'; $list.innerHTML = ''; $main.hidden = true; $login.hidden = false; $msg.textContent = msg || ''; step(false);
  }

  $login.addEventListener('submit', async ev => {
    ev.preventDefault();
    const btn = $login.querySelector('button'), v = $pw.value.trim();
    btn.disabled = true; $msg.textContent = nonce ? 'Vérification…' : 'Connexion…';
    try {
      const res = nonce ? await call({ op: 'verify', nonce, code: v }) : await call({ op: 'login', email: $em.value.trim(), password: $pw.value });
      if (!res.ok) { $msg.textContent = res.error || 'Erreur.'; if (nonce && /expir|Reconnecte/.test(res.error || '')) { nonce = ''; step(false); } else $pw.select(); return; }
      if (res.step === 'code') { nonce = res.nonce; step(true); $msg.textContent = 'Code envoyé à ' + $em.value.trim() + '.'; return; }
      token = res.token; nonce = ''; // jeton gardé en mémoire seulement : recharger la page déconnecte
      $msg.textContent = ''; $pw.value = '';
      $login.hidden = true; $main.hidden = false; load();
    } catch (e) { $msg.textContent = 'Impossible de joindre le serveur.'; }
    finally { btn.disabled = false; }
  });
  app.querySelector('[data-refresh]').addEventListener('click', () => load());
  app.querySelector('[data-logout]').addEventListener('click', () => logout('', true));

})();
