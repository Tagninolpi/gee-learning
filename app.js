(() => {
  "use strict";

  const app = document.getElementById("app");
  const STORE = "gee-selection-v1";

  // ---------- utilitaires ----------
  const el = (tag, props = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === "class") e.className = v;
      else if (k === "text") e.textContent = v;
      else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
      else if (v !== false && v != null) e.setAttribute(k, v);
    }
    for (const kid of kids.flat()) {
      if (kid != null) e.append(kid.nodeType ? kid : document.createTextNode(kid));
    }
    return e;
  };
  const shuffle = (a) => {
    a = [...a];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const sample = (a, n) => shuffle(a).slice(0, n);
  const plural = (n, s, p) => `${n} ${n > 1 ? p || s + "s" : s}`;

  // ---------- état ----------
  let courses = [];
  let selected = new Set();

  const loadSel = () => {
    try { return new Set(JSON.parse(localStorage.getItem(STORE) || "[]")); }
    catch { return new Set(); }
  };
  const saveSel = () => {
    try { localStorage.setItem(STORE, JSON.stringify([...selected])); } catch { /* ignoré */ }
  };

  async function load() {
    const index = await (await fetch("data/index.json")).json();
    courses = await Promise.all(index.map(async (c) => {
      const data = await (await fetch(c.fichier)).json();
      return { id: c.id, nom: data.nom, groupes: data.groupes };
    }));
    selected = loadSel();
    const valid = new Set(courses.flatMap((c) => c.groupes.map((_, i) => `${c.id}#${i}`)));
    selected = new Set([...selected].filter((k) => valid.has(k)));
  }

  // ---------- accueil ----------
  function countOf(g) {
    const p = [];
    if (g.relier?.length) p.push(plural(g.relier.length, "paire"));
    if (g.qcm?.length) p.push(plural(g.qcm.length, "question"));
    if (g.intrus?.length) p.push(plural(g.intrus.length, "intrus", "intrus"));
    if (g.ordres?.length) p.push(plural(g.ordres.length, "ordre"));
    if (g.classements?.length) p.push(plural(g.classements.length, "classement"));
    return p.join(" · ");
  }
  const selectedGroups = () =>
    courses.flatMap((c) => c.groupes.filter((_, i) => selected.has(`${c.id}#${i}`)));

  function home() {
    const wrap = el("div", { class: "home" },
      el("h1", { text: "GEE · Révision" }),
      el("p", { class: "sub", text: "Coche un ou plusieurs groupes, puis lance la partie." }));

    const startBtn = el("button", { class: "btn", onclick: () => start() });
    const refresh = () => {
      const n = selectedGroups().length;
      startBtn.disabled = n === 0;
      startBtn.textContent = n ? `Lancer · ${plural(n, "groupe")}` : "Choisis au moins un groupe";
    };

    for (const c of courses) {
      const keys = c.groupes.map((_, i) => `${c.id}#${i}`);
      const toggle = el("button", { class: "link-btn" });
      const boxes = [];
      const sync = () => {
        const all = keys.every((k) => selected.has(k));
        toggle.textContent = all ? "Aucun" : "Tout";
        boxes.forEach((b, i) => { b.checked = selected.has(keys[i]); });
        refresh();
      };
      toggle.onclick = () => {
        const all = keys.every((k) => selected.has(k));
        keys.forEach((k) => (all ? selected.delete(k) : selected.add(k)));
        saveSel(); sync();
      };
      const card = el("section", { class: "course" },
        el("div", { class: "course-head" }, el("h2", { text: c.nom }), toggle));
      c.groupes.forEach((g, i) => {
        const box = el("input", { type: "checkbox" });
        box.onchange = () => {
          box.checked ? selected.add(keys[i]) : selected.delete(keys[i]);
          saveSel(); sync();
        };
        boxes.push(box);
        card.append(el("label", { class: "group" }, box,
          el("span", { class: "t" }, g.titre, el("span", { class: "n", text: countOf(g) }))));
      });
      wrap.append(card);
      sync();
    }
    app.replaceChildren(wrap, el("div", { class: "bar" }, el("div", { class: "bar-inner" }, startBtn)));
    refresh();
  }

  // ---------- jeu ----------
  let bag = [], pool = { items: [], pairs: [] }, last = null;

  function buildPool(groups) {
    const items = [];
    const pairs = groups.flatMap((g) => g.relier || []);
    for (const g of groups) {
      if ((g.relier || []).length >= 2) items.push({ type: "relier", g });
      (g.ordres || []).forEach((o) => items.push({ type: "ordre", g, o }));
      (g.classements || []).forEach((k) => items.push({ type: "classer", g, k }));
      (g.qcm || []).forEach((q) => items.push({ type: "qcm", g, q }));
      (g.intrus || []).forEach((i) => items.push({ type: "intrus", g, i }));
    }
    if (!items.length && pairs.length >= 2) {
      items.push({ type: "relier", g: { titre: "Sélection", relier: pairs } });
    }
    pool = { items, pairs };
  }
  function nextItem() {
    if (!bag.length) bag = shuffle(pool.items);
    let it = bag.pop();
    if (it === last && bag.length) { const o = bag.pop(); bag.unshift(it); it = o; }
    last = it;
    return it;
  }

  function start() {
    buildPool(selectedGroups());
    if (!pool.items.length) return;
    bag = []; last = null;
    question();
  }

  function question() {
    const it = nextItem();
    const kinds = {
      relier: "Relier", ordre: "Remettre dans l'ordre", classer: "Classer",
      qcm: "Question", intrus: "Intrus",
    };
    const body = el("div", { class: "body" });
    const status = el("div", { class: "status" });
    const next = el("button", { class: "btn", text: "Suivant", onclick: question });
    next.hidden = true;
    const action = el("button", { class: "btn", text: "Valider" });
    action.hidden = true;

    const ui = {
      body, action,
      say(text, kind) { status.textContent = text; status.className = "status" + (kind ? " " + kind : ""); },
      finish(errors, extra) {
        action.hidden = true;
        ui.say(errors ? `${plural(errors, "erreur")}${extra ? " · " + extra : ""}` : "Parfait !", errors ? "ko" : "ok");
        next.hidden = false;
        next.scrollIntoView({ block: "nearest" });
      },
      verdict(ok, text) {
        action.hidden = true;
        ui.say(text || (ok ? "Juste !" : "Faux"), ok ? "ok" : "ko");
        next.hidden = false;
        next.scrollIntoView({ block: "nearest" });
      },
    };

    const header = el("div", { class: "top" },
      el("button", { class: "link-btn", text: "✕ Quitter", onclick: home }),
      el("div", { class: "mid" },
        el("div", { class: "kind", text: kinds[it.type] }),
        el("div", { class: "grp", text: it.g.titre })),
      el("button", { class: "link-btn", text: "Passer", onclick: question }));

    app.replaceChildren(
      el("div", { class: "game" }, header, body),
      el("div", { class: "foot" }, el("div", { class: "foot-inner" }, status, action, next)));
    window.scrollTo(0, 0);

    ({
      relier: renderRelier, ordre: renderOrdre, classer: renderClasser,
      qcm: renderQcm, intrus: renderIntrus,
    })[it.type](it, ui);
  }

  // ----- relier -----
  function renderRelier(it, ui) {
    let pairs = sample(it.g.relier, 5);
    if (pairs.length < 4) {
      const extra = sample(pool.pairs.filter((p) => !pairs.includes(p)), 4 - pairs.length);
      pairs = pairs.concat(extra);
    }
    const terms = shuffle(pairs.map((p, i) => ({ p, i })));
    const defs = shuffle(pairs.map((p, i) => ({ p, i })));
    let sel = null, done = 0, errors = 0;

    const termEls = new Map();
    const chips = el("div", { class: "chips" });
    const list = el("div");
    const clearSel = () => { if (sel) { termEls.get(sel.i).classList.remove("sel"); sel = null; } };

    terms.forEach((t) => {
      const b = el("button", { class: "chip", text: t.p.terme });
      b.onclick = () => {
        if (b.disabled) return;
        clearSel(); sel = t; b.classList.add("sel");
      };
      termEls.set(t.i, b); chips.append(b);
    });
    defs.forEach((d) => {
      const b = el("button", { class: "card", text: d.p.def });
      b.onclick = () => {
        if (b.disabled || !sel) { if (!sel) ui.say("Touche d'abord un terme."); return; }
        const tb = termEls.get(sel.i);
        if (sel.i === d.i) {
          done++;
          const n = done;
          for (const x of [tb, b]) {
            x.classList.remove("sel"); x.classList.add("good"); x.disabled = true;
            x.prepend(el("span", { class: "badge", text: String(n) }));
          }
          sel = null; ui.say("");
          if (done === pairs.length) ui.finish(errors);
        } else {
          errors++;
          tb.classList.add("bad"); b.classList.add("bad");
          ui.say("Raté, essaie encore", "ko");
          setTimeout(() => { tb.classList.remove("bad"); b.classList.remove("bad"); }, 700);
          clearSel();
        }
      };
      list.append(b);
    });
    ui.body.append(
      el("p", { class: "q", text: "Relie chaque terme à sa définition" }),
      el("p", { class: "q-title", text: "Touche un terme, puis sa définition." }),
      chips, list);
  }

  // ----- ordre -----
  function renderOrdre(it, ui) {
    const o = it.o, n = o.etapes.length;
    const leurres = sample(o.leurres, Math.min(3, o.leurres.length));
    const cards = shuffle([
      ...o.etapes.map((t, i) => ({ t, i })),
      ...leurres.map((t) => ({ t, i: -1 })),
    ]);
    const slots = Array(n).fill(null);
    let validated = false;
    const slotBox = el("div"), bank = el("div");

    const render = () => {
      slotBox.replaceChildren(...slots.map((c, k) => {
        const s = el("button", { class: "slot" + (c ? "" : " empty") },
          el("span", { class: "num", text: String(k + 1) }),
          el("span", { class: "txt", text: c ? c.t : "Touche une carte" }));
        if (validated) {
          s.disabled = true;
          const ok = c && c.i === k;
          s.classList.add(ok ? "good" : "bad");
          if (!ok) s.querySelector(".txt").append(el("span", { class: "exp", text: "Attendu : " + o.etapes[k] }));
        } else if (c) {
          s.onclick = () => { slots[k] = null; render(); };
        }
        return s;
      }));
      bank.replaceChildren(...cards.filter((c) => !slots.includes(c)).map((c) => {
        const b = el("button", { class: "card", text: c.t });
        if (validated) {
          b.disabled = true;
          if (c.i === -1) { b.classList.add("bad"); b.append(el("span", { class: "exp", text: " (carte en trop)" })); }
        } else {
          b.onclick = () => {
            const k = slots.indexOf(null);
            if (k >= 0) { slots[k] = c; render(); }
          };
        }
        return b;
      }));
      ui.action.hidden = validated || slots.includes(null);
    };

    ui.action.onclick = () => {
      validated = true;
      const errors = slots.filter((c, k) => !c || c.i !== k).length;
      render();
      ui.finish(errors);
    };
    ui.body.append(
      el("p", { class: "q", text: o.titre || "Remets dans l'ordre" }),
      el("p", { class: "q-title", text: `${n} places, ${cards.length} cartes : certaines sont en trop. Touche une carte pour la placer, touche une place pour la retirer.` }),
      slotBox,
      el("p", { class: "lbl", text: "Cartes" }),
      bank);
    render();
  }

  // ----- classer -----
  function renderClasser(it, ui) {
    const k = it.k;
    const cols = k.colonnes.length > 4 ? sample(k.colonnes, 4) : k.colonnes;
    const picks = cols.flatMap((c) => sample(c.elements, Math.min(2, c.elements.length)).map((e) => ({ e, c })));
    const queue = shuffle(picks).slice(0, 6);
    let pos = 0, errors = 0;
    const box = el("div", { class: "itembox" }), colsBox = el("div", { class: "cols" }), prog = el("div", { class: "prog" });

    const show = () => {
      const cur = queue[pos];
      prog.textContent = `${pos + 1} / ${queue.length}`;
      box.textContent = cur.e;
      ui.say("");
      colsBox.replaceChildren(...cols.map((c) => {
        const b = el("button", { class: "colbtn", text: c.nom });
        b.onclick = () => {
          const ok = c === cur.c;
          if (!ok) errors++;
          [...colsBox.children].forEach((x) => { x.disabled = true; });
          b.classList.add(ok ? "good" : "bad");
          if (!ok) {
            const right = [...colsBox.children][cols.indexOf(cur.c)];
            right.classList.add("good");
            ui.say("Faux : c'est « " + cur.c.nom + " »", "ko");
          } else ui.say("Juste", "ok");
          const lastOne = pos === queue.length - 1;
          const go = () => { if (lastOne) ui.finish(errors); else { pos++; show(); } };
          if (ok) setTimeout(go, 650);
          else {
            ui.action.textContent = lastOne ? "Terminer" : "Continuer";
            ui.action.hidden = false;
            ui.action.onclick = () => { ui.action.hidden = true; go(); };
          }
        };
        return b;
      }));
    };
    ui.body.append(
      el("p", { class: "q", text: k.titre || "Classe l'élément" }),
      el("p", { class: "q-title", text: "Touche la bonne catégorie." }),
      prog, box, colsBox);
    show();
  }

  // ----- question à choix -----
  function renderQcm(it, ui) {
    const q = it.q;
    const opts = shuffle([
      { t: q.bonne, ok: true },
      ...sample(q.fausses, 3).map((t) => ({ t, ok: false })),
    ]);
    const list = el("div");
    const expl = el("p", { class: "expl" });
    opts.forEach((o) => {
      const b = el("button", { class: "card", text: o.t });
      b.onclick = () => {
        const btns = [...list.children];
        btns.forEach((x, i) => {
          x.disabled = true;
          if (opts[i].ok) x.classList.add("good");
        });
        if (!o.ok) b.classList.add("bad");
        if (q.expl) expl.textContent = q.expl;
        ui.verdict(o.ok);
      };
      list.append(b);
    });
    ui.body.append(
      el("p", { class: "q-title", text: "Touche la bonne réponse." }),
      el("p", { class: "q", text: q.q }),
      list, expl);
  }

  // ----- intrus -----
  function renderIntrus(it, ui) {
    const i = it.i;
    const opts = shuffle([
      { t: i.fausse, ok: true },
      ...sample(i.vraies, 3).map((t) => ({ t, ok: false })),
    ]);
    const list = el("div");
    const expl = el("p", { class: "expl" });
    opts.forEach((o) => {
      const b = el("button", { class: "card", text: o.t });
      b.onclick = () => {
        const btns = [...list.children];
        btns.forEach((x, k) => {
          x.disabled = true;
          if (opts[k].ok) x.classList.add("good");
        });
        if (!o.ok) b.classList.add("bad");
        expl.textContent = (o.ok ? "" : "Celle-ci est vraie. ") + (i.expl || "");
        ui.verdict(o.ok, o.ok ? "Bien vu !" : "Raté : la fausse est en vert");
      };
      list.append(b);
    });
    ui.body.append(
      el("p", { class: "q", text: i.titre || "Trouve l'affirmation fausse" }),
      el("p", { class: "q-title", text: "Une seule affirmation est fausse : touche-la." }),
      list, expl);
  }

  // ---------- démarrage ----------
  load().then(home).catch((e) => {
    app.replaceChildren(el("div", { class: "err" },
      el("p", { text: "Impossible de charger la base de connaissances." }),
      el("p", {}, "Ouvre le site via un serveur (", el("code", { text: "python3 -m http.server" }), "), pas en double-cliquant sur le fichier."),
      el("p", { text: String(e) })));
  });
})();
