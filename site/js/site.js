/* Elo Restaurant — behaviour shared by the public pages (home and order). */
(function () {
  "use strict";

  var Elo = window.Elo = window.Elo || {};
  var doc = document;
  var root = doc.documentElement;
  var body = doc.body;
  var reduceMotion = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  /* ---------- Helpers ---------- */
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function money(value) { return Number(String(value == null ? "" : value).replace(/[^\d]/g, "")) || 0; }
  function fmt(n) { return Number(n || 0).toLocaleString("en-US"); }
  function norm(s) { return String(s || "").toLowerCase().replace(/\s+/g, " ").trim(); }
  function icon(name, cls) {
    return '<svg class="icon' + (cls ? " " + cls : "") + '" aria-hidden="true"><use href="#i-' + name + '"/></svg>';
  }
  function telHref(display) {
    var digits = String(display || "").replace(/[^\d+]/g, "");
    if (digits.charAt(0) === "0") digits = "+251" + digits.slice(1);
    else if (digits.charAt(0) !== "+") digits = "+" + digits;
    return "tel:" + digits;
  }

  Elo.esc = esc;
  Elo.money = money;
  Elo.fmt = fmt;
  Elo.norm = norm;
  Elo.icon = icon;
  Elo.telHref = telHref;
  Elo.reduceMotion = reduceMotion;

  /* ---------- Body scroll lock (shared by every overlay) ---------- */
  var locks = 0;
  Elo.lock = function () {
    locks += 1;
    body.classList.add("is-locked");
  };
  Elo.unlock = function () {
    locks = Math.max(0, locks - 1);
    if (!locks) body.classList.remove("is-locked");
  };

  /* Keep keyboard focus inside an open dialog. Returns a release function. */
  Elo.trapFocus = function (container, onEscape) {
    var previous = doc.activeElement;
    function focusables() {
      return Array.prototype.filter.call(
        container.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), summary, [tabindex]:not([tabindex="-1"])'),
        function (el) { return el.offsetParent !== null || el === doc.activeElement; }
      );
    }
    function onKey(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        if (onEscape) onEscape();
        return;
      }
      if (event.key !== "Tab") return;
      var list = focusables();
      if (!list.length) return;
      var first = list[0];
      var last = list[list.length - 1];
      if (event.shiftKey && doc.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && doc.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    container.addEventListener("keydown", onKey);
    return function release() {
      container.removeEventListener("keydown", onKey);
      if (previous && typeof previous.focus === "function" && doc.contains(previous)) {
        try { previous.focus({ preventScroll: true }); } catch (e) { previous.focus(); }
      }
    };
  };

  /* ---------- Toast ---------- */
  var toastTimer = null;
  Elo.toast = function (message) {
    var el = doc.getElementById("toast");
    if (!el) {
      el = doc.createElement("p");
      el.id = "toast";
      el.className = "toast";
      el.setAttribute("role", "status");
      el.setAttribute("aria-live", "polite");
      body.appendChild(el);
    }
    el.innerHTML = icon("check") + "<span>" + esc(message) + "</span>";
    el.hidden = false;
    el.style.animation = "none";
    void el.offsetWidth;
    el.style.animation = "";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 1800);
  };

  /* ---------- Theme ---------- */
  var THEME_KEY = "elo-theme";
  function currentTheme() { return root.getAttribute("data-theme") === "dark" ? "dark" : "light"; }
  function paintTheme(theme) {
    root.setAttribute("data-theme", theme);
    doc.querySelectorAll("[data-theme-toggle]").forEach(function (btn) {
      btn.setAttribute("aria-checked", theme === "dark" ? "true" : "false");
    });
  }
  paintTheme(currentTheme());
  doc.querySelectorAll("[data-theme-toggle]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var next = currentTheme() === "dark" ? "light" : "dark";
      try { localStorage.setItem(THEME_KEY, next); } catch (e) { /* private mode */ }
      paintTheme(next);
    });
  });
  if (window.matchMedia) {
    var schemeQuery = window.matchMedia("(prefers-color-scheme: dark)");
    var followSystem = function (event) {
      try { if (localStorage.getItem(THEME_KEY)) return; } catch (e) { /* ignore */ }
      paintTheme(event.matches ? "dark" : "light");
    };
    if (schemeQuery.addEventListener) schemeQuery.addEventListener("change", followSystem);
    else if (schemeQuery.addListener) schemeQuery.addListener(followSystem);
  }

  /* ---------- Header, navigation, scroll state ---------- */
  var header = doc.getElementById("site-header");
  var navToggle = doc.getElementById("nav-toggle");
  var actionBar = doc.getElementById("action-bar");
  var toTop = doc.getElementById("to-top");
  var navOpen = false;

  function setNav(open) {
    if (open === navOpen) return;
    navOpen = open;
    body.classList.toggle("nav-open", open);
    if (open) Elo.lock(); else Elo.unlock();
    if (navToggle) {
      navToggle.setAttribute("aria-expanded", open ? "true" : "false");
      navToggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    }
  }
  Elo.closeNav = function () { setNav(false); };
  if (navToggle) navToggle.addEventListener("click", function () { setNav(!navOpen); });
  doc.querySelectorAll(".mnav a").forEach(function (link) {
    link.addEventListener("click", function () { setNav(false); });
  });
  doc.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && navOpen) setNav(false);
  });
  window.addEventListener("resize", function () {
    if (navOpen && window.innerWidth > 960) setNav(false);
  });

  var navLinks = doc.querySelectorAll(".nav a[data-nav]");
  var navTargets = [];
  navLinks.forEach(function (link) {
    var id = link.getAttribute("data-nav");
    if (navTargets.indexOf(id) === -1) navTargets.push(id);
  });

  function paintNavCurrent(y) {
    if (!navLinks.length) return;
    var line = y + (header ? header.offsetHeight : 76) + 140;
    var active = "";
    navTargets.forEach(function (id) {
      var section = doc.getElementById(id);
      if (section && section.offsetTop <= line) active = id;
    });
    if (window.innerHeight + y >= doc.documentElement.scrollHeight - 4) active = navTargets[navTargets.length - 1];
    navLinks.forEach(function (link) {
      if (link.getAttribute("data-nav") === active) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    });
  }

  var ticking = false;
  function onScroll() {
    ticking = false;
    var y = window.scrollY || window.pageYOffset || 0;
    if (header) header.classList.toggle("is-solid", y > 40);
    if (actionBar) actionBar.classList.toggle("is-on", y > window.innerHeight * 0.5);
    if (toTop) toTop.classList.toggle("is-on", y > window.innerHeight * 1.4);
    paintNavCurrent(y);
  }
  window.addEventListener("scroll", function () {
    if (!ticking) {
      ticking = true;
      window.requestAnimationFrame(onScroll);
    }
  }, { passive: true });
  onScroll();

  if (toTop) toTop.addEventListener("click", function () {
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
  });

  doc.querySelectorAll("[data-year]").forEach(function (el) { el.textContent = String(new Date().getFullYear()); });

  /* ---------- Reveal on scroll ---------- */
  Elo.reveal = function (scope) {
    var nodes = (scope || doc).querySelectorAll(".reveal:not(.is-in)");
    if (!nodes.length) return;
    if (reduceMotion || !("IntersectionObserver" in window)) {
      nodes.forEach(function (node) { node.classList.add("is-in"); });
      return;
    }
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-in");
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
    nodes.forEach(function (node) { observer.observe(node); });
  };
  Elo.reveal();

  /* ---------- Menu vocabulary ---------- */
  Elo.CATS = {
    Meats: { en: "Meats", am: "ሥጋ" },
    Dishes: { en: "Dishes", am: "ምግቦች" },
    Fasting: { en: "Fasting", am: "የፆም ምግቦች" },
    Spirits: { en: "Spirits", am: "" },
    "Soft drinks": { en: "Soft drinks & beer", am: "ለስላሳ" }
  };

  /* Short dish notes. Keyed by the dish id used on the staff page. */
  Elo.NOTES = {
    "kurt": "Fresh raw beef, cut to order — an Addis classic.",
    "shekla": "Sizzling tibs brought to the table in a clay pot.",
    "normal-kitfo": "Minced beef dressed in niter kibbeh and mitmita.",
    "special-kitfo": "The fuller kitfo plate: minced beef in niter kibbeh and mitmita, with traditional sides.",
    "tibs-firfir": "Torn injera tossed with tibs in a rich berbere sauce.",
    "quanta-firfir": "Injera tossed with quanta, Ethiopian dried beef, in berbere sauce.",
    "qiqil": "Meat on the bone, slow-boiled in a gently spiced broth.",
    "scrambled-egg": "Enkulal firfir — Ethiopian-style scrambled eggs.",
    "dulet": "Minced tripe, liver and lean beef with butter and mitmita.",
    "combo": "The house platter: a generous spread made for sharing.",
    "yefisik": "A non-fasting assortment served in a traditional agelgil basket.",
    "yetsom-combo": "A spread of fasting stews and vegetables on injera.",
    "tegabino": "Thick shiro, bubbling hot in a clay pot.",
    "atikilt": "Injera tossed with gently spiced vegetables.",
    "beyeaynet": "Beyaynetu: a little of every fasting dish on one injera.",
    "shiro": "Silky, gently spiced chickpea stew.",
    "gomen-kitfo": "Finely chopped collard greens with spices — the fasting take on kitfo.",
    "gomen-tibs": "Sautéed collard greens with onion and chili.",
    "special-yetsom": "Injera tossed with spiced fasting stews."
  };
  Elo.note = function (item) {
    if (!item) return "";
    if (item.note) return String(item.note);
    return Elo.NOTES[item.id] || "";
  };

  Elo.images = function (item) {
    var list = [];
    var seen = {};
    var source = item && Array.isArray(item.images) && item.images.length ? item.images : (item && item.image ? [item.image] : []);
    source.forEach(function (src) {
      var text = String(src || "").trim();
      if (!text || seen[text] || list.length >= 3) return;
      seen[text] = true;
      list.push(text);
    });
    return list;
  };

  /* Lowest price for a dish, for "from 950 ETB" labels. */
  Elo.priceInfo = function (item) {
    if (item && Array.isArray(item.sizes) && item.sizes.length) {
      var values = item.sizes.map(function (s) { return money(s.price); }).filter(Boolean);
      var min = values.length ? Math.min.apply(null, values) : 0;
      return { from: item.sizes.length > 1, value: min };
    }
    return { from: false, value: money(item && item.price) };
  };

  Elo.searchText = function (item) {
    var bits = [item.name, item.am, item.category, item.price, Elo.note(item)];
    (item.sizes || item.rows || []).forEach(function (row) { bits.push(row.name, row.price); });
    return norm(bits.join(" "));
  };
  Elo.matches = function (query, text) {
    if (!query) return true;
    return query.split(" ").every(function (word) { return text.indexOf(word) !== -1; });
  };

  /* ---------- Fasting calendar (Ethiopian Orthodox) ---------- */
  function orthodoxEaster(year) {
    var a = year % 4;
    var b = year % 7;
    var c = year % 19;
    var d = (19 * c + 15) % 30;
    var e = (2 * a + 4 * b - d + 34) % 7;
    var month = Math.floor((d + e + 114) / 31);
    var day = ((d + e + 114) % 31) + 1;
    var julian = Date.UTC(year, month - 1, day);
    return new Date(julian + 13 * 86400000);
  }
  function dayNumber(date) { return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000); }

  Elo.fasting = function (now) {
    now = now || new Date();
    var today = dayNumber(now);
    var easter = dayNumber(orthodoxEaster(now.getFullYear()));
    if (today >= easter && today <= easter + 49) return null;
    if (today >= easter - 55 && today < easter) {
      return { title: "Abiy Tsom", text: "our yetsom plates are served every day" };
    }
    var m = now.getMonth() + 1;
    var d = now.getDate();
    if (m === 8 && d >= 7 && d <= 21) return { title: "Filseta fast", text: "our yetsom plates are ready" };
    if ((m === 11 && d >= 25) || m === 12 || (m === 1 && d <= 6)) {
      return { title: "Tsome Nebiyat", text: "our yetsom plates are ready" };
    }
    var weekday = now.getDay();
    var feast = m === 1 && (d === 7 || d === 8 || d === 19 || d === 20);
    if ((weekday === 3 || weekday === 5) && !feast) return { title: "Fasting today?", text: "see our yetsom plates" };
    return null;
  };

  /* ---------- Menu data ---------- */
  var waiting = [];
  Elo.menu = null;
  Elo.fee = 100;
  Elo.onMenu = function (fn) {
    if (Elo.menu) fn(Elo.menu);
    else waiting.push(fn);
  };

  function usable(data) { return !!(data && Array.isArray(data.food) && Array.isArray(data.drinks)); }

  function applyInfo(info) {
    info = info || {};
    var phones = Array.isArray(info.phones) ? info.phones.filter(Boolean) : [];
    if (phones.length) {
      doc.querySelectorAll("[data-tel]").forEach(function (el) {
        var value = phones[Number(el.getAttribute("data-tel"))];
        el.hidden = !value;
        if (value) el.setAttribute("href", telHref(value));
      });
      doc.querySelectorAll("[data-tel-text]").forEach(function (el) {
        var value = phones[Number(el.getAttribute("data-tel-text"))];
        if (value) el.textContent = value;
      });
    }
    if (info.maps && /^https:\/\//.test(info.maps)) {
      doc.querySelectorAll("[data-maps]").forEach(function (el) { el.setAttribute("href", info.maps); });
    }
    if (info.address) {
      doc.querySelectorAll("[data-address]").forEach(function (el) { el.textContent = info.address; });
    }
    var handle = String(info.tiktok || "").replace(/^@/, "").trim();
    if (handle) {
      doc.querySelectorAll("[data-tiktok]").forEach(function (el) {
        el.setAttribute("href", "https://www.tiktok.com/@" + encodeURIComponent(handle));
      });
      doc.querySelectorAll("[data-tiktok-text]").forEach(function (el) { el.textContent = "@" + handle; });
    }
    var fee = money(info.deliveryFee != null && info.deliveryFee !== "" ? info.deliveryFee : 100) || 100;
    Elo.fee = fee;
    doc.querySelectorAll("[data-fee]").forEach(function (el) { el.textContent = fmt(fee); });
  }
  Elo.applyInfo = applyInfo;

  function finish(data) {
    var menu = usable(data) ? data : window.SHEGER_MENU;
    if (typeof window.placeSpecialYetsom === "function") menu = window.placeSpecialYetsom(menu);
    window.SHEGER_MENU = menu;
    Elo.menu = menu;
    applyInfo(menu.info);
    waiting.splice(0).forEach(function (fn) {
      try { fn(menu); } catch (error) { if (window.console) console.error(error); }
    });
  }

  function getJson(url) {
    return fetch(url, { cache: "no-store" }).then(function (res) {
      if (res.status === 204 || !res.ok) return null;
      return res.json();
    }).catch(function () { return null; });
  }

  getJson("/api/menu").then(function (data) {
    return usable(data) ? data : getJson("/data/menu.json");
  }).then(finish, function () { finish(null); });

  /* ---------- Swipe gallery ---------- */
  Elo.swipe = function (images, alt, opts) {
    opts = opts || {};
    var shell = doc.createElement("div");
    shell.className = "swipe";
    var track = doc.createElement("div");
    track.className = "swipe-track";
    images.forEach(function (src, i) {
      var img = doc.createElement("img");
      img.src = src;
      img.alt = i === 0 ? (alt || "") : (alt ? alt + " (" + (i + 1) + ")" : "");
      img.decoding = "async";
      img.loading = opts.eager && i === 0 ? "eager" : "lazy";
      img.draggable = false;
      track.appendChild(img);
    });
    shell.appendChild(track);
    if (images.length < 2) return shell;

    var index = 0;
    var dots = doc.createElement("div");
    dots.className = "swipe-dots";
    images.forEach(function (_, i) {
      var dot = doc.createElement("button");
      dot.type = "button";
      dot.setAttribute("aria-label", "Photo " + (i + 1) + " of " + images.length);
      if (i === 0) dot.setAttribute("aria-current", "true");
      dot.addEventListener("click", function (event) {
        event.stopPropagation();
        go(i);
      });
      dots.appendChild(dot);
    });
    shell.appendChild(dots);

    if (opts.arrows !== false) {
      var prev = doc.createElement("button");
      prev.type = "button";
      prev.className = "swipe-arrow prev";
      prev.setAttribute("aria-label", "Previous photo");
      prev.innerHTML = icon("chevron-left");
      var next = doc.createElement("button");
      next.type = "button";
      next.className = "swipe-arrow next";
      next.setAttribute("aria-label", "Next photo");
      next.innerHTML = icon("chevron-right");
      prev.addEventListener("click", function (event) { event.stopPropagation(); go(index - 1); });
      next.addEventListener("click", function (event) { event.stopPropagation(); go(index + 1); });
      shell.appendChild(prev);
      shell.appendChild(next);
    }

    function go(target) {
      index = (target + images.length) % images.length;
      track.style.transform = "translateX(" + (-index * 100) + "%)";
      dots.querySelectorAll("button").forEach(function (dot, i) {
        dot.setAttribute("aria-current", i === index ? "true" : "false");
      });
    }

    var startX = 0;
    var startY = 0;
    var delta = 0;
    var dragging = false;
    var horizontal = null;
    shell.addEventListener("touchstart", function (event) {
      if (!event.touches || event.touches.length !== 1) return;
      dragging = true;
      horizontal = null;
      startX = event.touches[0].clientX;
      startY = event.touches[0].clientY;
      delta = 0;
      track.style.transition = "none";
    }, { passive: true });
    shell.addEventListener("touchmove", function (event) {
      if (!dragging || !event.touches || !event.touches.length) return;
      var dx = event.touches[0].clientX - startX;
      var dy = event.touches[0].clientY - startY;
      if (horizontal === null && (Math.abs(dx) > 6 || Math.abs(dy) > 6)) horizontal = Math.abs(dx) > Math.abs(dy);
      if (!horizontal) return;
      delta = dx;
      var width = shell.clientWidth || 1;
      track.style.transform = "translateX(" + (-index * 100 + (delta / width) * 100) + "%)";
    }, { passive: true });
    shell.addEventListener("touchend", function () {
      if (!dragging) return;
      dragging = false;
      track.style.transition = "";
      if (horizontal && Math.abs(delta) > 40) go(index + (delta < 0 ? 1 : -1));
      else go(index);
      if (horizontal && Math.abs(delta) > 6) shell.dataset.swiped = String(Date.now());
    });
    shell.addEventListener("click", function (event) {
      if (shell.dataset.swiped && Date.now() - Number(shell.dataset.swiped) < 400) {
        event.stopPropagation();
        event.preventDefault();
      }
    }, true);
    return shell;
  };

  /* ---------- Ratings (sent to the Netlify form "food-rating") ---------- */
  var RATE_KEY = "sheger-my-ratings";
  function myRatings() {
    try { return JSON.parse(localStorage.getItem(RATE_KEY) || "{}") || {}; } catch (e) { return {}; }
  }
  function saveRating(id, stars, text) {
    var all = myRatings();
    all[id] = { stars: stars, text: text };
    try { localStorage.setItem(RATE_KEY, JSON.stringify(all)); } catch (e) { /* ignore */ }
  }
  function starText(n) {
    var out = "";
    for (var i = 1; i <= 5; i++) out += i <= n ? "★" : "☆";
    return out;
  }
  Elo.myRating = function (id) { return myRatings()[id] || null; };

  function sendRating(label, stars, text) {
    var form = new URLSearchParams();
    form.set("form-name", "food-rating");
    form.set("dish", label);
    form.set("stars", String(stars));
    form.set("feedback", text);
    form.set("bot-field", "");
    return fetch("/", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form.toString()
    });
  }

  function buildRating(item) {
    var box = doc.createElement("details");
    box.className = "rate";
    var mine = myRatings()[item.id];
    var picked = mine ? mine.stars : 0;
    box.innerHTML =
      "<summary><span>Rate this dish</span><span><span class='mine'>" + (mine ? starText(mine.stars) : "") + "</span> " + icon("chevron-down") + "</span></summary>" +
      "<div class='rate-body'>" +
        "<div class='stars' role='radiogroup' aria-label='Your rating'>" +
          [1, 2, 3, 4, 5].map(function (n) {
            return "<button type='button' role='radio' data-star='" + n + "' aria-checked='" + (n === picked ? "true" : "false") + "' aria-label='" + n + (n === 1 ? " star" : " stars") + "' class='" + (n <= picked ? "on" : "") + "'>★</button>";
          }).join("") +
        "</div>" +
        "<label class='sr-only' for='rate-text-" + esc(item.id) + "'>Your feedback</label>" +
        "<textarea id='rate-text-" + esc(item.id) + "' maxlength='300' placeholder='Tell the kitchen what you thought (optional)'>" + esc(mine && mine.text ? mine.text : "") + "</textarea>" +
        "<button type='button' class='btn btn-outline btn-sm send'>Send rating</button>" +
        "<p class='rate-msg' role='status'></p>" +
      "</div>";
    var stars = box.querySelectorAll(".stars button");
    stars.forEach(function (btn) {
      btn.addEventListener("click", function () {
        picked = Number(btn.getAttribute("data-star"));
        stars.forEach(function (star) {
          var n = Number(star.getAttribute("data-star"));
          star.classList.toggle("on", n <= picked);
          star.setAttribute("aria-checked", n === picked ? "true" : "false");
        });
      });
    });
    box.querySelector(".send").addEventListener("click", function () {
      var msg = box.querySelector(".rate-msg");
      if (!picked) {
        msg.textContent = "Choose a star rating first.";
        return;
      }
      var text = box.querySelector("textarea").value.trim().slice(0, 300);
      var label = item.name + (item.am ? " " + item.am : "");
      saveRating(item.id, picked, text);
      box.querySelector(".mine").textContent = starText(picked);
      msg.textContent = "Thank you — the kitchen has your rating.";
      sendRating(label, picked, text).then(function (res) {
        if (!res.ok) msg.textContent = "Thank you. Your rating is saved on this phone.";
      }).catch(function () {
        msg.textContent = "Thank you. Your rating is saved on this phone.";
      });
    });
    return box;
  }

  /* ---------- Dish sheet ---------- */
  var openSheet = null;

  Elo.closeDish = function () {
    if (openSheet) openSheet();
  };

  /*
   * opts.prices(item, container): optional, fills the price list (the order page adds buttons).
   * opts.actions: [{ label, href, primary, icon, onClick }]
   */
  Elo.openDish = function (item, opts) {
    if (!item) return;
    opts = opts || {};
    if (openSheet) openSheet();

    var sheet = doc.createElement("div");
    sheet.className = "sheet";
    sheet.setAttribute("role", "dialog");
    sheet.setAttribute("aria-modal", "true");
    sheet.setAttribute("aria-labelledby", "sheet-title");

    var backdrop = doc.createElement("div");
    backdrop.className = "sheet-backdrop";
    sheet.appendChild(backdrop);

    var panel = doc.createElement("div");
    panel.className = "sheet-panel";
    sheet.appendChild(panel);

    var close = doc.createElement("button");
    close.type = "button";
    close.className = "icon-btn sheet-close";
    close.setAttribute("aria-label", "Close");
    close.innerHTML = icon("close");
    panel.appendChild(close);

    var media = doc.createElement("div");
    media.className = "sheet-media";
    var images = Elo.images(item);
    if (images.length) media.appendChild(Elo.swipe(images, item.name, { eager: true }));
    else media.innerHTML = "<div class='sheet-blank'>" + icon("plate") + "</div>";
    panel.appendChild(media);

    var info = doc.createElement("div");
    info.className = "sheet-body";
    var cat = Elo.CATS[item.category] || { en: item.category || "", am: "" };
    var note = Elo.note(item);
    info.innerHTML =
      (cat.en ? "<p class='sheet-cat'>" + esc(cat.en) + (cat.am ? " · <span class='am' lang='am'>" + esc(cat.am) + "</span>" : "") + "</p>" : "") +
      "<h2 class='sheet-title' id='sheet-title'>" + esc(item.name) + "</h2>" +
      (item.am ? "<p class='sheet-am am' lang='am'>" + esc(item.am) + "</p>" : "") +
      (note ? "<p class='sheet-note'>" + esc(note) + "</p>" : "");

    var prices = doc.createElement("div");
    prices.className = "sheet-prices";
    if (typeof opts.prices === "function") {
      opts.prices(item, prices);
    } else {
      var rows = item.sizes && item.sizes.length ? item.sizes : [{ name: "Price", price: item.price }];
      prices.innerHTML = rows.map(function (row) {
        return "<div class='price-row'><span class='pr-name'>" + esc(row.name) + "</span><span class='pr-price'>" + esc(row.price) + " ETB</span></div>";
      }).join("");
    }
    info.appendChild(prices);

    if (item.available === false) {
      var off = doc.createElement("p");
      off.className = "sheet-off";
      off.textContent = "This dish is not available right now. Please check back soon.";
      info.appendChild(off);
    }

    var actions = opts.actions || [];
    if (actions.length) {
      var wrap = doc.createElement("div");
      wrap.className = "sheet-actions";
      actions.forEach(function (action) {
        var el = doc.createElement(action.href ? "a" : "button");
        el.className = "btn " + (action.primary ? "btn-primary" : "btn-outline") + " btn-lg btn-block";
        if (action.href) el.href = action.href;
        else el.type = "button";
        el.innerHTML = (action.icon ? icon(action.icon) : "") + esc(action.label);
        if (action.onClick) el.addEventListener("click", function (event) { action.onClick(event, close); });
        wrap.appendChild(el);
      });
      info.appendChild(wrap);
    }

    if (item.id && item.available !== false && opts.rating !== false) info.appendChild(buildRating(item));
    panel.appendChild(info);

    body.appendChild(sheet);
    Elo.lock();
    var release = Elo.trapFocus(sheet, done);
    close.focus({ preventScroll: true });

    function done() {
      if (!sheet.parentNode) return;
      sheet.parentNode.removeChild(sheet);
      Elo.unlock();
      release();
      openSheet = null;
      if (typeof opts.onClose === "function") opts.onClose();
    }
    openSheet = done;
    close.addEventListener("click", done);
    backdrop.addEventListener("click", done);
    return { close: done, panel: panel, prices: prices };
  };
})();
