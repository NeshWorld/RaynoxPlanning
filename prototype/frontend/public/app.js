/*
 * Prototype RaynoxPlanning — phase 0 — PROJET JETABLE (données fictives)
 * Page de tests du proxy signé Netlify → API Django (Render).
 *
 * Règles de cette page :
 *  - aucune ressource externe (CSP stricte) ;
 *  - aucune valeur de cookie, de jeton CSRF, de signature ou d'adresse IP
 *    n'est affichée ni copiée dans le rapport ;
 *  - le jeton CSRF est lu dans le cookie uniquement pour être renvoyé
 *    dans l'en-tête X-CSRFToken, jamais affiché.
 */
'use strict';

(function () {
  var API = '/api/proto';
  var CSRF_COOKIE = '__Host-csrftoken';
  var SESSION_COOKIE = '__Host-sessionid';
  var WAKE_BUDGET_MS = 120000;       // réveil de Render : jusqu'à 2 minutes
  var ATTEMPT_TIMEOUT_MS = 30000;    // le proxy Netlify coupe à 26 s
  var WAKE_DELAYS_S = [1, 2, 4, 8];  // puis toutes les 10 s

  var results = [];
  var responses = [];  // en-têtes de cache relevés sur chaque réponse d'API
  var reportText = '';

  var btnRun = document.getElementById('btn-run');
  var btnCopy = document.getElementById('btn-copy');
  var statusEl = document.getElementById('status');
  var tbody = document.getElementById('results');

  // ------------------------------------------------------------------
  // Outils
  // ------------------------------------------------------------------

  function sleep(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  function seconds(ms) {
    return (ms / 1000).toFixed(1).replace('.', ',') + ' s';
  }

  // Lit un cookie lisible par la page. La valeur sert seulement à
  // l'en-tête X-CSRFToken ; elle n'est jamais affichée.
  function readCookie(name) {
    var parts = document.cookie ? document.cookie.split('; ') : [];
    for (var i = 0; i < parts.length; i++) {
      var eq = parts[i].indexOf('=');
      if (eq > 0 && parts[i].slice(0, eq) === name) {
        return decodeURIComponent(parts[i].slice(eq + 1));
      }
    }
    return null;
  }

  function cookieNames() {
    if (!document.cookie) { return []; }
    return document.cookie.split('; ').map(function (c) { return c.split('=')[0]; });
  }

  function pick(obj, names) {
    if (!obj || typeof obj !== 'object') { return undefined; }
    for (var i = 0; i < names.length; i++) {
      if (Object.prototype.hasOwnProperty.call(obj, names[i])) { return obj[names[i]]; }
    }
    return undefined;
  }

  // Appel d'API à travers le proxy (même origine).
  async function call(path, options) {
    options = options || {};
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, options.timeout || ATTEMPT_TIMEOUT_MS);
    var headers = { 'Accept': 'application/json' };
    if (options.body !== undefined) { headers['Content-Type'] = 'application/json'; }
    if (options.csrf) {
      var token = readCookie(CSRF_COOKIE);
      if (token) { headers['X-CSRFToken'] = token; }
    }
    var start = performance.now();
    try {
      var res = await fetch(API + path, {
        method: options.method || 'GET',
        headers: headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        credentials: 'same-origin',
        cache: 'no-store',
        redirect: 'manual',
        signal: controller.signal
      });
      var ms = Math.round(performance.now() - start);
      var json = null;
      var type = res.headers.get('content-type') || '';
      if (type.indexOf('application/json') !== -1) {
        try { json = await res.json(); } catch (e) { json = null; }
      } else {
        try { await res.text(); } catch (e) { /* corps ignoré */ }
      }
      var info = {
        path: path,
        status: res.status,
        ms: ms,
        json: json,
        isJson: type.indexOf('application/json') !== -1,
        cacheControl: res.headers.get('cache-control'),
        age: res.headers.get('age'),
        cacheStatus: res.headers.get('cache-status')
      };
      responses.push(info);
      return info;
    } catch (e) {
      return {
        path: path,
        status: 0,
        ms: Math.round(performance.now() - start),
        error: e && e.name === 'AbortError' ? 'délai dépassé' : 'erreur réseau'
      };
    } finally {
      clearTimeout(timer);
    }
  }

  function describe(r) {
    if (r.status === 0) { return 'pas de réponse (' + r.error + ', ' + seconds(r.ms) + ')'; }
    return 'code ' + r.status + ' en ' + seconds(r.ms) + (r.status >= 200 && r.status < 300 && !r.isJson ? ', réponse non JSON' : '');
  }

  function is2xx(r) { return r.status >= 200 && r.status < 300; }

  // Masque tout ce qui pourrait être sensible dans une réponse de diagnostic.
  var SENSITIVE_KEY = /cookie|sign|token|secret|authori|password|session|csrf/i;
  var IP_V4 = /\b\d{1,3}(\.\d{1,3}){3}\b/g;
  var IP_V6 = /\b[0-9a-f]{0,4}(:[0-9a-f]{0,4}){2,7}\b/gi;

  function sanitizeValue(key, value) {
    // Exceptions : listes de NOMS (cookieNames, headerNames) et valeurs déjà filtrées
    // par le Backend (nonSecretHeaderValues, dont les IP restent masquées ici).
    if (SENSITIVE_KEY.test(key) && !/Names$/.test(key) && !/^nonSecret/.test(key) && typeof value !== 'boolean') { return '[masqué]'; }
    if (typeof value === 'boolean' || typeof value === 'number' || value === null) { return String(value); }
    if (typeof value === 'string') {
      var masked = value.replace(IP_V4, '[adresse IP masquée]').replace(IP_V6, '[adresse IP masquée]');
      return masked.length > 120 ? masked.slice(0, 120) + '…' : masked;
    }
    if (Array.isArray(value)) {
      var allStrings = value.every(function (v) { return typeof v === 'string'; });
      if (allStrings && value.length <= 60) {
        // Listes de NOMS (en-têtes, cookies) : les noms ne sont pas secrets.
        return '[' + value.map(function (v) { return sanitizeValue('', v); }).join(', ') + ']';
      }
      return '[liste de ' + value.length + ' élément(s)]';
    }
    if (typeof value === 'object') {
      return '{' + Object.keys(value).map(function (k) { return k + ': ' + sanitizeValue(k, value[k]); }).join(', ') + '}';
    }
    return '[?]';
  }

  function summarize(obj) {
    if (!obj || typeof obj !== 'object') { return 'réponse vide ou non JSON'; }
    return Object.keys(obj).map(function (k) { return k + ' = ' + sanitizeValue(k, obj[k]); }).join(' ; ');
  }

  // ------------------------------------------------------------------
  // Affichage
  // ------------------------------------------------------------------

  var LABELS = {
    ok: '✔ Réussi',
    ko: '✘ Échec',
    check: '? À vérifier',
    wait: '… En cours'
  };

  function render() {
    tbody.textContent = '';
    results.forEach(function (r, i) {
      var tr = document.createElement('tr');
      var cells = [String(i + 1), r.name, LABELS[r.status], r.detail, r.proves];
      cells.forEach(function (text, c) {
        var td = document.createElement('td');
        td.textContent = text;
        if (c === 2) { td.className = 'res-' + r.status; }
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
  }

  function record(name, status, detail, proves) {
    results.push({ name: name, status: status, detail: detail, proves: proves });
    render();
  }

  function setStatus(text) { statusEl.textContent = text; }

  // ------------------------------------------------------------------
  // Les tests (dans l'ordre demandé)
  // ------------------------------------------------------------------

  async function testWake() {
    var name = 'Réveil du serveur (/health)';
    var proves = 'Réveil de Render mesuré et code renvoyé par Netlify pendant l\'attente (P-04) ; la requête signée est acceptée par l\'API (signature valide pour ce contexte).';
    var started = performance.now();
    var attempts = [];
    var n = 0;
    while (performance.now() - started < WAKE_BUDGET_MS) {
      n++;
      setStatus('Réveil du serveur : tentative ' + n + '…');
      var r = await call('/health');
      attempts.push(describe(r));
      if (is2xx(r)) {
        record(name, 'ok', 'Réponse après ' + seconds(performance.now() - started) + ' et ' + n + ' tentative(s). Détail : ' + attempts.join(' | '), proves);
        return true;
      }
      if (r.status === 403) {
        record(name, 'ko', '403 : l\'API refuse la requête. Cause probable : secret de signature différent entre Netlify et Render pour ce contexte, ou deploy_context refusé (attendu pour le test P-03 bis). Détail : ' + attempts.join(' | '), proves);
        return false;
      }
      if (r.status === 404) {
        record(name, 'ko', '404 : chemin introuvable. Vérifier API_ORIGIN et que le Backend expose /api/proto/health. Détail : ' + attempts.join(' | '), proves);
        return false;
      }
      var delay = (WAKE_DELAYS_S[n - 1] || 10) * 1000;
      await sleep(delay);
    }
    record(name, 'ko', 'Pas de réponse en ' + seconds(WAKE_BUDGET_MS) + '. Détail : ' + attempts.join(' | '), proves);
    return false;
  }

  async function testCsrfCookie() {
    var name = 'Cookie CSRF (/csrf)';
    var proves = 'Un Set-Cookie posé par Django traverse le proxy et le cookie CSRF est lisible par la page (P-01a, partie CSRF).';
    var r = await call('/csrf');
    if (!is2xx(r)) { record(name, 'ko', describe(r), proves); return false; }
    if (readCookie(CSRF_COOKIE) !== null) {
      record(name, 'ok', describe(r) + ' ; cookie ' + CSRF_COOKIE + ' présent (valeur non affichée).', proves);
      return true;
    }
    var names = cookieNames();
    record(name, names.length ? 'check' : 'ko',
      describe(r) + ' ; cookie ' + CSRF_COOKIE + ' absent. Cookies lisibles : ' + (names.length ? names.join(', ') : 'aucun') + '. Le Set-Cookie a pu être bloqué par le proxy, ou le nom diffère.', proves);
    return names.length > 0;
  }

  async function testLogin() {
    var name = 'Connexion factice (POST /login)';
    var proves = 'Une écriture protégée par CSRF passe le proxy et Django pose le cookie de session (P-01a). Le cookie de session n\'est pas lisible par la page (HttpOnly).';
    var r = await call('/login', { method: 'POST', body: { username: 'testeur-proto' }, csrf: true });
    if (!is2xx(r)) { record(name, 'ko', describe(r), proves); return false; }
    if (readCookie(SESSION_COOKIE) !== null) {
      record(name, 'ko', describe(r) + ' ; le cookie de session est LISIBLE par la page : HttpOnly manque.', proves);
      return false;
    }
    record(name, 'ok', describe(r) + ' ; cookie de session non lisible par la page (attendu). Vérifiez ses attributs dans les outils du navigateur (section ci-dessous).', proves);
    return true;
  }

  async function testMe() {
    var name = 'Session renvoyée (/me)';
    var proves = 'RB-17 : le cookie de session revient à l\'API à travers le proxy (P-01c).';
    var r = await call('/me');
    if (r.status === 401 || r.status === 403) {
      record(name, 'ko', describe(r) + ' : la session n\'est pas reconnue. RB-17 NON levé : arrêt et retour au propriétaire.', proves);
      return false;
    }
    if (!is2xx(r)) { record(name, 'ko', describe(r), proves); return false; }
    var auth = pick(r.json, ['sessionValid', 'session_valid', 'authenticated', 'isAuthenticated']);
    if (auth === true) {
      record(name, 'ok', describe(r) + ' ; session reconnue. ' + summarize(r.json), proves);
      return true;
    }
    record(name, auth === false ? 'ko' : 'check', describe(r) + ' ; ' + summarize(r.json) + (auth === false ? ' ; RB-17 NON levé : arrêt et retour au propriétaire.' : ''), proves);
    return false;
  }

  async function testWriteWithCsrf() {
    var name = 'Écriture avec jeton CSRF (POST /write)';
    var proves = 'La protection CSRF de Django accepte une écriture légitime à travers le proxy (P-07, cas autorisé).';
    var r = await call('/write', { method: 'POST', body: { note: 'essai prototype' }, csrf: true });
    record(name, is2xx(r) ? 'ok' : 'ko', describe(r), proves);
    return is2xx(r);
  }

  function errorCode(r) {
    return r && r.json && r.json.error && typeof r.json.error.code === 'string' ? r.json.error.code : null;
  }

  async function testWriteWithoutCsrf() {
    var name = 'Écriture SANS jeton CSRF (doit échouer)';
    var proves = 'La protection CSRF fonctionne à travers le proxy : une écriture sans jeton est refusée avec le code CSRF_FAILED (P-07, RB-17).';
    var r = await call('/write', { method: 'POST', body: { note: 'essai sans jeton' }, csrf: false });
    var code = errorCode(r);
    if (r.status === 403 && code === 'CSRF_FAILED') {
      record(name, 'ok', describe(r) + ', code CSRF_FAILED : refus attendu.', proves);
      return true;
    }
    if (code === 'SIGNATURE_INVALID') {
      record(name, 'ko', describe(r) + ', code SIGNATURE_INVALID sur une requête passée par le proxy : le proxy ne signe pas (ou le secret diffère). Le refus ne prouve donc rien sur le CSRF.', proves);
      return false;
    }
    if (is2xx(r)) {
      record(name, 'ko', describe(r) + ' : écriture ACCEPTÉE sans jeton, la protection CSRF ne fonctionne pas.', proves);
      return false;
    }
    if (r.status === 403) {
      record(name, 'check', describe(r) + ', code ' + (code || 'absent') + ' : refus reçu, mais le code CSRF_FAILED attendu n’apparaît pas. Impossible de savoir si c’est le CSRF qui a refusé.', proves);
      return false;
    }
    record(name, 'ko', describe(r) + ' : code inattendu (403 CSRF_FAILED attendu).', proves);
    return false;
  }

  async function testLogout() {
    var name = 'Déconnexion (POST /logout, puis /me)';
    var proves = 'P-01d : la déconnexion à travers le proxy supprime la session ; /me ne la reconnaît plus.';
    var r = await call('/logout', { method: 'POST', body: {}, csrf: true });
    if (!is2xx(r)) {
      var code = errorCode(r);
      record(name, 'ko', 'Déconnexion : ' + describe(r) + (code ? ', code ' + code : '') + '.', proves);
      return false;
    }
    var me = await call('/me');
    var valid = pick(me.json, ['sessionValid', 'session_valid']);
    var received = pick(me.json, ['sessionCookieReceived']);
    var detail = 'Déconnexion : ' + describe(r) + ' ; puis /me : ' + describe(me) + ' ; ' + summarize(me.json);
    if (is2xx(me) && valid === false) {
      record(name, 'ok', detail + (received === true ? ' (un cookie de session est encore envoyé mais n’est plus valide : vérifier qu’il a disparu dans les outils du navigateur)' : ''), proves);
      return true;
    }
    record(name, valid === true ? 'ko' : 'check', detail + (valid === true ? ' : la session est toujours valide après la déconnexion.' : ''), proves);
    return false;
  }

  async function testRequestInfo() {
    var name = 'En-têtes vus par Django (/request-info)';
    var proves = 'La signature x-nf-sign est vérifiée par l\'API et le contexte est le bon ; liste des en-têtes reçus pour choisir celui de l\'IP du client (P-08). Valeurs sensibles et adresses IP masquées.';
    var r = await call('/request-info');
    if (!is2xx(r)) { record(name, 'ko', describe(r), proves); return false; }
    var valid = pick(r.json, ['xNfSignValid', 'signatureValid', 'signature_valid']);
    var detail = describe(r) + ' ; ' + summarize(r.json);
    if (valid === true) { record(name, 'ok', detail, proves); return true; }
    record(name, valid === false ? 'ko' : 'check', detail, proves);
    return false;
  }

  async function testDbCheck() {
    var name = 'Droits de la base (/db-check)';
    var proves = 'RB-10 : le rôle raynox_app ne peut pas créer de table (DDL refusé) sur Neon.';
    var r = await call('/db-check');
    if (!is2xx(r)) { record(name, 'ko', describe(r), proves); return false; }
    var create = pick(r.json, ['createTable']);
    var detail = describe(r) + ' ; ' + summarize(r.json);
    if (create === 'REFUSED_AS_EXPECTED') { record(name, 'ok', detail, proves); return true; }
    if (create === 'UNEXPECTED_SUCCESS') {
      record(name, 'ko', detail + ' ; le rôle a PU créer une table : RB-10 non respecté (la création a été annulée).', proves);
      return false;
    }
    record(name, 'check', detail + ' ; refus du DDL non confirmé (base non configurée ou autre erreur).', proves);
    return false;
  }

  function testCache() {
    var name = 'Pas de mise en cache des réponses d\'API';
    var proves = 'RB-12 / P-06 (partiel) : chaque réponse de /api/proto/* porte Cache-Control no-store et aucun indice de cache Netlify (en-têtes Age, Cache-Status). Le test à deux comptes reste manuel.';
    var answered = responses.filter(function (r) { return r.status > 0; });
    if (!answered.length) { record(name, 'ko', 'Aucune réponse à analyser.', proves); return; }
    var problems = [];
    answered.forEach(function (r) {
      if (!r.cacheControl || r.cacheControl.toLowerCase().indexOf('no-store') === -1) {
        problems.push(r.path + ' (' + r.status + ') sans no-store');
      }
      if (r.age && r.age !== '0') { problems.push(r.path + ' : Age = ' + r.age); }
      if (r.cacheStatus && /hit/i.test(r.cacheStatus)) { problems.push(r.path + ' : Cache-Status indique un « hit »'); }
    });
    var hasCacheStatus = answered.some(function (r) { return r.cacheStatus; });
    var info = answered.length + ' réponse(s) analysée(s)' + (hasCacheStatus ? '' : ' ; aucun en-tête Cache-Status reçu');
    if (problems.length) {
      record(name, 'ko', info + ' ; problèmes : ' + problems.join(' | ') + ' (une réponse d\'erreur du proxy, par exemple 504, n\'est pas produite par Django)', proves);
    } else {
      record(name, 'ok', info + ' ; toutes en no-store.', proves);
    }
  }

  // ------------------------------------------------------------------
  // Déroulé et rapport
  // ------------------------------------------------------------------

  function buildReport() {
    var counts = { ok: 0, ko: 0, check: 0 };
    results.forEach(function (r) { counts[r.status] = (counts[r.status] || 0) + 1; });
    var lines = [
      'Rapport du prototype RaynoxPlanning (phase 0)',
      'Date : ' + new Date().toISOString(),
      'Site testé : ' + window.location.origin,
      'Navigateur : ' + navigator.userAgent,
      ''
    ];
    results.forEach(function (r, i) {
      lines.push((i + 1) + '. ' + r.name + ' : ' + LABELS[r.status]);
      lines.push('   Détail : ' + r.detail);
    });
    lines.push('');
    lines.push('Bilan : ' + counts.ok + ' réussi(s), ' + counts.ko + ' échec(s), ' + (counts.check || 0) + ' à vérifier.');
    lines.push('Vérifications manuelles à ajouter : attributs des cookies (HttpOnly, Secure, SameSite=Strict, Path=/, pas de Domain), deux Set-Cookie sur la connexion, accès direct à Render (403 attendu), test P-03 bis.');
    lines.push('Ce rapport ne contient ni valeur de cookie, ni jeton, ni signature, ni adresse IP.');
    return lines.join('\n');
  }

  async function runAll() {
    btnRun.disabled = true;
    btnCopy.disabled = true;
    results = [];
    responses = [];
    render();

    var awake = await testWake();
    if (awake) {
      setStatus('Tests en cours…');
      await testCsrfCookie();
      await testLogin();
      await testMe();
      await testWriteWithCsrf();
      await testWriteWithoutCsrf();
      await testRequestInfo();
      await testDbCheck();
      await testLogout();
    } else {
      record('Tests suivants', 'ko', 'Non exécutés : le serveur n\'a pas répondu correctement au réveil.', '—');
    }
    testCache();

    reportText = buildReport();
    var failed = results.filter(function (r) { return r.status === 'ko'; }).length;
    setStatus(failed ? 'Terminé : ' + failed + ' échec(s). Copiez le rapport.' : 'Terminé : aucun échec. Faites aussi les vérifications manuelles ci-dessous.');
    btnRun.disabled = false;
    btnCopy.disabled = false;
  }

  async function copyReport() {
    try {
      await navigator.clipboard.writeText(reportText);
      setStatus('Rapport copié. Relisez-le avant de le transmettre.');
    } catch (e) {
      var area = document.createElement('textarea');
      area.value = reportText;
      area.setAttribute('readonly', '');
      document.body.appendChild(area);
      area.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
      document.body.removeChild(area);
      setStatus(ok ? 'Rapport copié. Relisez-le avant de le transmettre.' : 'Copie impossible : sélectionnez le tableau à la main.');
    }
  }

  var btnLogin = document.getElementById('btn-login');

  // Reconnexion seule, pour les vérifications manuelles 6-16 et 6-17
  // (le test n° 9 a fermé la session). N'ajoute rien au rapport.
  async function loginOnly() {
    btnLogin.disabled = true;
    setStatus('Reconnexion…');
    var c = await call('/csrf');
    var l = is2xx(c) ? await call('/login', { method: 'POST', body: { username: 'testeur-proto' }, csrf: true }) : c;
    setStatus(is2xx(l) ? 'Reconnecté : vous pouvez faire les vérifications 6-16 et 6-17.' : 'Reconnexion impossible : ' + describe(l) + '. Lancez d’abord tous les tests (le serveur dort peut-être).');
    btnLogin.disabled = false;
  }

  btnRun.addEventListener('click', runAll);
  btnLogin.addEventListener('click', loginOnly);
  btnCopy.addEventListener('click', copyReport);
})();
