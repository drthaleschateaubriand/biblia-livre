/* Bíblia Livre — uso pessoal. JavaScript puro. */
(function () {
"use strict";
var CFG = window.BL_CONFIG || {};
var IDX = (window.BL_INDEX && window.BL_INDEX.livros) || [];
var $ = function (id) { return document.getElementById(id); };
var FILE = location.protocol === "file:";
var store = {
  get: function (k, d) { try { var v = localStorage.getItem("blivre." + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set: function (k, v) { try { localStorage.setItem("blivre." + k, JSON.stringify(v)); } catch (e) {} }
};
function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
function norm(s) { return String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); }
var bySlug = {}; IDX.forEach(function (b, i) { b.i = i; bySlug[b.slug] = b; });

/* ---------- carregamento de dados (fetch em http, <script> em file://) ---------- */
var scripts = {};
function loadScript(src) {
  if (scripts[src]) return scripts[src];
  scripts[src] = new Promise(function (res, rej) {
    var s = document.createElement("script");
    s.src = src; s.onload = function () { res(); }; s.onerror = function () { rej(new Error("falha " + src)); };
    document.head.appendChild(s);
  });
  return scripts[src];
}
function loadJSON(jsonPath, jsPath, getter) {
  if (!FILE && window.fetch) {
    return fetch(jsonPath).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .catch(function () { return loadScript(jsPath).then(getter); });
  }
  return loadScript(jsPath).then(getter);
}
function loadChapter(slug, c) {
  var key = slug + "/" + c;
  if (window.BL_CAP && window.BL_CAP[key]) return Promise.resolve(window.BL_CAP[key]);
  return loadJSON("data/" + key + ".json", "data/" + key + ".js", function () { return window.BL_CAP && window.BL_CAP[key]; });
}

/* ---------- tema e fonte ---------- */
var theme = document.documentElement.dataset.theme || "light";
function applyTheme() { document.documentElement.dataset.theme = theme; $("bTema").textContent = theme === "dark" ? "☀️" : "🌙"; }
$("bTema").onclick = function () { theme = theme === "dark" ? "light" : "dark"; store.set("theme", theme); applyTheme(); };
applyTheme();
var fs = store.get("fs", 19);
function applyFs() { document.documentElement.style.setProperty("--fs", fs + "px"); }
$("bMenos").onclick = function () { fs = Math.max(13, fs - 1); store.set("fs", fs); applyFs(); };
$("bMais").onclick = function () { fs = Math.min(40, fs + 1); store.set("fs", fs); applyFs(); };
applyFs();

/* ---------- leitor ---------- */
var cur = { b: null, c: 1, data: null };
var bookmarks = store.get("bookmarks", []);
var pendingScroll = null; // {v, y}

function renderChapter(b, c, data, opts) {
  opts = opts || {};
  cur = { b: b, c: c, data: data };
  $("testamento").textContent = b.testamento === "AT" ? "Antigo Testamento" : "Novo Testamento";
  $("tituloCap").textContent = b.nome + " " + c;
  $("contagem").textContent = data.versiculos + (data.versiculos === 1 ? " versículo" : " versículos");
  $("selTxt").textContent = b.nome + " " + c;
  document.title = b.nome + " " + c + " — Bíblia Livre";
  var h = "", open = false;
  function closeP() { if (open) { h += "</p>"; open = false; } }
  data.itens.forEach(function (it) {
    if (it.heading) { closeP(); h += '<div class="sec">' + esc(it.heading) + "</div>"; return; }
    if (it.superscription) { closeP(); h += '<div class="sup">' + esc(it.superscription) + "</div>"; return; }
    var n = it.verse, t = it.text;
    if (it.poesia) {
      closeP();
      var lines = t.split("\n");
      h += '<div class="poesia bloco"><span class="v" data-v="' + esc(n) + '" id="v-' + esc(n) + '"><span class="vn">' + esc(n) + "</span>" +
        lines.map(function (l, i) { return '<span class="linha' + (i ? " cont" : "") + '">' + esc(l) + "</span>"; }).join("") + "</span></div>";
    } else {
      if (it.paragrafo || !open) { closeP(); h += '<p class="bloco' + (it.paragrafo ? " par" : "") + '">'; open = true; }
      h += '<span class="v" data-v="' + esc(n) + '" id="v-' + esc(n) + '"><span class="vn">' + esc(n) + "</span>" + esc(t).replace(/\n/g, "<br>") + " </span>";
    }
  });
  closeP();
  $("texto").innerHTML = h;
  var notas = data.notas || [];
  $("notas").hidden = !notas.length;
  $("notas").querySelector("summary").textContent = "Notas do capítulo (" + notas.length + ")";
  $("notasLista").innerHTML = notas.map(function (x) { return "<div>" + esc(x) + "</div>"; }).join("");
  var hs = "#" + encodeURIComponent(b.slug) + "/" + c;
  if (location.hash.split("/").slice(0, 2).join("/") !== hs && !opts.keepHash) history.replaceState(null, "", hs + (opts.verse ? "/" + encodeURIComponent(opts.verse) : ""));
  store.set("last", { s: b.slug, c: c });
  drawRibbons();
  loadAudio();
  if (opts.verse) {
    var el = verseEl(opts.verse);
    if (el) { highlight(el); setTimeout(function () { el.scrollIntoView({ block: "center" }); if (opts.scrollY != null) window.scrollTo(0, opts.scrollY); }, 40); }
  } else if (opts.scrollY != null) { setTimeout(function () { window.scrollTo(0, opts.scrollY); }, 30); }
  else if (!opts.keepScroll) window.scrollTo(0, 0);
}
function verseEl(v) { return document.getElementById("v-" + v) || document.querySelector('.v[data-v="' + v + '"]'); }
function highlight(el) {
  Array.prototype.forEach.call(document.querySelectorAll(".v.realce"), function (x) { x.classList.remove("realce"); });
  el.classList.add("realce");
}
function openChapter(slug, c, opts) {
  var b = bySlug[slug]; if (!b) return;
  c = Math.max(1, Math.min(b.capitulos, parseInt(c, 10) || 1));
  loadChapter(slug, c).then(function (d) {
    if (!d) throw new Error("capítulo vazio");
    renderChapter(b, c, d, opts || {});
  }).catch(function (e) { $("texto").innerHTML = '<p class="sup">Não foi possível carregar este capítulo (' + esc(e.message) + ").</p>"; });
}
function adj(dir) {
  var b = cur.b; if (!b) return null;
  var c = cur.c + dir;
  if (c < 1) { if (b.i === 0) return null; var p = IDX[b.i - 1]; return { s: p.slug, c: p.capitulos }; }
  if (c > b.capitulos) { if (b.i === IDX.length - 1) return null; return { s: IDX[b.i + 1].slug, c: 1 }; }
  return { s: b.slug, c: c };
}
function goPrev() { var p = adj(-1); if (p) { openChapter(p.s, p.c); } }
function goNext() { var p = adj(1); if (p) { openChapter(p.s, p.c); } }
$("bAnt").onclick = goPrev; $("bProx").onclick = goNext;
$("bHome").onclick = function (e) { e.preventDefault(); };

/* ---------- seletor de livros ---------- */
var tab = "AT";
function showBooks() {
  var h = '<div class="livros">';
  IDX.filter(function (b) { return b.testamento === tab; }).forEach(function (b) { h += '<button class="btn" data-s="' + b.slug + '">' + esc(b.nome) + "</button>"; });
  $("selCorpo").innerHTML = h + "</div>";
  Array.prototype.forEach.call($("selCorpo").querySelectorAll("[data-s]"), function (x) { x.onclick = function () { showChapters(bySlug[x.getAttribute("data-s")]); }; });
  Array.prototype.forEach.call(document.querySelectorAll(".aba"), function (x) { x.classList.toggle("ativa", x.getAttribute("data-t") === tab); });
}
function showChapters(b) {
  var h = '<div style="margin-bottom:10px;display:flex;gap:8px;align-items:center"><button class="btn" id="selVoltar">← Livros</button><b>' + esc(b.nome) + '</b></div><div class="grade">';
  for (var i = 1; i <= b.capitulos; i++) h += '<button class="btn" data-c="' + i + '">' + i + "</button>";
  $("selCorpo").innerHTML = h + "</div>";
  $("selVoltar").onclick = showBooks;
  Array.prototype.forEach.call($("selCorpo").querySelectorAll("[data-c]"), function (x) { x.onclick = function () { closeModals(); openChapter(b.slug, +x.getAttribute("data-c")); }; });
}
Array.prototype.forEach.call(document.querySelectorAll(".aba"), function (x) { x.onclick = function () { tab = x.getAttribute("data-t"); showBooks(); }; });
function openModal(id) { $(id).classList.add("aberto"); }
function closeModals() { Array.prototype.forEach.call(document.querySelectorAll(".modal"), function (m) { m.classList.remove("aberto"); }); }
Array.prototype.forEach.call(document.querySelectorAll("[data-fechar]"), function (x) { x.onclick = closeModals; });
Array.prototype.forEach.call(document.querySelectorAll(".modal"), function (m) { m.addEventListener("click", function (e) { if (e.target === m) closeModals(); }); });
$("bSel").onclick = function () { if (cur.b) { tab = cur.b.testamento; showChapters(cur.b); } else showBooks(); openModal("mSel"); };

/* ---------- marcadores (fita de papel) ---------- */
function bmKey(s, c, v) { return s + "/" + c + "/" + v; }
function saveBm() { store.set("bookmarks", bookmarks); }
function findBm(s, c, v) { for (var i = 0; i < bookmarks.length; i++) { var b = bookmarks[i]; if (b.s === s && b.c === c && String(b.v) === String(v)) return i; } return -1; }
function drawRibbons() {
  Array.prototype.forEach.call(document.querySelectorAll(".fita"), function (f) { f.remove(); });
  if (!cur.b) return;
  bookmarks.forEach(function (bm) {
    if (bm.s !== cur.b.slug || bm.c !== cur.c) return;
    var el = verseEl(bm.v); if (!el) return;
    var host = el.closest(".bloco") || el.parentNode;
    var f = document.createElement("span");
    f.className = "fita"; f.title = "Versículo marcado"; f.setAttribute("aria-label", "Versículo marcado");
    var top = el.getBoundingClientRect().top - host.getBoundingClientRect().top;
    f.style.top = Math.max(0, top + 2) + "px";
    host.appendChild(f);
  });
}
window.addEventListener("resize", function () { drawRibbons(); });
$("texto").addEventListener("click", function (e) {
  var el = e.target.closest(".v"); if (!el || !cur.b) return;
  if (window.getSelection && String(window.getSelection()).length > 0) return; // não marcar ao selecionar texto
  var v = el.getAttribute("data-v");
  var i = findBm(cur.b.slug, cur.c, v);
  if (i >= 0) bookmarks.splice(i, 1);
  else {
    var txt = (el.innerText || el.textContent).replace(/^\s*\S+\s*/, "").replace(/\s*\n\s*/g, " ").trim();
    bookmarks.unshift({ s: cur.b.slug, c: cur.c, v: v, nome: cur.b.nome, data: new Date().toISOString(), y: Math.round(window.scrollY), trecho: txt.slice(0, 140) });
    store.set("continue", { s: cur.b.slug, c: cur.c, v: v, y: Math.round(window.scrollY) });
  }
  saveBm(); drawRibbons();
});
function fmtDate(iso) {
  var d = new Date(iso);
  try { return d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }); } catch (e) { return d.toLocaleString(); }
}
function showBookmarks() {
  var h = "";
  if (!bookmarks.length) h = '<div class="aviso">Nenhum marcador ainda. Toque em um versículo para colocar a fita.</div>';
  bookmarks.forEach(function (bm, i) {
    h += '<div class="marc"><span class="mini-fita"></span><div class="txt" data-i="' + i + '"><div class="ref">' + esc(bm.nome) + " " + bm.c + ":" + esc(bm.v) + '</div><div class="data">' + esc(fmtDate(bm.data)) + '</div><div class="trecho">' + esc(bm.trecho || "") + '</div></div><button class="btn ico" data-del="' + i + '" title="Excluir marcador" aria-label="Excluir marcador">🗑</button></div>';
  });
  $("marcCorpo").innerHTML = h;
  Array.prototype.forEach.call($("marcCorpo").querySelectorAll("[data-i]"), function (x) {
    x.onclick = function () { var bm = bookmarks[+x.getAttribute("data-i")]; closeModals(); openChapter(bm.s, bm.c, { verse: bm.v }); };
  });
  Array.prototype.forEach.call($("marcCorpo").querySelectorAll("[data-del]"), function (x) {
    x.onclick = function () { bookmarks.splice(+x.getAttribute("data-del"), 1); saveBm(); drawRibbons(); showBookmarks(); };
  });
}
$("bMarcadores").onclick = function () { showBookmarks(); openModal("mMarc"); };
$("bContinuar").onclick = function () {
  var p = store.get("continue", null) || (bookmarks[0] ? { s: bookmarks[0].s, c: bookmarks[0].c, v: bookmarks[0].v, y: bookmarks[0].y } : null);
  if (!p) { showBookmarks(); openModal("mMarc"); return; }
  openChapter(p.s, p.c, { verse: p.v, scrollY: p.y != null ? p.y : null });
};

/* ---------- busca ---------- */
var busca = null, buscaPromise = null;
function loadSearch() {
  if (busca) return Promise.resolve(busca);
  function loadParts() {
    var n = CFG.BUSCA_PARTES || 4, jobs = [];
    window.BL_BUSCA_PARTS = [];
    for (var i = 1; i <= n; i++) (function (i) {
      jobs.push(loadJSON("data/busca." + i + ".json", "data/busca." + i + ".js", function () { return window.BL_BUSCA_PARTS[i - 1]; }));
    })(i);
    return Promise.all(jobs).then(function (parts) { return [].concat.apply([], parts); });
  }
  function loadWhole() {
    if (CFG.BUSCA_PARTES) return loadParts();
    return loadJSON("data/busca.json", "data/busca.js", function () { return window.BL_BUSCA; }).catch(function () { return loadParts(); });
  }
  if (!buscaPromise) buscaPromise = loadWhole().then(function (rows) {
    busca = rows.map(function (r) { return { b: r[0], c: r[1], v: r[2], t: r[3], n: norm(r[3]) }; });
    return busca;
  });
  return buscaPromise;
}
var aliases = null;
function buildAliases() {
  if (aliases) return;
  aliases = {};
  IDX.forEach(function (b) { aliases[norm(b.nome).replace(/\s+/g, "")] = b; aliases[b.slug] = b; });
  var extra = { gen: "gn", exo: "ex", lev: "lv", num: "nm", deut: "dt", jos: "js", juiz: "jz", "1sam": "1sm", "2sam": "2sm", "1reis": "1rs", "2reis": "2rs", esd: "ed", est: "et", job: "job", salmo: "sl", salmos: "sl", sal: "sl", prov: "pv", ecl: "ec", cant: "ct", isa: "is", jer: "jr", lam: "lm", eze: "ez", dan: "dn", ose: "os", jon: "jn", jonas: "jn", mat: "mt", luc: "lc", joao: "jo", at: "atos", rom: "rm", gal: "gl", efe: "ef", fil: "fp", col: "cl", tit: "tt", heb: "hb", tia: "tg", jud: "jd", apoc: "ap" };
  Object.keys(extra).forEach(function (k) { if (!aliases[k] && bySlug[extra[k]]) aliases[k] = bySlug[extra[k]]; });
  aliases.jo = bySlug.jo;
}
function parseRef(q) {
  buildAliases();
  var m = norm(q).trim().match(/^((?:[123]\s*)?[a-z]+)\.?\s*(\d+)?(?:\s*[:.,]\s*(\d+))?$/);
  if (!m) return null;
  var b = aliases[m[1].replace(/\s+/g, "")]; if (!b) return null;
  return { b: b, c: m[2] ? +m[2] : 1, v: m[3] || null };
}
function hlText(text, words) {
  var map = [], s = "";
  for (var i = 0; i < text.length; i++) { var n = text[i].toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); for (var k = 0; k < n.length; k++) map.push(i); s += n; }
  var marks = new Array(text.length).fill(false);
  words.forEach(function (w) { if (!w) return; var p = 0; while ((p = s.indexOf(w, p)) >= 0) { for (var k = p; k < p + w.length; k++) marks[map[k]] = true; p += w.length; } });
  var o = "", on = false;
  for (var j = 0; j < text.length; j++) { if (marks[j] && !on) { o += "<mark>"; on = true; } if (!marks[j] && on) { o += "</mark>"; on = false; } o += esc(text[j]); }
  return o + (on ? "</mark>" : "");
}
var qt = null;
$("bBusca").onclick = function () { openModal("mBusca"); loadSearch(); setTimeout(function () { $("qBusca").focus(); }, 60); };
$("qBusca").oninput = function () { clearTimeout(qt); qt = setTimeout(doSearch, 220); };
$("qBusca").onkeydown = function (e) { if (e.key === "Enter") { clearTimeout(qt); doSearch(); } };
function doSearch() {
  var q = $("qBusca").value.trim(), out = $("buscaCorpo");
  if (q.length < 2) { out.innerHTML = '<div class="aviso">Digite pelo menos 2 letras.</div>'; return; }
  out.innerHTML = '<div class="aviso">Buscando…</div>';
  loadSearch().then(function (rows) {
    var h = "", ref = parseRef(q);
    if (ref) h += '<div class="res" data-go="' + ref.b.slug + "/" + ref.c + (ref.v ? "/" + ref.v : "") + '"><b>Ir para ' + esc(ref.b.nome) + " " + ref.c + (ref.v ? ":" + ref.v : "") + " →</b></div>";
    var words = norm(q).split(/\s+/).filter(Boolean), res = [], total = 0;
    if (!ref || /\s/.test(q.trim()) && !/^\s*(?:[123]\s*)?[a-zà-ú]+\.?\s*\d+/i.test(q)) {
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i], ok = true;
        for (var j = 0; j < words.length; j++) if (r.n.indexOf(words[j]) < 0) { ok = false; break; }
        if (ok) { total++; if (res.length < 200) res.push(r); }
      }
    }
    if (!ref || res.length) h += '<div class="aviso">' + total + " resultado" + (total === 1 ? "" : "s") + (total > 200 ? " (mostrando 200)" : "") + "</div>";
    res.forEach(function (r) {
      var b = IDX[r.b];
      h += '<div class="res" data-go="' + b.slug + "/" + r.c + "/" + esc(r.v) + '"><b>' + esc(b.nome) + " " + r.c + ":" + esc(r.v) + "</b><div>" + hlText(r.t, words) + "</div></div>";
    });
    out.innerHTML = h;
    Array.prototype.forEach.call(out.querySelectorAll("[data-go]"), function (x) {
      x.onclick = function () { var p = x.getAttribute("data-go").split("/"); closeModals(); openChapter(p[0], +p[1], { verse: p[2] || null }); };
    });
  }).catch(function () { out.innerHTML = '<div class="aviso">Não foi possível carregar o índice de busca.</div>'; });
}

function loadAudio() {}
/* ---------- teclado ---------- */
document.addEventListener("keydown", function (e) {
  if (e.key === "Escape") closeModals();
  if (e.target && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
  if (document.querySelector(".modal.aberto")) return;
  if (e.key === "ArrowRight") { e.preventDefault(); goNext(); }
  else if (e.key === "ArrowLeft") { e.preventDefault(); goPrev(); }
});

/* ---------- início ---------- */
function route() {
  var m = location.hash.replace(/^#/, "").split("/");
  try { m = m.map(decodeURIComponent); } catch (e) {}
  if (m[0] && bySlug[m[0]]) { openChapter(m[0], +m[1] || 1, { verse: m[2] || null }); return true; }
  return false;
}
window.addEventListener("hashchange", function () {
  var m = location.hash.replace(/^#/, "").split("/");
  if (cur.b && m[0] === cur.b.slug && (+m[1] || 1) === cur.c && !m[2]) return;
  route();
});
if (!route()) { var last = store.get("last", null); if (last && bySlug[last.s]) openChapter(last.s, last.c); else openChapter("jo", 1); }
window.BLApp = { open: openChapter, state: function () { return cur; } };
})();
