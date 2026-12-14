(function () {
  if (window.__vpOverlayV16) return;
  window.__vpOverlayV16 = true;

  var API = "/api";
  var MARK = "vp-menu";
  var capturedToken = null;

  function rememberToken(value) {
    var raw = String(value || "").replace(/^Bearer\s+/i, "").trim();
    if (!raw || raw === "null" || raw === "undefined") return;
    capturedToken = raw;
    try {
      sessionStorage.setItem("escala_auth_token", raw);
    } catch (e) {}
  }

  function readStoredToken() {
    try {
      return sessionStorage.getItem("escala_auth_token") || localStorage.getItem("escala_auth_token");
    } catch (e) {
      return null;
    }
  }

  function token() {
    if (capturedToken) return capturedToken;
    var stored = readStoredToken();
    if (stored) rememberToken(stored);
    return capturedToken;
  }

  (function hookAngularAuth() {
    var proto = XMLHttpRequest.prototype;
    var origSet = proto.setRequestHeader;
    proto.setRequestHeader = function (name, value) {
      if (String(name).toLowerCase() === "authorization") rememberToken(value);
      return origSet.apply(this, arguments);
    };
    if (!window.fetch) return;
    var origFetch = window.fetch;
    window.fetch = function (input, init) {
      try {
        var headers = init && init.headers;
        if (headers) {
          if (typeof headers.get === "function") {
            rememberToken(headers.get("Authorization") || headers.get("authorization"));
          } else {
            rememberToken(headers.Authorization || headers.authorization);
          }
        }
        if (input && input.headers && typeof input.headers.get === "function") {
          rememberToken(input.headers.get("Authorization") || input.headers.get("authorization"));
        }
      } catch (e) {}
      return origFetch.apply(this, arguments);
    };
  })();

  function authHeaders() {
    var t = token();
    return t
      ? { Authorization: "Bearer " + t, "Content-Type": "application/json" }
      : { "Content-Type": "application/json" };
  }

  function apiRequest(method, path, body) {
    return new Promise(function (resolve, reject) {
      var xhr = new XMLHttpRequest();
      xhr.open(method, API + path, true);
      var headers = authHeaders();
      Object.keys(headers).forEach(function (key) {
        xhr.setRequestHeader(key, headers[key]);
      });
      xhr.onload = function () {
        var data = {};
        try {
          data = JSON.parse(xhr.responseText || "{}");
        } catch (e) {}
        if (xhr.status >= 200 && xhr.status < 300) resolve(data);
        else reject(new Error(data.error || ("Falha " + xhr.status)));
      };
      xhr.onerror = function () {
        reject(new Error("Falha de rede"));
      };
      xhr.send(body ? JSON.stringify(body) : null);
    });
  }

  function textOf(el) {
    var span = el.querySelector("span");
    var raw = span ? span.textContent : el.textContent;
    return String(raw || "").replace(/\s+/g, " ").trim();
  }

  function sortLines(lines) {
    return (lines || []).slice().sort(function (a, b) {
      var da = String(a.date || "");
      var db = String(b.date || "");
      if (da !== db) return da < db ? -1 : 1;
      var sa = String(a.description || "");
      var sb = String(b.description || "");
      if (sa === sb) return 0;
      return sa < sb ? -1 : 1;
    });
  }

  function isAuthError(msg) {
    return /token|autentica|expirad|unauthorized|401/i.test(String(msg || ""));
  }

  function monthKey(date) {
    return String(date || "").slice(0, 7);
  }

  function monthChipLabel(ym) {
    var p = String(ym || "").split("-");
    var name = MONTHS_PT[Number(p[1]) - 1];
    return name ? name + "/" + p[0] : ym;
  }

  function typeRank(type) {
    var t = String(type || "PAO").toUpperCase();
    if (t === "PAO") return 0;
    if (t === "APAO") return 1;
    return 2;
  }

  function formatEmail(requests) {
    var order = [];
    var names = {};
    var types = {};
    var sen = {};
    var bucket = {};
    (requests || []).forEach(function (req) {
      var id = req.employeeId;
      if (!bucket[id]) {
        bucket[id] = [];
        names[id] = String(req.employeeName || "Colaborador").trim() || "Colaborador";
        types[id] = req.employeeType || "PAO";
        sen[id] = req.seniorityNumber;
        order.push(id);
      }
      bucket[id] = bucket[id].concat(req.lines || []);
    });
    order.sort(function (a, b) {
      var byType = typeRank(types[a]) - typeRank(types[b]);
      if (byType) return byType;
      var sa = sen[a] == null ? 1e9 : Number(sen[a]);
      var sb = sen[b] == null ? 1e9 : Number(sen[b]);
      if (sa !== sb) return sa - sb;
      return names[a].localeCompare(names[b], "pt-BR");
    });
    return order
      .map(function (id) {
        var body = sortLines(bucket[id])
          .map(function (line) {
            return "Data: " + formatBr(line.date) + "\nSolicitação do voo: " + String(line.description || "").trim();
          })
          .join("\n\n");
        return names[id] + " solicita:\n" + body;
      })
      .join("\n\n");
  }

  function flightMonths(view) {
    var seen = {};
    var keys = [];
    (view.requests || []).forEach(function (req) {
      (req.lines || []).forEach(function (line) {
        var ym = monthKey(line.date);
        if (/^\d{4}-\d{2}$/.test(ym) && !seen[ym]) {
          seen[ym] = 1;
          keys.push(ym);
        }
      });
    });
    keys.sort();
    return keys;
  }

  function monthEmployeeCount(view, ym) {
    var ids = {};
    (view.requests || []).forEach(function (req) {
      var has = (req.lines || []).some(function (line) { return monthKey(line.date) === ym; });
      if (has) ids[req.employeeId] = 1;
    });
    return Object.keys(ids).length;
  }

  function viewForMonth(view, ym) {
    if (!view) return view;
    if (!ym) {
      return Object.assign({}, view, { emailText: formatEmail(view.requests || []) });
    }
    var requests = (view.requests || [])
      .map(function (req) {
        return Object.assign({}, req, {
          lines: (req.lines || []).filter(function (line) { return monthKey(line.date) === ym; }),
        });
      })
      .filter(function (req) { return req.lines.length; });
    var wanted = {};
    requests.forEach(function (req) { wanted[req.employeeId] = 1; });
    var roster = (view.roster || []).map(function (row) {
      return Object.assign({}, row, { requested: !!wanted[row.employeeId] });
    });
    var requestedCount = roster.filter(function (row) { return row.requested; }).length;
    var records = (view.records || [])
      .map(function (rec) {
        return Object.assign({}, rec, {
          lines: (rec.lines || []).filter(function (line) { return monthKey(line.date) === ym; }),
        });
      })
      .filter(function (rec) { return rec.lines.length; });
    return Object.assign({}, view, {
      requests: requests,
      records: records,
      roster: roster,
      requestedCount: requestedCount,
      pendingCount: roster.length - requestedCount,
      emailText: formatEmail(requests),
    });
  }

  function angularMenuExists() {
    return !!document.querySelector(
      'a[href="/portal/voos-planejamento"], a[href="/cadastros/voos-planejamento"]'
    );
  }

  var enabled = false;
  var portalLines = [{ date: "", description: "" }];
  var portalDirty = false;
  var editing = false;
  var confirmOpen = false;
  var submitting = false;
  var adminView = null;
  var selectedEmployeeId = null;
  var selectedPackageId = null;
  var selectedFlightMonth = null;
  var MONTHS_PT = [
    "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
    "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
  ];
  var periodFormOpen = false;
  var editingDates = false;
  var periodStart = "";
  var periodEnd = "";
  var adminLoading = false;
  var lastAdminJson = "";
  var mode = null;
  var notice = "";
  var authBlocked = false;
  var adminPollId = null;
  var adminWs = null;

  function ensureStyles() {
    if (document.getElementById("vp-styles")) return;
    var style = document.createElement("style");
    style.id = "vp-styles";
    style.textContent =
      ".mobile-tabbar{overflow-x:auto!important;flex-wrap:nowrap!important;-webkit-overflow-scrolling:touch}" +
      ".mobile-tab[data-vp-menu]{flex:0 0 auto;min-width:3.4rem}" +
      ".mobile-tab[data-vp-menu] span{font-size:.62rem!important;line-height:1.05!important;white-space:normal!important;text-align:center}" +
      ".nav-link[data-vp-menu] span,.mobile-drawer__link[data-vp-menu] span{display:inline!important}" +
      ".mobile-header{position:relative}" +
      ".vp-header-btn{margin-left:auto;display:inline-flex;flex-direction:column;align-items:center;justify-content:center;gap:.1rem;min-width:2.8rem;border:0;background:transparent;color:#f15a22;font:inherit;font-size:.62rem;font-weight:700;cursor:pointer;padding:.15rem .35rem}" +
      ".vp-header-btn i{font-size:1.05rem;color:#f15a22}" +
      ".admin-shell .vp-header-btn,.employee-shell .vp-header-btn{display:none}" +
      "@media(max-width:900px){.admin-shell .vp-header-btn,.employee-shell .vp-header-btn{display:inline-flex}}" +
      "#vp-root{position:fixed;inset:0;z-index:5000;background:rgba(17,24,39,.45);display:flex;align-items:flex-start;justify-content:center;padding:1.25rem;overflow:auto}" +
      "#vp-root[hidden]{display:none!important}" +
      ".vp-panel{width:min(920px,100%);margin:2vh auto 4vh;background:#fff;color:#2d2d2d;border-radius:12px;box-shadow:0 16px 48px rgba(0,0,0,.22);padding:1.25rem 1.35rem 1.4rem}" +
      ".vp-head{display:flex;justify-content:space-between;gap:1rem;align-items:flex-start;margin-bottom:1rem}" +
      ".vp-head h1{margin:0;font-size:1.35rem}" +
      ".vp-head p{margin:.35rem 0 0;color:#6b7280;font-size:.92rem}" +
      ".vp-close,.vp-btn,.vp-btn-ghost{font:inherit;cursor:pointer;border-radius:8px}" +
      ".vp-close{border:0;background:transparent;color:#6b7280;padding:.35rem .5rem}" +
      ".vp-btn{border:0;background:#f15a22;color:#fff;padding:.62rem 1rem;font-weight:600}" +
      ".vp-btn:disabled{opacity:.6;cursor:wait}" +
      ".vp-btn-ghost{border:1px solid #d1d5db;background:#fff;color:#2d2d2d;padding:.62rem 1rem}" +
      ".vp-add{width:2.75rem;height:2.75rem;padding:0;border:0;border-radius:0;background:#f15a22;color:#fff;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;line-height:1}" +
      ".vp-add i{color:#fff;font-size:1.15rem}" +
      ".vp-add:disabled{opacity:.55;cursor:not-allowed}" +
      ".vp-table{display:grid;gap:.45rem}" +
      ".vp-row{display:grid;grid-template-columns:11.5rem minmax(0,1fr) auto;gap:.5rem;align-items:center}" +
      ".vp-row--head{font-size:.78rem;font-weight:700;color:#6b7280;text-transform:uppercase;letter-spacing:.02em}" +
      ".vp-row input{width:100%;box-sizing:border-box;border:1px solid #d1d5db;border-radius:8px;padding:.55rem .65rem;font:inherit}" +
      ".vp-icon{border:0;background:transparent;color:#b91c1c;cursor:pointer;padding:.35rem}" +
      ".vp-actions{display:flex;justify-content:space-between;gap:.75rem;flex-wrap:wrap;margin-top:1rem}" +
      ".vp-note{margin:0 0 .8rem;padding:.7rem .8rem;border-radius:8px;background:#fff7ed;color:#9a3412}" +
      ".vp-ok{margin:0 0 .8rem;padding:.7rem .8rem;border-radius:8px;background:#ecfdf5;color:#166534}" +
      ".vp-err{margin:0 0 .8rem;padding:.7rem .8rem;border-radius:8px;background:#fef2f2;color:#991b1b}" +
      ".vp-toolbar{display:flex;justify-content:space-between;gap:.75rem;flex-wrap:wrap;align-items:center;margin-bottom:1rem}" +
      ".vp-period{display:flex;flex-wrap:wrap;gap:.55rem;align-items:flex-end;margin:0 0 .9rem;padding:.75rem;border:1px solid #fed7aa;border-radius:10px;background:#fff7ed}" +
      ".vp-period label{display:flex;flex-direction:column;gap:.25rem;font-size:.75rem;font-weight:700;color:#9a3412}" +
      ".vp-period input{border:1px solid #fdba74;border-radius:8px;padding:.45rem .55rem;font:inherit;background:#fff}" +
      ".vp-packages{display:flex;flex-wrap:wrap;gap:.4rem;margin:0 0 .9rem}" +
      ".vp-package{border:1px solid #d1d5db;background:#fff;border-radius:999px;padding:.4rem .75rem;font:inherit;cursor:pointer;color:#374151}" +
      ".vp-package.is-on{background:#fff4ed;border-color:#f15a22;color:#c2410c;font-weight:700}" +
      ".vp-counter{display:flex;align-items:baseline;gap:.6rem;margin:0 0 .8rem}" +
      ".vp-counter strong{font-size:1.45rem;color:#f15a22}" +
      ".vp-counter span{color:#6b7280}" +
      ".vp-roster{list-style:none;margin:0 0 1rem;padding:0;display:flex;flex-direction:column;gap:.35rem;max-height:22rem;overflow:auto}" +
      ".vp-roster li{display:flex;align-items:center;gap:.55rem}" +
      ".vp-mark{width:1.2rem;height:1.2rem;flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;border:2px solid currentColor;border-radius:3px;font-size:.82rem;font-weight:800;line-height:1}" +
      ".vp-mark--ok{color:#16a34a;background:#ecfdf5}" +
      ".vp-mark--no{color:#dc2626;background:#fef2f2}" +
      ".vp-name{border:0;background:transparent;padding:0;font:inherit;font-weight:650;color:#1f2937;cursor:pointer;text-align:left}" +
      ".vp-roster li.is-open .vp-name,.vp-name:hover{color:#f15a22;text-decoration:underline}" +
      ".vp-card{border:1px solid #e5e7eb;border-radius:10px;padding:.75rem .9rem;margin:0 0 .65rem}" +
      ".vp-card header{display:flex;justify-content:space-between;gap:.75rem;flex-wrap:wrap;margin-bottom:.4rem}" +
      ".vp-card ul{margin:0;padding-left:1.1rem}" +
      ".vp-card li{margin:.2rem 0}" +
      ".vp-card li span{display:inline-block;min-width:6.2rem;font-weight:600}" +
      ".vp-records-title{margin:1rem 0 .35rem;font-size:.92rem;color:#6b7280}" +
      ".vp-record{margin-top:.55rem;padding-top:.45rem;border-top:1px dashed #e5e7eb}" +
      ".vp-email{width:100%;min-height:12rem;box-sizing:border-box;font:13px/1.45 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;border:1px solid #d1d5db;border-radius:8px;padding:.75rem;white-space:pre}" +
      "#vp-confirm{position:fixed;inset:0;z-index:5100;background:rgba(17,24,39,.55);display:flex;align-items:center;justify-content:center;padding:1rem}" +
      "#vp-confirm[hidden]{display:none!important}" +
      ".vp-dialog{width:min(640px,100%);background:#fff;border-radius:12px;padding:1.2rem 1.25rem 1.15rem;box-shadow:0 16px 48px rgba(0,0,0,.25)}" +
      ".vp-dialog h2{margin:0 0 .75rem;font-size:1.15rem}" +
      ".vp-dialog p{margin:0 0 .75rem;line-height:1.45}" +
      ".vp-dialog .vp-actions{justify-content:flex-end}" +
      "@media(max-width:700px){.vp-row{grid-template-columns:1fr}.vp-row--head{display:none}#vp-root{padding:.55rem;align-items:stretch}.vp-panel{margin:0 auto 5rem;width:100%;border-radius:14px}}";
    document.head.appendChild(style);
  }

  function bindMenu(node, kind) {
    node.setAttribute("data-vp-menu", kind);
    if (node.tagName === "A") node.setAttribute("href", "#");
    node.addEventListener("click", function (ev) {
      ev.preventDefault();
      ev.stopPropagation();
      if (node.classList.contains("vp-disabled")) return;
      open(kind === "admin" ? "admin" : "portal");
    });
  }

  function placeAfter(sample, kind, label) {
    var parent = sample.parentElement;
    if (!parent) return null;
    var existing = parent.querySelector("[data-vp-menu='" + kind + "']");
    if (existing) return existing;
    var node = sample.cloneNode(true);
    node.classList.remove("active", "mobile-tab--active", "mobile-drawer__link--active", "vp-disabled");
    node.removeAttribute("href");
    var icon = node.querySelector("i");
    if (icon) icon.className = "pi pi-map";
    var span = node.querySelector("span");
    var text = label || (sample.classList.contains("mobile-tab") ? "Voos" : "Voos Planejamento");
    if (span) span.textContent = text;
    else node.textContent = text;
    bindMenu(node, kind);
    if (kind === "portal") syncOne(node);
    sample.insertAdjacentElement("afterend", node);
    return node;
  }

  function firstLink(root, labels) {
    for (var i = 0; i < labels.length; i++) {
      var found = links(root, labels[i]);
      if (found.length) return found[found.length - 1];
    }
    return null;
  }

  function injectIn(root, kind, afterLabels, fallbackSelector, label) {
    if (!root || root.querySelector("[data-vp-menu='" + kind + "']")) return;
    var sample = firstLink(root, afterLabels);
    if (!sample && fallbackSelector) sample = root.querySelector(fallbackSelector);
    if (sample) placeAfter(sample, kind, label);
  }

  function syncOne(node) {
    if (node.getAttribute("data-vp-menu") !== "portal") return;
    node.classList.remove("vp-disabled");
    node.removeAttribute("aria-disabled");
    if (!enabled) {
      node.setAttribute("title", "O administrador ainda não habilitou Voos Planejamento.");
    } else {
      node.removeAttribute("title");
    }
  }

  function syncPortal() {
    document.querySelectorAll("[data-vp-menu='portal']").forEach(syncOne);
  }

  function removeInjected() {
    document.querySelectorAll("[data-vp-menu]").forEach(function (node) {
      node.remove();
    });
  }

  function links(root, label) {
    return Array.prototype.filter.call(root.querySelectorAll("a, button"), function (a) {
      return !a.hasAttribute("data-vp-menu") && textOf(a) === label;
    });
  }

  function ensureHeaderButton(shell, kind) {
    var header = shell.querySelector(".mobile-header");
    if (!header || header.querySelector("[data-vp-menu]")) return;
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "vp-header-btn";
    btn.innerHTML = '<i class="pi pi-map" aria-hidden="true"></i><span>Voos</span>';
    bindMenu(btn, kind);
    if (kind === "portal") syncOne(btn);
    header.appendChild(btn);
  }

  function ensureMenus() {
    var hasPortalAngular = !!document.querySelector('a[href="/portal/voos-planejamento"]');
    var hasAdminAngular = !!document.querySelector('a[href="/cadastros/voos-planejamento"]');
    document.querySelectorAll(".employee-shell").forEach(function (shell) {
      if (!hasPortalAngular) {
        injectIn(
          shell.querySelector("nav.nav") || shell,
          "portal",
          ["Férias", "Troca de Turno", "Troca", "Preferências de Turno", "Minha Escala"],
          "a.nav-link:last-of-type"
        );
      }
      var tabbar = shell.querySelector(".mobile-tabbar");
      if (tabbar && !tabbar.querySelector('a[href="/portal/voos-planejamento"]')) {
        injectIn(
          tabbar,
          "portal",
          ["Férias", "Troca", "Turnos", "Escala"],
          "a.mobile-tab:last-of-type, button.mobile-tab:not(.mobile-tab--logout)",
          "Voos"
        );
      }
      ensureHeaderButton(shell, "portal");
    });
    document.querySelectorAll(".admin-shell").forEach(function (shell) {
      if (!hasAdminAngular) {
        injectIn(
          shell.querySelector("nav.nav") || shell,
          "admin",
          ["Voos", "Folgas Pedidas", "Férias", "Simulador"],
          "a.nav-link:last-of-type"
        );
      }
      var tabbar = shell.querySelector(".mobile-tabbar");
      if (tabbar) {
        injectIn(tabbar, "admin", ["Escala", "Início", "Menu"], "a.mobile-tab", "Voos");
      }
      ensureHeaderButton(shell, "admin");
    });
    document.querySelectorAll(".mobile-drawer").forEach(function (drawer) {
      if (hasAdminAngular && drawer.querySelector('button, a')) {
        /* still inject overlay entry if Angular route is missing from drawer */
      }
      injectIn(
        drawer,
        "admin",
        ["Voos", "Férias", "Folgas Pedidas", "Simulador"],
        ".mobile-drawer__link",
        "Voos Planejamento"
      );
    });
    syncPortal();
  }

  function applyPortalRequest(request) {
    if (portalDirty) return;
    if (request && Array.isArray(request.lines) && request.lines.length) {
      portalLines = sortLines(request.lines.map(function (line) {
        return { date: line.date || "", description: line.description || "" };
      }));
      editing = true;
    } else if (!editing) {
      portalLines = [{ date: "", description: "" }];
    }
  }

  function refreshStatus() {
    if (!token()) return;
    apiRequest("GET", "/portal/flight-planning")
      .then(function (data) {
        if (!data) return;
        var was = enabled;
        enabled = !!data.enabled;
        syncPortal();
        if (mode === "portal") {
          applyPortalRequest(data.request);
          if (was !== enabled) render();
          else if (!portalDirty && data.request) render();
        }
      })
      .catch(function () {});
  }

  function rootEl() {
    var root = document.getElementById("vp-root");
    if (root) return root;
    root = document.createElement("div");
    root.id = "vp-root";
    root.setAttribute("data-vp-root", "1");
    root.hidden = true;
    root.innerHTML =
      '<div class="vp-panel" role="dialog" aria-modal="true" aria-labelledby="vp-title">' +
      '<div class="vp-head"><div><h1 id="vp-title">Voos Planejamento</h1><p id="vp-sub"></p></div>' +
      '<button type="button" class="vp-close" id="vp-close">Fechar</button></div>' +
      '<div id="vp-body"></div></div>';
    document.body.appendChild(root);
    root.addEventListener("click", function (ev) {
      if (ev.target === root) close();
    });
    root.querySelector("#vp-close").addEventListener("click", close);
    var confirm = document.createElement("div");
    confirm.id = "vp-confirm";
    confirm.hidden = true;
    confirm.innerHTML =
      '<div class="vp-dialog" role="dialog" aria-modal="true" aria-labelledby="vp-confirm-title">' +
      "<h2 id=\"vp-confirm-title\">Confirmar envio</h2>" +
      "<p>Ao clicar em enviar, o colaborador confirma que somente um voo nobre está sendo pedido, lembrando que a moderação das solicitações será avaliada mês a mês.</p>" +
      "<p>O usuário tem ciência de que os voos solicitados não podem quebrar pairings, e que não se pode pedir um voo somente de ida a um destino. Voos com solicitação para ir a um único destino são feitos para o Recovery no decorrer do mês.</p>" +
      "<p>Solicitações para o planejamento são cabíveis de avaliação antes da aprovação.</p>" +
      '<div class="vp-actions"><button type="button" class="vp-btn-ghost" id="vp-back">Voltar</button>' +
      '<button type="button" class="vp-btn" id="vp-send">Li e confirmo o envio</button></div></div>';
    document.body.appendChild(confirm);
    confirm.addEventListener("click", function (ev) {
      if (ev.target === confirm && !submitting) closeConfirm();
    });
    confirm.querySelector("#vp-back").addEventListener("click", closeConfirm);
    confirm.querySelector("#vp-send").addEventListener("click", confirmSend);
    return root;
  }

  function stopAdminLive() {
    if (adminPollId) {
      clearInterval(adminPollId);
      adminPollId = null;
    }
    if (adminWs) {
      try {
        adminWs.close();
      } catch (e) {}
      adminWs = null;
    }
  }

  function startAdminLive() {
    stopAdminLive();
    adminPollId = setInterval(function () {
      if (mode === "admin") loadAdmin(true);
    }, 4000);
    var t = token();
    if (!t || adminWs) return;
    try {
      var proto = location.protocol === "https:" ? "wss:" : "ws:";
      adminWs = new WebSocket(proto + "//" + location.host + "/api/ws/admin", ["escala-auth", t]);
      adminWs.onmessage = function (ev) {
        try {
          var msg = JSON.parse(ev.data);
          var path = String((msg.payload && msg.payload.path) || "");
          if (msg.type === "data.changed" && path.indexOf("flight-planning") >= 0 && mode === "admin") {
            loadAdmin(true);
          }
        } catch (e) {}
      };
      adminWs.onerror = function () {};
    } catch (e) {}
  }

  function close() {
    if (submitting) return;
    confirmOpen = false;
    mode = null;
    stopAdminLive();
    var root = document.getElementById("vp-root");
    var confirm = document.getElementById("vp-confirm");
    if (root) root.hidden = true;
    if (confirm) confirm.hidden = true;
  }

  function closeConfirm() {
    if (submitting) return;
    confirmOpen = false;
    var confirm = document.getElementById("vp-confirm");
    if (confirm) confirm.hidden = true;
  }

  function open(next) {
    ensureStyles();
    mode = next;
    notice = "";
    rootEl().hidden = false;
    if (next === "admin") {
      startAdminLive();
      setTimeout(function () { loadAdmin(); }, 250);
    } else {
      portalDirty = false;
      refreshStatus();
      render();
    }
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function formatBr(iso) {
    var parts = String(iso || "").slice(0, 10).split("-");
    if (parts.length !== 3 || !parts[0]) return iso;
    return parts[2] + "/" + parts[1] + "/" + parts[0];
  }

  function formatSent(iso) {
    var date = new Date(iso);
    if (Number.isNaN(date.getTime())) return iso;
    return date.toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  function render() {
    var root = rootEl();
    var body = root.querySelector("#vp-body");
    var sub = root.querySelector("#vp-sub");
    body.textContent = "";
    if (mode === "admin") {
      sub.textContent = "Habilite o menu do colaborador e copie as solicitações para o e-mail do setor.";
      renderAdmin(body);
      return;
    }
    sub.textContent = editing
      ? "Você já enviou. Edite as linhas e salve a alteração."
      : "Uma linha para cada solicitação de voo.";
    renderPortal(body);
  }

  function renderPortal(body) {
    if (!enabled) {
      body.appendChild(
        el(
          "p",
          "vp-note",
          "O administrador ainda não habilitou Voos Planejamento. O formulário fica disponível quando essa opção for liberada."
        )
      );
      return;
    }
    if (notice) body.appendChild(el("p", notice.ok ? "vp-ok" : "vp-err", notice.text));
    var table = el("div", "vp-table");
    var head = el("div", "vp-row vp-row--head");
    head.appendChild(el("span", "", "Data"));
    head.appendChild(el("span", "", "Solicitação do voo"));
    head.appendChild(el("span", "", ""));
    table.appendChild(head);
    portalLines.forEach(function (line, index) {
      var row = el("div", "vp-row");
      var date = document.createElement("input");
      date.type = "date";
      date.value = line.date;
      date.setAttribute("aria-label", "Data da linha " + (index + 1));
      date.addEventListener("input", function () {
        portalLines[index].date = date.value;
        portalDirty = true;
      });
      var desc = document.createElement("input");
      desc.type = "text";
      desc.maxLength = 400;
      desc.placeholder = "Descreva o voo";
      desc.value = line.description;
      desc.setAttribute("aria-label", "Solicitação do voo da linha " + (index + 1));
      desc.addEventListener("input", function () {
        portalLines[index].description = desc.value;
        portalDirty = true;
      });
      var remove = el("button", "vp-icon");
      remove.type = "button";
      remove.setAttribute("aria-label", "Remover linha " + (index + 1));
      remove.innerHTML = '<i class="pi pi-trash"></i>';
      remove.addEventListener("click", function () {
        portalDirty = true;
        if (portalLines.length === 1) portalLines = [{ date: "", description: "" }];
        else portalLines = portalLines.filter(function (_, i) { return i !== index; });
        render();
      });
      row.appendChild(date);
      row.appendChild(desc);
      row.appendChild(remove);
      table.appendChild(row);
    });
    body.appendChild(table);
    var actions = el("div", "vp-actions");
    var add = el("button", "vp-add");
    add.type = "button";
    add.setAttribute("aria-label", "Adicionar linha");
    add.innerHTML = '<i class="pi pi-plus" aria-hidden="true"></i>';
    add.disabled = portalLines.length >= 40;
    add.addEventListener("click", function () {
      if (portalLines.length >= 40) return;
      portalDirty = true;
      portalLines = portalLines.concat([{ date: "", description: "" }]);
      render();
    });
    var send = el("button", "vp-btn", editing ? "Salvar alteração" : "Enviar solicitação");
    send.type = "button";
    send.addEventListener("click", askConfirm);
    actions.appendChild(add);
    actions.appendChild(send);
    body.appendChild(actions);
  }

  function askConfirm() {
    notice = "";
    var invalid = -1;
    portalLines.forEach(function (line, index) {
      if (invalid >= 0) return;
      if (!line.date || !String(line.description || "").trim()) invalid = index;
    });
    if (invalid >= 0) {
      notice = { ok: false, text: "Preencha a data e a solicitação do voo na linha " + (invalid + 1) + "." };
      render();
      return;
    }
    confirmOpen = true;
    var confirm = document.getElementById("vp-confirm");
    confirm.querySelector("#vp-confirm-title").textContent = editing ? "Confirmar alteração" : "Confirmar envio";
    confirm.querySelector("#vp-send").textContent = editing ? "Li e confirmo a alteração" : "Li e confirmo o envio";
    confirm.hidden = false;
    confirm.querySelector("#vp-send").disabled = false;
  }

  function confirmSend() {
    if (submitting) return;
    submitting = true;
    var button = document.querySelector("#vp-send");
    if (button) button.disabled = true;
    var lines = sortLines(portalLines.map(function (line) {
      return { date: line.date, description: String(line.description || "").trim() };
    }));
    var wasEditing = editing;
    apiRequest("POST", "/portal/flight-planning/requests", { lines: lines })
      .then(function (body) {
        submitting = false;
        closeConfirm();
        editing = true;
        portalDirty = false;
        if (body && Array.isArray(body.lines) && body.lines.length) {
          portalLines = sortLines(body.lines.map(function (line) {
            return { date: line.date || "", description: line.description || "" };
          }));
        } else {
          portalLines = lines;
        }
        notice = {
          ok: true,
          text: wasEditing
            ? "Solicitação atualizada. O administrador já vê a alteração."
            : "Solicitação enviada. Ela será avaliada pelo planejamento.",
        };
        render();
      })
      .catch(function (err) {
        submitting = false;
        closeConfirm();
        notice = { ok: false, text: err.message || "Não foi possível enviar a solicitação." };
        render();
      });
  }

  function loadAdmin(quiet, attempt) {
    attempt = attempt || 0;
    if (!quiet && attempt === 0) {
      adminLoading = true;
      render();
    }
    apiRequest("GET", "/flight-planning")
      .then(function (view) {
        var snap = JSON.stringify(view);
        if (quiet && snap === lastAdminJson) return;
        lastAdminJson = snap;
        adminView = view;
        enabled = !!view.enabled;
        selectedPackageId = null;
        adminLoading = false;
        authBlocked = false;
        notice = "";
        syncPortal();
        render();
      })
      .catch(function (err) {
        var msg = (err && err.message) || "Não foi possível carregar as solicitações.";
        if (isAuthError(msg) && attempt < 12) {
          setTimeout(function () { loadAdmin(quiet, attempt + 1); }, 400);
          return;
        }
        adminLoading = false;
        if (isAuthError(msg)) {
          authBlocked = true;
          notice = {
            ok: false,
            text: "Sua sessão expirou. Clique em Sair, entre de novo e abra Voos Planejamento. Nada foi apagado.",
          };
          render();
          return;
        }
        if (!quiet) {
          notice = { ok: false, text: msg };
          render();
        }
      });
  }

  function renderRoster(body, view) {
    var roster = view.roster || [];
    var requestedCount = typeof view.requestedCount === "number"
      ? view.requestedCount
      : roster.filter(function (row) { return row.requested; }).length;
    var pendingCount = typeof view.pendingCount === "number"
      ? view.pendingCount
      : roster.length - requestedCount;
    var counter = el("div", "vp-counter");
    counter.appendChild(el("strong", "", requestedCount + " de " + roster.length));
    counter.appendChild(el("span", "", "já solicitaram · " + pendingCount + " ainda não"));
    body.appendChild(counter);
    if (!roster.length) {
      body.appendChild(el("p", "", "Nenhum PAO ou copiloto FCF ativo para acompanhar."));
      return;
    }
    if (selectedEmployeeId && !roster.some(function (row) { return row.employeeId === selectedEmployeeId; })) {
      selectedEmployeeId = null;
    }
    var list = document.createElement("ul");
    list.className = "vp-roster";
    roster.forEach(function (row) {
      var item = document.createElement("li");
      if (row.employeeId === selectedEmployeeId) item.className = "is-open";
      var mark = el("span", row.requested ? "vp-mark vp-mark--ok" : "vp-mark vp-mark--no", row.requested ? "✓" : "✕");
      mark.setAttribute("aria-label", row.requested ? "Já solicitou" : "Ainda não solicitou");
      var name = el("button", "vp-name", row.name);
      name.type = "button";
      name.addEventListener("click", function () {
        selectedEmployeeId = selectedEmployeeId === row.employeeId ? null : row.employeeId;
        render();
      });
      item.appendChild(mark);
      item.appendChild(name);
      list.appendChild(item);
    });
    body.appendChild(list);
    if (!selectedEmployeeId) return;
    var selected = roster.find(function (row) { return row.employeeId === selectedEmployeeId; });
    var own = (view.requests || []).filter(function (request) { return request.employeeId === selectedEmployeeId; });
    var card = el("article", "vp-card");
    var header = document.createElement("header");
    header.appendChild(el("strong", "", (selected && selected.name) || "Colaborador"));
    card.appendChild(header);
    if (!own.length) {
      card.appendChild(el("p", "", "Nenhuma solicitação enviada."));
    } else {
      own.forEach(function (request) {
        var when = "Enviado em " + formatSent(request.createdAt);
        if (request.updatedAt && request.updatedAt !== request.createdAt) {
          when += " · Atualizado em " + formatSent(request.updatedAt);
        }
        card.appendChild(el("p", "", when));
        var lines = document.createElement("ul");
        sortLines(request.lines || []).forEach(function (line) {
          var item = document.createElement("li");
          item.appendChild(el("span", "", formatBr(line.date)));
          item.appendChild(document.createTextNode(line.description || ""));
          lines.appendChild(item);
        });
        card.appendChild(lines);
      });
    }
    var records = (view.records || []).filter(function (record) {
      return record.employeeId === selectedEmployeeId;
    });
    if (records.length) {
      card.appendChild(el("h3", "vp-records-title", "Registros da solicitação"));
      records.forEach(function (record) {
        var entry = el("section", "vp-record");
        entry.appendChild(el("p", "", "Concluído em " + formatSent(record.createdAt)));
        var recLines = document.createElement("ul");
        sortLines(record.lines || []).forEach(function (line) {
          var item = document.createElement("li");
          item.appendChild(el("span", "", formatBr(line.date)));
          item.appendChild(document.createTextNode(line.description || ""));
          recLines.appendChild(item);
        });
        entry.appendChild(recLines);
        card.appendChild(entry);
      });
    }
    body.appendChild(card);
  }

  function periodStatusText(period) {
    if (!period) return "Menu bloqueado para o colaborador.";
    var range = formatBr(period.startsOn) + " até " + formatBr(period.endsOn);
    if (period.status === "open") return "Portal aberto de " + range + ".";
    if (period.status === "scheduled") return "Período agendado de " + range + ". O portal abre na data inicial.";
    return "Janela de datas encerrada: " + range + ". Altere as datas para reabrir sem desabilitar.";
  }

  function savePeriod(turnOn) {
    var payload = { enabled: turnOn };
    if (turnOn) {
      payload.startsOn = periodStart;
      payload.endsOn = periodEnd;
    }
    apiRequest("PUT", "/flight-planning/settings", payload)
      .then(function (result) {
        enabled = !!result.enabled;
        periodFormOpen = false;
        var wasEditing = editingDates;
        editingDates = false;
        selectedPackageId = null;
        selectedEmployeeId = null;
        lastAdminJson = "";
        if (!turnOn) {
          notice = { ok: true, text: "O menu do colaborador ficou bloqueado. Os pacotes mensais continuam disponíveis." };
        } else if (wasEditing) {
          notice = { ok: true, text: "Datas atualizadas sem desabilitar o menu. As solicitações já enviadas continuam no pacote." };
        } else if (result.period && result.period.status === "scheduled") {
          notice = { ok: true, text: "Período agendado. O portal abre em " + formatBr(result.period.startsOn) + "." };
        } else {
          notice = { ok: true, text: "Período habilitado. As solicitações de cada mês ficam num pacote para consulta." };
        }
        syncPortal();
        loadAdmin();
      })
      .catch(function (err) {
        notice = { ok: false, text: err.message };
        render();
      });
  }

  function renderPeriodForm(body) {
    var form = el("div", "vp-period");
    var startLabel = el("label", "", "De");
    var start = document.createElement("input");
    start.type = "date";
    start.value = periodStart;
    start.addEventListener("input", function () { periodStart = start.value; });
    startLabel.appendChild(start);
    var endLabel = el("label", "", "Até");
    var end = document.createElement("input");
    end.type = "date";
    end.value = periodEnd;
    end.addEventListener("input", function () { periodEnd = end.value; });
    endLabel.appendChild(end);
    var confirm = el("button", "vp-btn", editingDates ? "Salvar datas" : "Habilitar período");
    confirm.type = "button";
    confirm.addEventListener("click", function () {
      if (!periodStart || !periodEnd) {
        notice = { ok: false, text: "Informe o início e o fim do período." };
        render();
        return;
      }
      confirm.disabled = true;
      savePeriod(true);
    });
    var cancel = el("button", "vp-btn-ghost", "Cancelar");
    cancel.type = "button";
    cancel.addEventListener("click", function () {
      periodFormOpen = false;
      editingDates = false;
      render();
    });
    form.appendChild(startLabel);
    form.appendChild(endLabel);
    form.appendChild(confirm);
    form.appendChild(cancel);
    body.appendChild(form);
    body.appendChild(el(
      "p",
      "",
      editingDates
        ? "As datas mudam no mesmo período. Solicitações e pacotes já gerados continuam."
        : "Cada mês deste intervalo vira um pacote com as solicitações enviadas naquele mês."
    ));
  }

  function renderPackages(body, raw) {
    var months = flightMonths(raw);
    var people = {};
    (raw.requests || []).forEach(function (req) { people[req.employeeId] = 1; });
    var allCount = Object.keys(people).length;
    if (!months.length && !allCount) return;
    var row = el("div", "vp-packages");
    var allBtn = el("button", "vp-package" + (!selectedFlightMonth ? " is-on" : ""), "Todos · " + allCount);
    allBtn.type = "button";
    allBtn.addEventListener("click", function () {
      selectedFlightMonth = null;
      selectedEmployeeId = null;
      render();
    });
    row.appendChild(allBtn);
    months.forEach(function (ym) {
      var button = el(
        "button",
        "vp-package" + (selectedFlightMonth === ym ? " is-on" : ""),
        monthChipLabel(ym) + " · " + monthEmployeeCount(raw, ym)
      );
      button.type = "button";
      button.addEventListener("click", function () {
        selectedFlightMonth = ym;
        selectedEmployeeId = null;
        render();
      });
      row.appendChild(button);
    });
    body.appendChild(row);
  }

  function renderAdmin(body) {
    if (adminLoading) {
      body.appendChild(el("p", "", "Carregando solicitações…"));
      return;
    }
    var raw = adminView || { enabled: false, requests: [], emailText: "" };
    if (notice) body.appendChild(el("p", notice.ok ? "vp-ok" : "vp-err", notice.text));
    else if (raw.error) body.appendChild(el("p", "vp-err", raw.error));
    if (authBlocked && !(raw.requests && raw.requests.length)) {
      body.appendChild(el("p", "", "Os pedidos continuam no banco. Não feche só o modal: saia da conta e entre de novo."));
      return;
    }
    var view = viewForMonth(raw, selectedFlightMonth);
    var bar = el("div", "vp-toolbar");
    bar.appendChild(el("span", "", periodStatusText(view.period)));
    var buttons = el("div", "vp-actions");
    buttons.style.marginTop = "0";
    var hasPeriod = !!view.period;
    if (hasPeriod) {
      var editDates = el("button", "vp-btn-ghost", "Alterar datas");
      editDates.type = "button";
      editDates.addEventListener("click", function () {
        editingDates = true;
        periodStart = view.period.startsOn || "";
        periodEnd = view.period.endsOn || "";
        periodFormOpen = true;
        notice = "";
        render();
      });
      buttons.appendChild(editDates);
      var toggle = el("button", "vp-btn", "Desabilitar");
      toggle.type = "button";
      toggle.addEventListener("click", function () {
        toggle.disabled = true;
        savePeriod(false);
      });
      buttons.appendChild(toggle);
    } else {
      var enable = el("button", "vp-btn", "Habilitar");
      enable.type = "button";
      enable.addEventListener("click", function () {
        editingDates = false;
        periodStart = "";
        periodEnd = "";
        periodFormOpen = true;
        notice = "";
        render();
      });
      buttons.appendChild(enable);
    }
    var copy = el("button", "vp-btn-ghost", "Copiar solicitações");
    copy.type = "button";
    copy.disabled = !String(view.emailText || "").trim();
    copy.addEventListener("click", function () {
      copyRequests(view.emailText || "");
    });
    buttons.appendChild(copy);
    bar.appendChild(buttons);
    body.appendChild(bar);
    if (periodFormOpen) renderPeriodForm(body);
    renderPackages(body, raw);
    renderRoster(body, view);
    if (!String(view.emailText || "").trim()) return;
    body.appendChild(el("p", "", "Texto para o e-mail"));
    var area = document.createElement("textarea");
    area.className = "vp-email";
    area.readOnly = true;
    area.value = view.emailText || "";
    area.id = "vp-email";
    body.appendChild(area);
  }

  function copyRequests(text) {
    var value = String(text || "").trim();
    if (!value) return;
    var done = function (ok) {
      notice = ok
        ? { ok: true, text: "O texto das solicitações está na área de transferência." }
        : { ok: false, text: "O navegador bloqueou a cópia. O texto abaixo já está selecionado." };
      render();
      if (!ok) {
        var area = document.getElementById("vp-email");
        if (area) {
          area.focus();
          area.select();
        }
      }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(value).then(function () { done(true); }).catch(function () { done(false); });
    } else done(false);
  }

  function boot() {
    ensureStyles();
    ensureMenus();
    refreshStatus();
    var queued = false;
    var observer = new MutationObserver(function () {
      if (queued) return;
      queued = true;
      setTimeout(function () {
        queued = false;
        ensureMenus();
      }, 40);
    });
    observer.observe(document.body, { childList: true, subtree: true });
    setInterval(refreshStatus, 15000);
    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape") close();
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
