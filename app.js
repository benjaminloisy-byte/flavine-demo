// Prototype Flavine v4 — logique de l'app (tout se passe dans le navigateur, rien n'est envoyé).
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const phone = $("#phone");
  const q = new URLSearchParams(location.search);

  // ── État (gardé dans ce navigateur seulement) ──
  const CLE = "flavine-proto-v4-clair";
  const neuf = () => ({
    langue: "fr", theme: "light", panier: [], points: SOLDE_POINTS_DEPART, prevenir: [],
    commandes: COMMANDES_DEPART.map((c) => ({ ...c, lignes: c.lignes.map((l) => [...l]) })),
  });
  let S = neuf();
  const CAPTURE = q.has("ecran");   // mode capture : état neuf, rien n'est gardé
  if (!CAPTURE) try { const s = JSON.parse(localStorage.getItem(CLE) || "null"); if (s && s.commandes) S = { ...S, ...s }; } catch (e) {}
  if (q.get("lang") && LANGS.includes(q.get("lang"))) S.langue = q.get("lang");
  if (q.get("theme") === "light" || q.get("theme") === "dark") S.theme = q.get("theme");
  const sauver = () => { if (!CAPTURE) try { localStorage.setItem(CLE, JSON.stringify(S)); } catch (e) {} };

  // ── Outils ──
  const L = () => LANGS.indexOf(S.langue);
  const t = (k, v = {}) => { let s = (T[k] || [k])[L()] ?? T[k][0]; for (const x in v) s = s.replace("{" + x + "}", v[x]); return s; };
  const loc = { fr: "fr-FR", en: "en-GB", es: "es-ES", it: "it-IT" };
  const eur = (n) => new Intl.NumberFormat(loc[S.langue], { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n);
  const nb = (n) => new Intl.NumberFormat(loc[S.langue]).format(Math.round(n));
  const pts = (montant) => Math.floor(montant * POINTS_PAR_EURO);
  const P = (id) => PRODUITS.find((p) => p.id === id);
  const nomP = (p) => p.nom[L()];
  const date = (iso) => { const d = new Date(iso + "T12:00:00"); return d.getDate() + " " + MOIS[S.langue][d.getMonth()]; };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const sansAccent = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const mol = (p, size = "") => {
    const [bg, fg, fgc] = TEINTES[p.teinte];
    return `<span class="mol ${size}" style="background:${bg};color:${S.theme === "light" ? fgc : fg}">${p.c}</span>`;
  };
  const montantLignes = (lignes) => lignes.reduce((s, [id, i, n]) => s + P(id).tailles[i][1] * n, 0);
  const descLignes = (lignes) => lignes.map(([id, i, n]) => `${nomP(P(id))} · ${n > 1 ? n + "\u00a0×\u00a0" : ""}${P(id).tailles[i][0].replace(" ", "\u00a0")}`).join(", ");

  function toast(txt) {
    $("#toastTxt").textContent = txt;
    const el = $("#toast"); el.classList.add("on");
    clearTimeout(toast.h); toast.h = setTimeout(() => el.classList.remove("on"), 2300);
  }

  // ── Bouton à glisser (réutilisable) ──
  function glisseur(el, quand) {
    const kn = $(".knob", el), tx = $(".txt", el); let d = null;
    kn.addEventListener("pointerdown", (e) => {
      if (el.classList.contains("done")) return;
      kn.setPointerCapture(e.pointerId); d = { x: e.clientX, max: el.clientWidth - 60, dx: 0 }; kn.style.transition = "none";
    });
    const bouge = (e) => { if (!d) return; d.dx = Math.max(0, Math.min(d.max, e.clientX - d.x)); kn.style.transform = `translateX(${d.dx}px)`; };
    kn.addEventListener("pointermove", bouge); window.addEventListener("pointermove", bouge);
    window.addEventListener("pointerup", () => fin()); kn.addEventListener("lostpointercapture", () => fin());
    const fin = () => {
      if (!d) return; const ok = d.dx > d.max * 0.8; d = null;
      kn.style.transition = "transform .35s cubic-bezier(.34,1.56,.64,1)";
      if (!ok) { kn.style.transform = "translateX(0)"; return; }
      kn.style.transform = `translateX(${el.clientWidth - 60}px)`; kn.textContent = "✓"; el.classList.add("done");
      tx.textContent = el.dataset.fait || ""; setTimeout(quand, 650);
    };
    kn.addEventListener("pointerup", fin); kn.addEventListener("pointercancel", fin);
    // au clavier / clic simple sur ordinateur : un double-clic valide aussi
    el.addEventListener("dblclick", () => { if (!el.classList.contains("done")) { d = { dx: 1e9, max: 1 }; fin(); } });
  }
  const slideHtml = (txt, fait) => `<div class="slide" data-fait="${esc(fait)}"><span class="shine"></span><span class="txt">${esc(txt)}</span><span class="knob">→</span></div>`;

  // ── Fiche (bottom sheet sur téléphone, panneau à droite sur ordinateur) ──
  let fiche = null;
  function ouvrir(nom, arg) {
    fiche = { nom, arg };
    const body = $("#sheetBody");
    body.innerHTML = FICHES[nom](arg);
    phone.classList.add("sheet-on"); $("#sheet").classList.add("on"); $("#sheet").scrollTop = 0;
    (APRES[nom] || (() => {}))(body, arg);
  }
  function fermer() { fiche = null; $("#sheet").classList.remove("on"); phone.classList.remove("sheet-on"); }
  $("#scrim").onclick = fermer; $("#sheetX").onclick = fermer;
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") fermer(); });

  // ── Écrans ──
  let onglet = "bord", filtre = "tout", recherche = "";
  function aller(tab) {
    onglet = tab; phone.dataset.tab = tab; phone.classList.add("anime");
    $$(".tab").forEach((x) => x.classList.toggle("on", x.dataset.tab === tab));
    $$(".screen").forEach((s) => { const on = s.dataset.screen === tab; s.classList.toggle("on", on); if (on) s.scrollTop = 0; });
  }
  $$(".tab").forEach((x) => x.addEventListener("click", () => aller(x.dataset.tab)));
  const ouvrirIa = () => ouvrir("ia");
  $("#btnIa").addEventListener("click", ouvrirIa);
  $("#btnIa").addEventListener("keydown", (e) => { if (e.key === "Enter") ouvrirIa(); });

  const enTete = () => `<div class="marque"><img src="flavine-logo.png" alt="Flavine"><span class="marque-d"><span class="pill-demo">${t("demo")}</span><span class="round" data-act="notifs"><svg viewBox="0 0 24 24"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20a2 2 0 0 0 4 0"/></svg><span class="badge">2</span></span><span class="round" data-act="panier"><svg viewBox="0 0 24 24"><path d="M5 7h14l-1.5 11h-11zM9 7V5a3 3 0 0 1 6 0v2"/></svg>${S.panier.length ? `<span class="badge">${S.panier.reduce((s, l) => s + l[2], 0)}</span>` : ""}</span></span></div>`;

  const statutTxt = (c) => ({ payee: t("st_payee"), route: t("st_route_l"), cours: t("st_cours"), livree: t("st_livree"), attente: c.annonce ? t("virement_annonce") : t("st_attente") }[c.statut]);
  const statutCls = (c) => ({ payee: "ok", route: "ok", cours: "warn", livree: "", attente: "warn" }[c.statut]);
  const statutIco = (c) => ({ payee: "✓", route: "🚚", cours: "⏳", livree: "✓", attente: "€" }[c.statut]);

  function rendreBord() {
    const enCours = S.commandes.find((c) => c.statut === "attente") || S.commandes.find((c) => c.statut === "route");
    const aVenir = S.commandes.filter((c) => ["attente", "cours", "route"].includes(c.statut)).reduce((s, c) => s + pts(montantLignes(c.lignes)), 0);
    let tete = "";
    if (enCours && enCours.statut === "attente") {
      tete = `<div class="banner track tete pay" data-act="payer" data-ref="${enCours.ref}"><div><span class="track-k"><i></i>${t("a_payer")}</span><b>${esc(eur(montantLignes(enCours.lignes)))}</b><small>${esc(enCours.ref)} · ${esc(statutTxt(enCours))}</small><span class="track-bar"><span style="width:20%"></span></span></div><span class="go">→</span></div>`;
    } else if (enCours) {
      tete = `<div class="banner track tete" data-act="suivi" data-ref="${enCours.ref}"><div><span class="track-k"><i></i>${t("en_route_1")}</span><b>${esc(descLignes(enCours.lignes))}</b><small>${t("livree_demain")}</small><span class="track-bar"><span></span></span></div><span class="go">→</span></div>`;
    }
    const lignes = S.commandes.map((c) => `<div class="item order-row" data-act="${c.statut === "attente" ? "payer" : "suivi"}" data-ref="${c.ref}"><span class="mol" ${c.statut === "cours" || c.statut === "attente" ? 'style="background:rgba(255,181,71,.16);color:var(--amber)"' : c.statut === "livree" ? 'style="background:var(--card2);color:var(--mute)"' : ""}>${statutIco(c)}</span><div><b>${esc(descLignes(c.lignes))}</b><small class="${statutCls(c)}">${esc(statutTxt(c))}</small></div><div class="r"><b>${esc(eur(montantLignes(c.lignes)))}</b><small>${date(c.date)}</small></div></div>`).join("");
    $("#scrBord").innerHTML = `${enTete()}
      <label class="search large"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg><input placeholder="${esc(t("rech_cmd"))}" data-act-input="ia"></label>
      ${tete}
      <div class="actions">
        <span class="action" data-act="docs" data-k="bon"><span class="ic"><svg viewBox="0 0 24 24"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg></span>${t("bons")}</span>
        <span class="action" data-act="docs" data-k="facture"><span class="ic"><svg viewBox="0 0 24 24"><path d="M7 3h7l4 4v14H7zM14 3v4h4"/></svg></span>${t("factures")}</span>
        <span class="action" data-act="docs" data-k="coa"><span class="ic"><svg viewBox="0 0 24 24"><path d="M9 12l2 2 4-4M12 3l8 4v5c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V7z"/></svg></span>${t("coa")}</span>
        <span class="action" data-act="recommander"><span class="ic"><svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 0 3-6.2M4 4v4h4"/></svg></span>${t("recommander")}</span>
      </div>
      ${(() => { const mois = {}; S.commandes.forEach((c, k) => { const m = c.date.slice(0, 7); (mois[m] = mois[m] || []).push(k); });
        return Object.keys(mois).map((m) => { const [a, mm] = m.split("-"); const ls = lignes.split('<div class="item order-row"').slice(1).map((x) => '<div class="item order-row"' + x);
          return `<div class="card"><div class="card-h"><b>${MOIS_LONG[S.langue][+mm - 1]} ${a}</b><span>${t("n_commandes", { n: mois[m].length })}</span></div>${mois[m].map((k) => ls[k]).join("")}</div>`; }).join(""); })()}`;
  }

  function rendreProduits() {
    const r = sansAccent(recherche.trim());
    const ok = PRODUITS.filter((p) => p.stock !== "bientot")
      .filter((p) => filtre === "tout" || (filtre === "stock" && p.stock === "ok") || (filtre === "pheur" && p.label === "Ph. Eur.") || (filtre === "coa" && p.label === "CoA.eu") || (filtre === "poudre" && p.forme === "poudre"))
      .filter((p) => !r || p.nom.some((n) => sansAccent(n).includes(r)) || p.cas.includes(r));
    const bientot = PRODUITS.filter((p) => p.stock === "bientot").filter((p) => !r || p.nom.some((n) => sansAccent(n).includes(r)));
    const chip = (k, txt) => `<span class="chip ${filtre === k ? "on" : ""}" data-filtre="${k}">${txt}</span>`;
    const scr = $("#scrProduits");
    const garderFocus = document.activeElement && document.activeElement.id === "rechProd";
    scr.innerHTML = `${enTete()}
      <div class="titre"><h2>${t("produits_titre")}</h2><span>${t("n_refs", { n: PRODUITS.length })}</span></div>
      <label class="search large"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg><input id="rechProd" value="${esc(recherche)}" placeholder="${esc(t("rech_prod"))}"></label>
      <div class="banner" data-act="demande"><div><b>${t("hors_cat")}</b><small>${t("hors_cat_s")}</small></div><span class="go">→</span></div>
      <div class="card"><div class="card-h"><b>${t("en_stock")}</b><span>${t("prix_kg")}</span></div>
        ${ok.length ? ok.map((p) => `<div class="item" data-act="produit" data-id="${p.id}">${mol(p)}<div><b>${esc(nomP(p))}</b><small class="${p.stock === "ok" ? "ok" : "warn"}">● ${p.stock === "ok" ? t("en_stock") : t("stock_limite")} · ${p.label}</small></div><div class="r"><b>${esc(eur(p.tailles[1][1]))}</b><small>/kg</small></div></div>`).join("") : `<p class="empty">${t("aucun_resultat")}</p>`}
      </div>
      ${bientot.length ? `<div class="card"><div class="card-h"><b>${t("bientot")}</b><span>${t("etre_prevenu")}</span></div>
        ${bientot.map((p) => `<div class="item" data-act="prevenir" data-id="${p.id}">${mol(p)}<div><b>${esc(nomP(p))}</b><small>${t("reappro")}</small></div><div class="r"><span class="chev">${S.prevenir.includes(p.id) ? "✓" : "🔔"}</span></div></div>`).join("")}</div>` : ""}`;
    const inp = $("#rechProd", scr);
    inp.addEventListener("input", () => { recherche = inp.value; rendreProduits(); });
    if (garderFocus) { const i = $("#rechProd"); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
  }

  function rendreCompte() {
    $("#scrCompte").innerHTML = `
      <div class="profile"><span class="avatar">PC</span><b>Pharmacie du Centre</b><small>${t("compte_verifie")}</small></div>
      <div class="card menu">
        <div class="item"><span class="ico">🏥</span><div><b>${t("officine")}</b><small>${t("officine_s")}</small></div><span class="chev">›</span></div>
        <div class="item"><span class="ico">👥</span><div><b>${t("equipe")}</b><small>${t("equipe_s")}</small></div><span class="chev">›</span></div>
        <div class="item" data-act="notifs"><span class="ico">🔔</span><div><b>${t("notifs")}</b><small>${t("notifs_s")}</small></div><span class="chev">›</span></div>
        <div class="item"><span class="ico">🌐</span><div><b>${t("langue")}</b></div><span class="langs">${LANGS.map((l) => `<button data-langue="${l}" class="${S.langue === l ? "on" : ""}">${l.toUpperCase()}${l === "it" ? `<sup class="neuf">${t("lang_nouveau")}</sup>` : ""}</button>`).join("")}</span></div>
      </div>
      <div class="card theme-card"><div class="theme-h"><b>${t("apparence")}</b><small>${t("apparence_s")}</small></div>
        <div class="theme-pick">
          <button class="theme-opt ${S.theme === "dark" ? "on" : ""}" data-theme="dark"><span class="theme-prev dark"><i></i><i></i><i></i></span><span class="theme-lbl">${t("sombre")}</span></button>
          <button class="theme-opt ${S.theme === "light" ? "on" : ""}" data-theme="light"><span class="theme-prev light"><i></i><i></i><i></i></span><span class="theme-lbl">${t("clair")}</span></button>
        </div></div>
      <div class="card menu">
        <div class="item"><span class="ico">🔬</span><div><b>${t("fl_savoir")}</b><small>${t("fl_savoir_s")}</small></div><span class="chev">›</span></div>
        <div class="item"><span class="ico">🛡️</span><div><b>${t("fl_qualite")}</b><small>${t("fl_qualite_s")}</small></div><span class="chev">›</span></div>
        <div class="item"><span class="ico">🌍</span><div><b>${t("fl_implant")}</b><small>${t("fl_villes")}</small></div></div>
      </div>
      <div class="card menu"><div class="item" data-act="equipe"><span class="ico">💬</span><div><b>${t("ecrire")}</b><small>${t("ecrire_s")}</small></div><span class="chev">›</span></div></div>
      <p class="note-demo">${t("demo_note")}</p>
      <div class="btns un" style="margin-top:12px"><button class="btn" data-act="reset">${t("reinitialiser")}</button></div>`;
  }

  function rendreFlavine() {
    const hist = S.commandes.filter((c) => c.statut === "livree" || c.statut === "payee" || c.statut === "route").map((c) => `<div class="item"><span class="mol" style="background:rgba(61,220,132,.15);color:var(--green)">+</span><div><b>${esc(descLignes(c.lignes))}</b><small>${esc(c.ref)} · ${date(c.date)}</small></div><div class="r"><b class="ok">+ ${nb(pts(montantLignes(c.lignes)))}</b><small>pts</small></div></div>`).join("");
    const echanges = (S.echanges || []).map((e) => { const k = CARTES.find((x) => x.id === e.id); return `<div class="item"><span class="mol" style="background:${k.fond};color:${k.encre};font-size:11px">${k.court}</span><div><b>${esc(k.nom)} · ${esc(eur(e.v))}</b><small>${t("pts_envoyee")}</small></div><div class="r"><b>− ${nb(e.p)}</b><small>pts</small></div></div>`; }).join("");
    $("#scrFlavine").innerHTML = `${enTete()}
      <div class="pts-hero"><small>${t("pts_titre")}</small><span class="num">${nb(S.points)}<sup>pts</sup></span><span class="pill"><i></i>${esc(t("pts_vaut", { v: eur(Math.floor(S.points / 20)) }))}</span></div>
      <div class="titre petit"><h2>${t("pts_echanger")}</h2><span>${t("pts_regle")}</span></div>
      <div class="cartes">${CARTES.map((k) => k.valeurs.map(([v, p]) => `<div class="carte" data-act="carte" data-id="${k.id}" data-v="${v}" data-p="${p}" style="background:${k.fond};color:${k.encre}"><span class="marque-c">${k.html}</span><span class="v">${esc(eur(v))}</span><span class="cout ${S.points >= p ? "" : "manque"}">${nb(p)} pts</span></div>`).join("")).join("")}</div>
      <p class="note-demo">${t("pts_demo")}</p>
      ${echanges ? `<div class="card"><div class="card-h"><b>${t("pts_mes_echanges")}</b></div>${echanges}</div>` : ""}
      <div class="card"><div class="card-h"><b>${t("pts_historique")}</b></div>${hist}</div>
`;
  }

  function rendreTout() {
    document.documentElement.lang = S.langue;
    phone.classList.toggle("light", S.theme === "light");
    $('meta[name="theme-color"]').content = S.theme === "light" ? "#f3f2ef" : "#07070a";
    document.body.style.setProperty("--bg-page", S.theme === "light" ? "#f3f2ef" : "#07070a");
    $$("[data-t]").forEach((el) => (el.textContent = t(el.dataset.t)));
    $("#introTxt").textContent = t("demo_note");
    $("#introLangs").innerHTML = LANGS.map((l) => `<button data-langue="${l}" class="${S.langue === l ? "on" : ""}">${l.toUpperCase()}${l === "it" ? `<sup class="neuf">${t("lang_nouveau")}</sup>` : ""}</button>`).join("");
    rendreBord(); rendreProduits(); rendreCompte(); rendreFlavine();
    if (fiche && fiche.nom !== "ia") ouvrir(fiche.nom, fiche.arg);
    sauver();
  }

  // ── Panier ──
  function ajouter(id, i, n) {
    const l = S.panier.find((x) => x[0] === id && x[1] === i);
    if (l) l[2] += n; else S.panier.push([id, i, n]);
    sauver(); rendreBord(); rendreProduits();
  }
  function commander() {
    const d = new Date();
    const ymd = String(d.getFullYear()).slice(2) + String(d.getMonth() + 1).padStart(2, "0") + String(d.getDate()).padStart(2, "0");
    const code = Array.from({ length: 4 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 32)]).join("");
    const c = { ref: `FLV-${ymd}-${code}`, date: d.toISOString().slice(0, 10), statut: "attente", lignes: S.panier.map((l) => [...l]) };
    S.commandes.unshift(c); S.panier = []; sauver(); rendreBord(); rendreProduits();
    return c;
  }

  // ── Documents (exemples) ──
  function documents() {
    const out = [];
    S.commandes.forEach((c) => {
      if (c.statut === "attente") return;
      out.push({ k: "bon", titre: t("bon_commande"), sous: c.ref, ref: c.ref, ids: c.lignes.map((l) => l[0]) });
      if (c.statut !== "cours") out.push({ k: "facture", titre: t("facture"), sous: c.ref, ref: c.ref, ids: c.lignes.map((l) => l[0]) });
      c.lignes.forEach(([id]) => { const p = P(id); if (p.lot && !out.some((x) => x.k === "coa" && x.id === id)) out.push({ k: "coa", titre: `CoA · ${nomP(p)}`, sous: `${t("lot")} ${p.lot}`, id, ids: [id] }); });
    });
    return out;
  }
  const docHtml = (d) => `<div class="doc-l"><span class="ico">${d.k === "coa" ? "✓" : "PDF"}</span><div><b>${esc(d.titre)}</b><small>${esc(d.sous)}</small></div><span class="dl" data-act="dl">↓</span></div>`;

  // ── Contenu des fiches ──
  const FICHES = {
    produit: ({ id, i = 1, n = 1 }) => {
      const p = P(id); const m = p.tailles[i][1] * n;
      return `<div class="sh-top">${mol(p)}<div><b>${esc(nomP(p))}</b><small>${t(p.forme)} · CAS ${p.cas}</small></div></div>
        <div class="bigprice">${esc(eur(m))} <span>${t("ht")}</span></div>
        <span class="gain" style="margin:0 0 4px">${esc(t("pts_gagnes_fiche", { n: nb(pts(m)) }))}</span>
        <div class="tags"><span class="tag">${p.label}</span><span class="tag">${t("qualite")}</span><span class="tag">BPP</span></div>
        <p class="lbl">${t("cond")}</p>
        <div class="seg" id="seg"><span class="thumb" style="transform:translateX(calc(${i} * (100% + 4px)))"></span>${p.tailles.map(([lb, px], k) => `<button data-i="${k}" class="${k === i ? "on" : ""}">${lb}<small>${esc(eur(px))}</small></button>`).join("")}</div>
        <div class="qty"><span class="lbl" style="margin:0">${t("quantite")}</span><div class="st"><button data-n="-1">−</button><span>${n}</span><button data-n="1">+</button></div></div>
        <div class="docs"><div class="doc" data-act="dl">${t("coa_lot")}<small>PDF · ${t("lot")} ${p.lot}</small></div><div class="doc" data-act="dl">${t("fds")}<small>PDF</small></div></div>
        ${slideHtml(t("glisser_ajouter"), t("ajoute"))}`;
    },
    panier: () => {
      if (!S.panier.length) return `<h3>${t("panier")}</h3><div class="empty">${t("panier_vide")}<br><button class="btn w" data-act="voir-produits">${t("voir_produits")}</button></div>`;
      const tot = montantLignes(S.panier);
      return `<h3>${t("panier")}</h3><p class="sous">${t("n_articles", { n: S.panier.reduce((s, l) => s + l[2], 0) })}</p>
        ${S.panier.map(([id, i, n], k) => { const p = P(id); return `<div class="ligne"><div><b>${esc(nomP(p))} · ${p.tailles[i][0]}</b><small>${p.label} · ${t("lot")} ${p.lot}</small><span class="q"><button data-k="${k}" data-n="-1">−</button><span>${n}</span><button data-k="${k}" data-n="1">+</button><a data-k="${k}" data-n="0">${t("retirer")}</a></span></div><span class="px">${esc(eur(p.tailles[i][1] * n))}</span></div>`; }).join("")}
        <div class="total"><span>${t("total_ht")}</span><b>${esc(eur(tot))}</b></div>
        <div class="pointsbox"><span class="plus">+ ${nb(pts(tot))}</span><div><b>${t("pts_gagnes")}</b><small>${t("credites_paye")}</small></div></div>
        ${slideHtml(t("glisser_commander"), t("commande_envoyee"))}`;
    },
    payer: ({ ref }) => {
      const mode = "app";
      const c = S.commandes.find((x) => x.ref === ref); const tot = montantLignes(c.lignes);
      if (c.statut !== "attente") return FICHES.paye({ ref });
      const tete = `<h3>${t("pay_titre")}</h3><p class="sous">${esc(ref)} · ${esc(descLignes(c.lignes))}</p>
        <div class="bigprice" style="margin-top:0">${esc(eur(tot))} <span>${t("ht")}</span></div>`;
      if (mode === "app") return tete + `
        <div class="pay-etapes">
          <div><i>1</i><span>${t("pay_e1")}</span></div>
          <div><i>2</i><span>${t("pay_e2")}</span></div>
          <div><i>3</i><span>${t("pay_e3")}</span></div>
        </div>
        <div class="pointsbox" style="margin:4px 0 16px"><span class="plus">+ ${nb(pts(tot))}</span><div><b>${t("pts_titre")}</b><small>${t("pay_pts_tout_de_suite")}</small></div></div>
        <button class="btn-payer" id="btnPayer"><span>${t("pay_bouton", { m: esc(eur(tot)) })}</span><span class="sepa" aria-label="SEPA">SEPA</span></button>
        <p class="secu">${t("pay_secu")}</p>`;
      return tete + `
        <p class="lbl" style="margin:4px 0 8px">${t("sepa")}</p>
        <div class="champ"><div><small>${t("beneficiaire")}</small><b>Flavine Pharma France</b></div><span class="cp" data-copie="Flavine Pharma France">${t("copier")}</span></div>
        <div class="champ"><div><small>${t("iban_ex")}</small><b>FR76 0000 0000 0000 0000 0000 000</b></div><span class="cp" data-copie="FR76 0000 0000 0000 0000 0000 000">${t("copier")}</span></div>
        <div class="champ"><div><small>${t("reference")}</small><b>${esc(ref)}</b></div><span class="cp" data-copie="${esc(ref)}">${t("copier")}</span></div>
        <div class="pointsbox" style="margin:12px 0 16px"><span class="plus">+ ${nb(pts(tot))}</span><div><b>${t("pts_titre")}</b><small>${t("credites_reception")}</small></div></div>
        <p class="sous" style="margin:0 0 14px;text-wrap:balance">${t("confirme_reception")}</p>
        <div class="btns un"><button class="btn w" data-act="virement-fait" data-ref="${esc(ref)}">${t("fait_virement")}</button><button class="btn" data-act="copier-tout" data-ref="${esc(ref)}">${t("copier_tout")}</button></div>`;
    },
    paye: ({ ref }) => {
      const c = S.commandes.find((x) => x.ref === ref); const tot = montantLignes(c.lignes);
      return `<div class="pay-ok"><span class="rond">✓</span><h3>${t("pay_ok")}</h3><p class="sous">${esc(ref)} · ${esc(eur(tot))} ${t("ht")}</p></div>
        <div class="pointsbox"><span class="plus">+ ${nb(pts(tot))}</span><div><b>${t("pts_titre")}</b><small>${t("pay_pts_credites", { n: nb(S.points) })}</small></div></div>
        <p class="sous" style="text-wrap:balance">${t("pay_ok_s")}</p>
        <div class="btns un"><button class="btn w" data-act="suivi" data-ref="${esc(ref)}">${t("pay_suivre")}</button><button class="btn" data-act="dl">${t("facture")}</button></div>`;
    },
    suivi: ({ ref }) => {
      const c = S.commandes.find((x) => x.ref === ref); const tot = montantLignes(c.lignes);
      const etapes = c.statut === "livree" ? ["done", "done", "done", "done"] : c.statut === "route" ? ["done", "done", "now", ""] : ["done", "now", "", ""];
      const ico = statutIco(c);
      return `<div class="sh-top"><span class="mol" style="background:rgba(61,220,132,.15);color:var(--green)">${ico}</span><div><b>${esc(ref)}</b><small>${esc(descLignes(c.lignes))}</small></div></div>
        <div class="bigprice">${esc(eur(tot))} <span>${t("ht")}</span></div>
        <div class="timeline">
          <div class="tl ${etapes[0]}"><b>${t("suivi_envoyee")}</b><small>${date(c.date)}</small></div>
          <div class="tl ${etapes[1]}"><b>${t("suivi_confirmee")}</b><small>${etapes[1] === "now" ? t("st_cours") : date(c.date)}</small></div>
          <div class="tl ${etapes[2]}"><b>${t("suivi_route")}</b><small>${c.statut === "route" ? t("livraison_prevue") : "—"}</small></div>
          <div class="tl ${etapes[3]}"><b>${t("suivi_livree")}</b><small>${c.statut === "livree" ? t("st_livree") : "—"}</small></div>
        </div>
        <div class="btns"><button class="btn" data-act="dl">${t("bon_commande")}</button><button class="btn w" data-act="recommander" data-ref="${esc(ref)}">${t("recommander")}</button></div>`;
    },
    docs: ({ k } = {}) => {
      const ds = documents().filter((d) => !k || d.k === k);
      return `<h3>${t("docs_titre")}</h3><p class="sous">${t("docs_sous")}</p>${ds.map(docHtml).join("")}<p class="note-demo">${t("doc_demo")}</p>`;
    },
    demande: ({ mol: m = "" } = {}) => `<h3>${t("demande_titre")}</h3><p class="sous">${t("demande_sous")}</p>
      <label class="champ col"><small>${t("demande_mol")}</small><input id="dMol" value="${esc(m)}"></label>
      <label class="champ col"><small>${t("demande_qte")}</small><input id="dQte" placeholder="1 kg"></label>
      <div class="btns un" style="margin-top:14px"><button class="btn rouge" data-act="demande-ok">${t("demande_envoyer")}</button></div>`,
    carte: ({ id, v, p }) => {
      const k = CARTES.find((x) => x.id === id); const assez = S.points >= p;
      return `<div class="carte grande" style="background:${k.fond};color:${k.encre}"><span class="marque-c">${k.html}</span><span class="v">${esc(eur(v))}</span><span class="cout">${t("carte_cadeau")}</span></div>
        <h3 style="margin-top:18px">${esc(k.nom)} · ${esc(eur(v))}</h3><p class="sous">${t("pts_contre", { p: nb(p) })}</p>
        <div class="ligne"><span>${t("pts_solde")}</span><b>${nb(S.points)} pts</b></div>
        <div class="ligne"><span>${t("pts_apres")}</span><b>${assez ? nb(S.points - p) + " pts" : "—"}</b></div>
        <p class="sous" style="margin:14px 0;text-wrap:balance">${t("pts_email")}</p>
        ${assez ? slideHtml(t("pts_glisser", { p: nb(p) }), t("pts_echange_ok")) : `<p class="empty">${esc(t("pts_manque", { n: nb(p - S.points) }))}</p>`}
        <p class="note-demo">${t("pts_demo")}</p>`;
    },
    notifs: () => `<h3>${t("notif_titre")}</h3><p class="sous"></p>
      <div class="doc-l" data-act="suivi" data-ref="FLV-261211-EKFG"><span class="ico">🚚</span><div><b>${t("notif_1")}</b><small>FLV-261211-EKFG</small></div><span class="chev">›</span></div>
      <div class="doc-l" data-act="docs" data-k="coa"><span class="ico">✓</span><div><b>${t("notif_2")}</b><small>${esc(nomP(P("clo")))}</small></div><span class="chev">›</span></div>`,
    equipe: () => `<div class="chat-tete">
        <span class="chat-av"><svg viewBox="0 0 24 24"><circle cx="12" cy="8.5" r="3.6"/><path d="M5 20c1.3-3.6 4-5.4 7-5.4s5.7 1.8 7 5.4"/></svg></span>
        <div><h3>${t("eq_nom")}</h3><small class="chat-humain"><i></i>${t("eq_humain")}</small></div>
      </div>
      <p class="chat-horaires">${t("eq_horaires")}</p>
      <div class="chat-fil" id="eqFil">
        <span class="chat-jour">${t("eq_jour")}</span>
        <div class="bul eux">${t("eq_bonjour")}<small>${t("eq_signe")} · 9:12</small></div>
      </div>
      <form class="chat-saisie" id="eqForm"><input id="eqInput" autocomplete="off" placeholder="${esc(t("eq_placeholder"))}"><button type="submit" aria-label="${esc(t("eq_envoye"))}"><svg viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6"/></svg></button></form>
      <p class="note-demo">${t("eq_demo")}</p>`,
    ia: () => `<div class="ia-hero" id="iaHero">
        <button class="orbe" id="orbe" aria-label="${esc(t("ia_parler"))}"><canvas id="orbeCv" width="264" height="264"></canvas></button>
        <div class="ia-titres"><h3>${t("ia_nom")}</h3><p class="sous">${t("ia_sous")}</p></div>
        <button class="parler" id="btnParler"><svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M9 21h6"/></svg><span>${t("ia_parler")}</span></button>
      </div>
      <div class="ia-zone" id="iaFil"><div class="ia">${t("ia_bonjour")}</div></div>
      <div class="sugg cartes-ia"><span class="chip" data-dire="${esc(t("ia_s1"))}"><b>🛒</b>${t("ia_s1")}</span><span class="chip" data-dire="${esc(t("ia_s2"))}"><b>📄</b>${t("ia_s2")}</span><span class="chip" data-dire="${esc(t("ia_s3"))}"><b>🚚</b>${t("ia_s3")}</span></div>
      <form class="saisie" id="iaForm"><input id="iaInput" autocomplete="off" placeholder="${esc(t("ia_placeholder"))}"><button type="button" class="action-saisie" id="btnMic" aria-label="${esc(t("ia_parler"))}"><svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M9 21h6"/></svg></button></form>
      <p class="note-demo">${t("ia_demo_note")}</p>`,
  };

  // ── Comportements après ouverture ──
  const APRES = {
    equipe: (b) => {
      const f = $("#eqForm", b), inp = $("#eqInput", b), fil = $("#eqFil", b);
      f.onsubmit = (e) => {
        e.preventDefault(); const v = inp.value.trim(); if (!v) return; inp.value = "";
        const h = new Date(); const hh = `${h.getHours()}:${String(h.getMinutes()).padStart(2, "0")}`;
        fil.insertAdjacentHTML("beforeend", `<div class="bul moi">${esc(v)}<small>${hh} · ${t("eq_envoye")} ✓</small></div>`);
        if (!fil.querySelector(".chat-info")) setTimeout(() => { fil.insertAdjacentHTML("beforeend", `<p class="chat-info">${t("eq_transmis")}</p>`); $("#sheet").scrollTop = 1e6; }, 700);
        $("#sheet").scrollTop = 1e6;
      };
    },
    carte: (b, a) => {
      const sl = $(".slide", b);
      if (sl) glisseur(sl, () => { S.points -= a.p; (S.echanges = S.echanges || []).unshift({ id: a.id, v: a.v, p: a.p }); sauver(); rendreTout(); fermer(); toast(t("pts_echange_ok")); });
    },
    payer: (b, a) => {
      const bt = $("#btnPayer", b);
      if (bt) bt.onclick = () => {
        if (bt.disabled) return; bt.disabled = true; bt.classList.add("en-cours"); bt.innerHTML = `<i class="roue"></i>${t("pay_en_cours")}`;
        const c = S.commandes.find((x) => x.ref === a.ref);
        setTimeout(() => { c.statut = "payee"; S.points += pts(montantLignes(c.lignes)); sauver(); rendreBord(); ouvrir("paye", { ref: a.ref }); }, 1400);
      };
    },
    produit: (b, a) => {
      $$("#seg button", b).forEach((x) => (x.onclick = () => ouvrir("produit", { ...a, i: +x.dataset.i })));
      $$(".qty button", b).forEach((x) => (x.onclick = () => ouvrir("produit", { ...a, n: Math.max(1, (a.n || 1) + +x.dataset.n) })));
      glisseur($(".slide", b), () => { ajouter(a.id, a.i ?? 1, a.n || 1); fermer(); toast(t("ajoute")); });
    },
    panier: (b) => {
      $$(".q [data-k]", b).forEach((x) => (x.onclick = () => {
        const l = S.panier[+x.dataset.k]; const d = +x.dataset.n;
        if (d === 0) S.panier.splice(+x.dataset.k, 1); else { l[2] += d; if (l[2] < 1) S.panier.splice(+x.dataset.k, 1); }
        sauver(); rendreBord(); rendreProduits(); ouvrir("panier");
      }));
      const sl = $(".slide", b); if (sl) glisseur(sl, () => { const c = commander(); ouvrir("payer", { ref: c.ref }); });
    },
    ia: (b) => {
      const f = $("#iaForm", b), inp = $("#iaInput", b);
      f.onsubmit = (e) => { e.preventDefault(); const v = inp.value.trim(); if (v) { inp.value = ""; dire(v); } };
      const bm = $("#btnMic", b);
      const majBouton = () => { const plein = inp.value.trim().length > 0; bm.classList.toggle("envoi", plein); bm.innerHTML = plein ? '<svg viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6"/></svg>' : '<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M9 21h6"/></svg>'; };
      inp.addEventListener("input", majBouton);
      bm.onclick = () => { if (bm.classList.contains("envoi")) { f.requestSubmit(); majBouton(); } else micro(inp); };
      inp.addEventListener("keydown", (e) => { if (e.key === "Enter") setTimeout(majBouton, 0); });
      [$("#btnParler", b), $("#orbe", b)].forEach((x) => x && (x.onclick = () => micro(inp)));
      orbeAnime();
      $$("[data-dire]", b).forEach((c) => (c.onclick = () => dire(c.dataset.dire)));
      if (window.matchMedia("(min-width: 1000px)").matches) inp.focus();
      if (ouvrir.premier) { const v = ouvrir.premier; ouvrir.premier = null; dire(v); }
    },
  };

  // ── Agent IA (réponses préparées, tout en local) ──
  function bulle(html, cls = "ia") {
    const fil = $("#iaFil"); if (!fil) return null;
    const el = document.createElement("div"); el.className = cls; el.innerHTML = html; fil.appendChild(el);
    el.scrollIntoView({ behavior: "smooth", block: "end" }); return el;
  }
  function comprendre(txt) {
    const s = " " + sansAccent(txt) + " ";
    const prod = PRODUITS.find((p) => p.alias.some((a) => s.includes(a)) || p.nom.some((n) => s.includes(sansAccent(n).split(" ")[0])));
    const m = s.match(/(\d+(?:[.,]\d+)?)\s*(kg|kilo|kilos|chili|g|gr|gramme|grammes|gramos|grammi)\b/);
    let grammes = null; if (m) grammes = parseFloat(m[1].replace(",", ".")) * (m[2].startsWith("k") ? 1000 : 1);
    const a = (mots) => mots.some((w) => s.includes(w));
    if (a(["coa", "certificat", "certificate", "certificado", "certificato", "fattura", "bolla", "facture", "invoice", "factura", "bon de", "order form", "albaran", "document", "fiche de securite", "safety", "ficha", "fds", "sds"])) {
      const k = a(["facture", "invoice", "factura", "fattura"]) ? "facture" : a(["bon de", "order form", "albaran", "bolla"]) ? "bon" : a(["coa", "certificat", "certificate", "certificado", "certificato"]) ? "coa" : null;
      return { type: "docs", k, prod };
    }
    if (a(["ou en est", "suivi", "track", "a che punto", "consegna", "il mio ordine", "where is", "donde esta", "seguimiento", "livraison", "delivery", "entrega", "ma commande", "my order", "mi pedido", "statut", "status", "estado"])) return { type: "suivi" };
    if (a(["point", "fidelite", "loyalty", "puntos", "fidelidad", "punti", "fedelta"])) return { type: "points" };
    if (prod) return { type: "commande", prod, grammes };
    if (a(["commander", "order", "pedir", "quiero", "ordinare", "vorrei", "acheter", "buy", "besoin", "need", "necesito", "ajoute", "add", "anade"])) {
      const reste = txt.replace(/\d+(?:[.,]\d+)?\s*(kg|kilos?|g|gr|grammes?|gramos)\b/gi, "").replace(/\b(j'aimerais|je voudrais|commander|order|pedir|quiero|i'd like to|i would like|de|du|of|un|une|a|el|la|le|des|kg)\b/gi, "").replace(/[^\p{L}\p{N} -]/gu, "").trim();
      return { type: "inconnu", nom: reste || txt };
    }
    return { type: "aide" };
  }
  function tailleDepuis(p, g) {
    if (!g) return null;
    const tg = p.tailles.map(([lb]) => (lb.includes("kg") ? parseFloat(lb) * 1000 : parseFloat(lb)));
    for (let i = tg.length - 1; i >= 0; i--) if (g >= tg[i] && g % tg[i] === 0) return [i, g / tg[i]];
    const i = tg.findIndex((x) => x >= g); return i >= 0 ? [i, 1] : [tg.length - 1, Math.ceil(g / tg[tg.length - 1])];
  }
  function orbeAnime() {
    const cv = $("#orbeCv"); if (!cv) return;
    const ctx = cv.getContext("2d"), W = cv.width, C = W / 2;
    const reduit = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const N = 12; let t0 = performance.now(), amp = 0;
    function frame(now) {
      if (!document.body.contains(cv)) return;
      const o = $("#orbe"), ecoute = o && o.classList.contains("ecoute"), pense = o && o.classList.contains("pense");
      const t = (now - t0) / 1000 * (pense ? 2.6 : ecoute ? 1.6 : 0.55);
      amp += ((ecoute ? 1 : pense ? 0.5 : 0) - amp) * 0.08;
      const clair = phone.classList.contains("light");
      ctx.clearRect(0, 0, W, W);
      const R = W * 0.40;
      for (let i = 0; i < N; i++) {
        const k = i / N;
        const tilt = Math.PI * k + t * 0.35;
        const rot = t * 0.5 + k * Math.PI * 2 / 3;
        const wob = 1 + amp * 0.07 * Math.sin(t * 6 + i * 1.7);
        ctx.beginPath();
        ctx.ellipse(C, C, R * wob, Math.abs(Math.cos(tilt)) * R * wob + 0.5, rot, 0, Math.PI * 2);
        const a = 0.25 + 0.5 * Math.abs(Math.sin(tilt + t * 0.3));
        ctx.strokeStyle = clair ? `rgba(209,18,27,${a})` : `rgba(255,59,65,${a})`;
        ctx.lineWidth = 1; ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(C, C, R + 6 + amp * 10 * (0.5 + 0.5 * Math.sin(t * 5)), 0, Math.PI * 2);
      ctx.strokeStyle = clair ? `rgba(20,21,26,${0.10 + amp * 0.2})` : `rgba(255,255,255,${0.12 + amp * 0.2})`; ctx.lineWidth = 1; ctx.stroke();
      if (!reduit) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }
  function etatOrbe(e) { const o = $("#orbe"); if (!o) return; o.classList.remove("ecoute", "pense"); if (e) o.classList.add(e); }
  function dire(txt) {
    const h = $("#iaHero"); if (h) h.classList.add("compact");
    bulle(esc(txt), "moi");
    const tape = bulle("<i></i><i></i><i></i>", "ia tape");
    etatOrbe("pense");
    setTimeout(() => { tape && tape.remove(); etatOrbe(); repondre(comprendre(txt)); }, 900);
  }

  // ── Micro : dictée Claude si la page la reçoit, sinon reconnaissance du navigateur, sinon démo ──
  let dictee = null, dicteeEnCours = false;
  try { if (window.claude && claude.use) claude.use("dictation").then((d) => { dictee = d; }).catch(() => {}); } catch (e) {}
  const LOC_VOIX = { fr: "fr-FR", en: "en-GB", es: "es-ES", it: "it-IT" };
  function ecouteUI(on, inp) {
    etatOrbe(on ? "ecoute" : null);
    $$("#btnMic, #btnParler").forEach((x) => x.classList.toggle("on", on));
    const lb = $("#btnParler span"); if (lb) lb.textContent = on ? t("ia_ecoute") : t("ia_parler");
    if (inp) inp.placeholder = on ? t("ia_ecoute") : t("ia_placeholder");
  }
  function envoyerSiTexte(inp) { const v = inp.value.trim(); if (v) { inp.value = ""; dire(v); } }
  function micro(inp) {
    // 1) dictée de la plateforme Claude (dans la page privée, pour l'organisation)
    if (dictee) {
      if (dicteeEnCours) { dictee.stop().catch(() => {}); return; }
      dicteeEnCours = true;
      const base = inp.value;
      const u1 = dictee.onPartial(({ text }) => { if (text) inp.value = (base + " " + text).trim(); });
      let fin = base;
      const u2 = dictee.onFinal(({ text }) => { fin = (fin ? fin + text : text.trimStart()); inp.value = fin; });
      const u3 = dictee.onState(({ state }) => {
        ecouteUI(state !== "idle", inp);
        if (state === "idle") { dicteeEnCours = false; u1(); u2(); u3(); envoyerSiTexte(inp); }
      });
      dictee.start({ language: S.langue }).catch(() => { dicteeEnCours = false; u1(); u2(); u3(); ecouteUI(false, inp); demo(inp); });
      return;
    }
    // 2) reconnaissance vocale du navigateur
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SR && !micro.srEchec) {
      if (micro.sr) { micro.sr.stop(); return; }
      try {
        const r = new SR(); micro.sr = r; r.lang = LOC_VOIX[S.langue]; r.interimResults = true;
        r.onresult = (e) => { inp.value = Array.from(e.results).map((x) => x[0].transcript).join(" "); };
        r.onend = () => { micro.sr = null; ecouteUI(false, inp); envoyerSiTexte(inp); };
        r.onerror = (e) => { micro.sr = null; ecouteUI(false, inp); if (e.error === "not-allowed" || e.error === "service-not-allowed" || e.error === "network") { micro.srEchec = true; demo(inp); } };
        r.start(); ecouteUI(true, inp); return;
      } catch (e) { micro.sr = null; micro.srEchec = true; }
    }
    // 3) démo : on simule une phrase dictée
    demo(inp);
  }
  function demo(inp) {
    if (micro.demoEnCours) return; micro.demoEnCours = true;
    ecouteUI(true, inp);
    const phrase = t("ia_s1"); let i = 0;
    setTimeout(function tape() {
      inp.value = phrase.slice(0, ++i);
      if (i < phrase.length) setTimeout(tape, 38);
      else setTimeout(() => { ecouteUI(false, inp); micro.demoEnCours = false; envoyerSiTexte(inp); }, 450);
    }, 700);
  }
  function repondre(r) {
    if (r.type === "commande") {
      const p = r.prod;
      if (p.stock === "bientot") {
        const el = bulle(`${esc(t("ia_bientot", { p: nomP(p) }))}<div class="btns un" style="margin-top:10px"><button class="btn">${t("ia_prevenir")}</button></div>`);
        $("button", el).onclick = (e) => { if (!S.prevenir.includes(p.id)) S.prevenir.push(p.id); sauver(); rendreProduits(); e.target.textContent = "✓ " + t("prevenu_ok"); };
        return;
      }
      const tl = tailleDepuis(p, r.grammes);
      const carte = (i, n) => { const m = p.tailles[i][1] * n; return `<div class="l"><div class="mini">${mol(p)}<div><b>${esc(nomP(p))} · ${n > 1 ? n + " × " : ""}${p.tailles[i][0]}</b><small class="ok">● ${p.stock === "ok" ? t("en_stock") : t("stock_limite")} · ${p.label}</small></div></div><div class="px">${esc(eur(m))}<small class="ok" style="display:block;font:700 12px Figtree">+ ${nb(pts(m))} pts</small></div></div>`; };
      if (tl) {
        const [i, n] = tl;
        const el = bulle(`${esc(t("ia_trouve"))}`);
        const pr = document.createElement("div"); pr.className = "prop"; pr.innerHTML = carte(i, n) + slideHtml(t("glisser_ajouter"), t("ajoute"));
        el.after(pr); pr.scrollIntoView({ behavior: "smooth", block: "end" });
        glisseur($(".slide", pr), () => { ajouter(p.id, i, n); toast(t("ajoute")); bulle(`✓ ${esc(t("ajoute"))} · <a data-act="panier" style="color:var(--red);font-weight:700;cursor:pointer">${t("panier")} →</a>`); });
      } else {
        bulle(esc(t("ia_quelle_qte")));
        const pr = document.createElement("div"); pr.className = "prop";
        let i = 1;
        const dessiner = () => {
          pr.innerHTML = carte(i, 1) + `<div class="seg"><span class="thumb" style="transform:translateX(calc(${i} * (100% + 4px)))"></span>${p.tailles.map(([lb], k) => `<button data-i="${k}" class="${k === i ? "on" : ""}">${lb}</button>`).join("")}</div>` + slideHtml(t("glisser_ajouter"), t("ajoute"));
          $$(".seg button", pr).forEach((x) => (x.onclick = () => { i = +x.dataset.i; dessiner(); }));
          glisseur($(".slide", pr), () => { ajouter(p.id, i, 1); toast(t("ajoute")); bulle(`✓ ${esc(t("ajoute"))} · <a data-act="panier" style="color:var(--red);font-weight:700;cursor:pointer">${t("panier")} →</a>`); });
        };
        dessiner(); $("#iaFil").appendChild(pr); pr.scrollIntoView({ behavior: "smooth", block: "end" });
      }
    } else if (r.type === "docs") {
      let ds = documents().filter((d) => (!r.k || d.k === r.k) && (!r.prod || d.ids.includes(r.prod.id)));
      if (!ds.length && r.prod && r.prod.lot && r.k !== "facture" && r.k !== "bon") ds = [{ k: "coa", titre: `CoA · ${nomP(r.prod)}`, sous: `${t("lot")} ${r.prod.lot}`, ids: [r.prod.id] }];
      const vide = !ds.length; if (vide) ds = documents().slice(0, 3);
      const el = bulle(esc(vide ? t("ia_docs_aucun") : t("ia_docs")));
      const pr = document.createElement("div"); pr.className = "prop"; pr.innerHTML = ds.slice(0, 4).map(docHtml).join("");
      el.after(pr); pr.scrollIntoView({ behavior: "smooth", block: "end" });
    } else if (r.type === "suivi") {
      const el = bulle(esc(t("ia_suivi")));
      const pr = document.createElement("div"); pr.className = "prop";
      pr.innerHTML = S.commandes.filter((c) => c.statut !== "livree").map((c) => `<div class="doc-l" data-act="${c.statut === "attente" ? "payer" : "suivi"}" data-ref="${c.ref}"><span class="ico">${statutIco(c)}</span><div><b>${esc(descLignes(c.lignes))}</b><small class="${statutCls(c)}">${esc(statutTxt(c))}</small></div><span class="dl">${t("voir")} ›</span></div>`).join("");
      el.after(pr); pr.scrollIntoView({ behavior: "smooth", block: "end" });
    } else if (r.type === "points") {
      bulle(esc(t("ia_points", { n: nb(S.points) })));
    } else if (r.type === "inconnu") {
      const el = bulle(`${esc(t("ia_inconnu", { p: r.nom }))}<div class="btns un" style="margin-top:10px"><button class="btn rouge">${t("ia_envoyer_demande")}</button></div>`);
      $("button", el).onclick = () => ouvrir("demande", { mol: r.nom });
    } else {
      bulle(esc(t("ia_aide")));
    }
  }

  // ── Clics (délégation) ──
  document.addEventListener("click", (e) => {
    const lang = e.target.closest("[data-langue]"); if (lang) { S.langue = lang.dataset.langue; rendreTout(); return; }
    const th = e.target.closest("[data-theme]"); if (th) { S.theme = th.dataset.theme; rendreTout(); return; }
    const fl = e.target.closest("[data-filtre]"); if (fl) { filtre = fl.dataset.filtre; rendreProduits(); return; }
    const cp = e.target.closest("[data-copie]");
    if (cp) { try { navigator.clipboard.writeText(cp.dataset.copie); } catch (x) {} cp.textContent = t("copie"); cp.classList.add("ok"); return; }
    const el = e.target.closest("[data-act]"); if (!el) return;
    const a = el.dataset.act, ref = el.dataset.ref;
    if (a === "carte") ouvrir("carte", { id: el.dataset.id, v: +el.dataset.v, p: +el.dataset.p });
    else if (a === "produit") ouvrir("produit", { id: el.dataset.id, i: 1, n: 1 });
    else if (a === "panier") ouvrir("panier");
    else if (a === "payer") ouvrir("payer", { ref });
    else if (a === "suivi") ouvrir("suivi", { ref });
    else if (a === "docs") ouvrir("docs", { k: el.dataset.k });
    else if (a === "demande") ouvrir("demande", {});
    else if (a === "notifs") ouvrir("notifs");
    else if (a === "ia") ouvrir("ia");
    else if (a === "equipe") ouvrir("equipe");
    else if (a === "onglet-points") aller("flavine");
    else if (a === "ia-points") { ouvrir.premier = t("pts_titre"); ouvrir("ia"); }
    else if (a === "voir-produits") { fermer(); aller("produits"); }
    else if (a === "dl") toast(t("doc_demo"));
    else if (a === "prevenir") { const id = el.dataset.id; if (!S.prevenir.includes(id)) S.prevenir.push(id); sauver(); rendreProduits(); toast(t("prevenu_ok")); }
    else if (a === "demande-ok") { fermer(); toast(t("demande_ok")); }
    else if (a === "recommander") {
      const c = ref ? S.commandes.find((x) => x.ref === ref) : S.commandes.find((x) => x.statut === "livree");
      c.lignes.forEach(([id, i, n]) => ajouter(id, i, n)); toast(t("recommande_ok")); ouvrir("panier");
    }
    else if (a === "copier-tout") {
      const txt = `Flavine Pharma France\nFR76 0000 0000 0000 0000 0000 000\n${ref}`;
      try { navigator.clipboard.writeText(txt); } catch (x) {} toast(t("copie"));
    }
    else if (a === "virement-fait") { const c = S.commandes.find((x) => x.ref === ref); c.annonce = true; sauver(); rendreBord(); fermer(); toast(t("merci_virement")); }
    else if (a === "reset") { S = { ...neuf(), langue: S.langue, theme: S.theme }; sauver(); fermer(); rendreTout(); aller("bord"); }
  });
  // la barre de recherche du tableau de bord ouvre l'agent avec la question tapée
  document.addEventListener("keydown", (e) => {
    const inp = e.target.closest && e.target.closest('[data-act-input="ia"]');
    if (inp && e.key === "Enter" && inp.value.trim()) { ouvrir.premier = inp.value.trim(); inp.value = ""; ouvrir("ia"); }
  });

  rendreTout();
  // ?ecran=… pour les captures
  const ecran = q.get("ecran");
  if (ecran) {
    document.body.classList.add("fige");
    if (ecran === "produits") aller("produits");
    if (ecran === "compte") aller("compte");
    if (ecran === "flavine" || ecran === "points") aller("flavine");
    if (ecran === "carte") { aller("flavine"); ouvrir("carte", { id: "amazon", v: 25, p: 500 }); }
    if (ecran === "fiche") { aller("produits"); ouvrir("produit", { id: "bac", i: 1, n: 1 }); }
    if (ecran === "panier") { S.panier = [["bac", 1, 1], ["ami", 2, 1]]; rendreBord(); ouvrir("panier"); }
    if (ecran === "payer") { S.panier = [["bac", 1, 1], ["ami", 2, 1]]; const c = commander(); ouvrir("payer", { ref: c.ref }); }
    if (ecran === "paye") { S.panier = [["bac", 1, 1], ["ami", 2, 1]]; const c = commander(); c.statut = "payee"; S.points += pts(montantLignes(c.lignes)); rendreBord(); ouvrir("paye", { ref: c.ref }); }
    if (ecran === "suivi") ouvrir("suivi", { ref: "FLV-261211-EKFG" });
    if (ecran === "equipe") { aller("compte"); ouvrir("equipe"); }
    if (ecran === "equipe-msg") { aller("compte"); ouvrir("equipe"); $("#eqInput").value = t("eq_exemple"); $("#eqForm").requestSubmit(); }
    if (ecran === "ia") { ouvrir.premier = t("ia_s1"); ouvrir("ia"); }
    if (ecran === "ia-doc") { ouvrir.premier = t("ia_s2"); ouvrir("ia"); }
  }
})();
