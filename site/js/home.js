/* Elo Restaurant — homepage: signatures, menu, gallery. */
(function () {
  "use strict";

  var Elo = window.Elo;
  var doc = document;
  var esc = Elo.esc;
  var icon = Elo.icon;
  var fmt = Elo.fmt;

  var SIGNATURES = ["special-kitfo", "shekla", "combo", "yetsom-combo", "kurt", "tibs-firfir", "gas-light", "tegabino"];
  var TABS = [
    { id: "Meats", en: "Meats", am: "ሥጋ" },
    { id: "Dishes", en: "Dishes", am: "ምግቦች" },
    { id: "Fasting", en: "Fasting", am: "የፆም" },
    { id: "Drinks", en: "Drinks", am: "መጠጦች" }
  ];

  var menu = null;
  var activeTab = "Meats";
  var query = "";

  function findDish(id) {
    return (menu.food || []).filter(function (item) { return item.id === id; })[0] || null;
  }

  function orderHref(item) {
    return "order.html#dish-" + encodeURIComponent(item.id || "");
  }

  function openDish(item) {
    Elo.openDish(item, {
      actions: item.available === false ? [] : [
        { label: "Order this dish", href: orderHref(item), primary: true, icon: "bag" }
      ]
    });
  }

  function priceHtml(item) {
    var info = Elo.priceInfo(item);
    if (!info.value) return "";
    return (info.from ? "<small>from</small>" : "") + fmt(info.value) + " ETB";
  }

  /* ---------- Hero signature chip ---------- */
  function paintHeroDish() {
    var chip = doc.getElementById("hero-dish");
    if (!chip) return;
    var item = findDish(chip.getAttribute("data-dish"));
    if (!item || item.available === false) {
      item = (menu.food || []).filter(function (row) { return row.feature && row.available !== false; })[0];
    }
    if (!item) return;
    var images = Elo.images(item);
    if (images.length) chip.querySelector("img").src = images[0];
    doc.getElementById("hero-dish-name").textContent = item.name;
    var info = Elo.priceInfo(item);
    doc.getElementById("hero-dish-price").textContent = info.value ? (info.from ? "from " : "") + fmt(info.value) + " ETB" : "";
    chip.hidden = false;
    chip.addEventListener("click", function () { openDish(item); });
  }

  /* ---------- Fasting note ---------- */
  function paintFastNote() {
    var note = doc.getElementById("fast-note");
    if (!note) return;
    var fast = Elo.fasting();
    var hasFasting = (menu.food || []).some(function (item) { return item.category === "Fasting" && item.available !== false; });
    if (!fast || !hasFasting) return;
    doc.getElementById("fast-note-text").innerHTML = "<b>" + esc(fast.title) + "</b> · " + esc(fast.text);
    note.hidden = false;
  }

  /* ---------- Signatures ---------- */
  function paintSignatures() {
    var grid = doc.getElementById("sig-grid");
    if (!grid) return;
    var picks = [];
    SIGNATURES.forEach(function (id) {
      var item = findDish(id);
      if (item && item.available !== false && picks.length < 4) picks.push(item);
    });
    if (picks.length < 4) {
      (menu.food || []).forEach(function (item) {
        if (picks.length >= 4 || picks.indexOf(item) !== -1 || item.available === false || !Elo.images(item).length) return;
        picks.push(item);
      });
    }
    grid.innerHTML = "";
    picks.forEach(function (item, i) {
      var images = Elo.images(item);
      var card = doc.createElement("button");
      card.type = "button";
      card.className = "sig-card reveal" + (i ? " reveal-d" + Math.min(i, 3) : "");
      card.setAttribute("aria-label", item.name + ", see photos and prices");
      card.innerHTML =
        "<div class='sig-media'>" +
          (images.length ? "<img src='" + esc(images[0]) + "' alt='' loading='lazy' decoding='async'>" : "") +
          (item.category === "Fasting" ? "<span class='tag tag--fast'>" + icon("leaf") + "Fasting</span>" : "") +
        "</div>" +
        "<div class='sig-body'>" +
          "<h3>" + esc(item.name) + "</h3>" +
          (item.am ? "<span class='am' lang='am'>" + esc(item.am) + "</span>" : "") +
          (Elo.note(item) ? "<p>" + esc(Elo.note(item)) + "</p>" : "") +
          "<div class='sig-foot'><span class='sig-price'>" + priceHtml(item) + "</span><span class='sig-go'>" + icon("arrow-right") + "</span></div>" +
        "</div>";
      card.addEventListener("click", function () { openDish(item); });
      grid.appendChild(card);
    });
    Elo.reveal(grid);
  }

  /* ---------- Menu ---------- */
  function foodRow(item) {
    var images = Elo.images(item);
    var off = item.available === false;
    var note = Elo.note(item);
    var thumb = images.length
      ? "<img class='mrow-thumb' src='" + esc(images[0]) + "' alt='' loading='lazy' decoding='async' width='64' height='64'>"
      : "<span class='mrow-thumb mrow-thumb--blank'>" + icon("plate") + "</span>";
    var sizes = "";
    if (item.sizes && item.sizes.length > 1) {
      sizes = "<span class='msizes'>" + item.sizes.map(function (size) {
        return "<span class='mchip'>" + esc(size.name) + " <b>" + esc(size.price) + "</b></span>";
      }).join("") + "</span>";
    }
    return "<button type='button' class='mrow" + (off ? " is-off" : "") + "' data-id='" + esc(item.id) + "'>" +
      thumb +
      "<span class='mrow-main'>" +
        "<span class='mrow-name'>" + esc(item.name) + (item.am ? "<span class='am' lang='am'>" + esc(item.am) + "</span>" : "") + (off ? "<span class='tag tag--off'>Unavailable</span>" : "") + "</span>" +
        (note ? "<span class='mrow-note'>" + esc(note) + "</span>" : "") +
        sizes +
      "</span>" +
      "<span class='mrow-price'>" + (item.sizes && item.sizes.length > 1 ? "" : priceHtml(item)) + "</span>" +
    "</button>";
  }

  function drinkCard(item) {
    var rows = item.sizes || item.rows || [];
    var cat = Elo.CATS[item.category] || { en: item.category };
    return "<article class='mdrink" + (item.available === false ? " is-off" : "") + "'>" +
      "<h3>" + esc(item.name) + "<small>" + esc(cat.en || "") + "</small></h3>" +
      rows.map(function (row) {
        return "<div class='prow'><span>" + esc(row.name) + "</span><i aria-hidden='true'></i><b>" + esc(row.price) + "</b></div>";
      }).join("") +
    "</article>";
  }

  function itemsFor(tab) {
    if (tab === "Drinks") return menu.drinks || [];
    return (menu.food || []).filter(function (item) { return item.category === tab; });
  }

  function paintTabs() {
    var bar = doc.getElementById("menu-tabs");
    bar.innerHTML = "";
    TABS.forEach(function (tab) {
      var count = itemsFor(tab.id).length;
      if (!count) return;
      var btn = doc.createElement("button");
      btn.type = "button";
      btn.className = "tab";
      btn.id = "tab-" + tab.id.toLowerCase();
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-controls", "menu-panels");
      btn.setAttribute("aria-selected", !query && tab.id === activeTab ? "true" : "false");
      btn.tabIndex = !query && tab.id === activeTab ? 0 : -1;
      btn.innerHTML = esc(tab.en) + " <span class='am' lang='am'>" + esc(tab.am) + "</span><span class='count'>" + count + "</span>";
      btn.addEventListener("click", function () { selectTab(tab.id, true); });
      bar.appendChild(btn);
    });
  }

  function selectTab(id, focus) {
    activeTab = id;
    if (query) {
      query = "";
      var input = doc.getElementById("menu-q");
      if (input) input.value = "";
      doc.getElementById("menu-q-clear").hidden = true;
    }
    paintTabs();
    paintPanel();
    if (focus) {
      var btn = doc.getElementById("tab-" + id.toLowerCase());
      if (btn) btn.focus({ preventScroll: true });
    }
  }

  function bindTabKeys() {
    var bar = doc.getElementById("menu-tabs");
    bar.addEventListener("keydown", function (event) {
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      var ids = Array.prototype.map.call(bar.querySelectorAll(".tab"), function (b) { return b.id.replace("tab-", ""); });
      var current = ids.indexOf(activeTab.toLowerCase());
      var next = (current + (event.key === "ArrowRight" ? 1 : -1) + ids.length) % ids.length;
      var tab = TABS.filter(function (t) { return t.id.toLowerCase() === ids[next]; })[0];
      if (tab) selectTab(tab.id, true);
      event.preventDefault();
    });
  }

  function groupHtml(title, am, items, isDrinks) {
    if (!items.length) return "";
    if (isDrinks) {
      return "<div class='mgroup'><h3 class='mgroup-title'>" + esc(title) + (am ? "<span class='am' lang='am'>" + esc(am) + "</span>" : "") + "</h3><div class='mdrinks'>" + items.map(drinkCard).join("") + "</div></div>";
    }
    return "<div class='mlist'><h3 class='mgroup-title'>" + esc(title) + (am ? "<span class='am' lang='am'>" + esc(am) + "</span>" : "") + "</h3>" + items.map(foodRow).join("") + "</div>";
  }

  function paintPanel() {
    var panels = doc.getElementById("menu-panels");
    var note = doc.getElementById("menu-note");
    var html = "";
    if (query) {
      var q = Elo.norm(query);
      var hits = 0;
      ["Meats", "Dishes", "Fasting"].forEach(function (catId) {
        var cat = Elo.CATS[catId];
        var items = itemsFor(catId).filter(function (item) { return Elo.matches(q, Elo.searchText(item)); });
        hits += items.length;
        html += groupHtml(cat.en, cat.am, items, false);
      });
      var drinks = (menu.drinks || []).filter(function (item) { return Elo.matches(q, Elo.searchText(item)); });
      hits += drinks.length;
      html += groupHtml("Drinks", "መጠጦች", drinks, true);
      note.hidden = false;
      note.textContent = hits ? hits + (hits === 1 ? " match" : " matches") + " for “" + query.trim() + "”" : "";
      if (!hits) {
        note.hidden = true;
        html = "<div class='menu-empty'><b>Nothing matches “" + esc(query.trim()) + "”.</b>Try another word, like kitfo, shiro or beer — or browse the tabs above.</div>";
      }
    } else {
      note.hidden = true;
      if (activeTab === "Drinks") {
        var spirits = (menu.drinks || []).filter(function (d) { return d.category === "Spirits"; });
        var soft = (menu.drinks || []).filter(function (d) { return d.category !== "Spirits"; });
        html = "<div class='mdrinks'>" + spirits.concat(soft).map(drinkCard).join("") + "</div>";
      } else {
        var items = itemsFor(activeTab);
        html = "<div class='mlist'>" + items.map(foodRow).join("") + "</div>";
      }
    }
    panels.setAttribute("role", "tabpanel");
    panels.setAttribute("aria-labelledby", "tab-" + activeTab.toLowerCase());
    panels.innerHTML = html;
  }

  function bindMenu() {
    var panels = doc.getElementById("menu-panels");
    panels.addEventListener("click", function (event) {
      var row = event.target.closest(".mrow");
      if (!row) return;
      var item = findDish(row.getAttribute("data-id"));
      if (item) openDish(item);
    });

    var input = doc.getElementById("menu-q");
    var clear = doc.getElementById("menu-q-clear");
    var timer = null;
    input.addEventListener("input", function () {
      clearTimeout(timer);
      timer = setTimeout(function () {
        query = input.value;
        clear.hidden = !query;
        paintTabs();
        paintPanel();
      }, 120);
    });
    input.addEventListener("keydown", function (event) {
      if (event.key === "Enter") {
        event.preventDefault();
        input.blur();
      }
    });
    clear.addEventListener("click", function () {
      input.value = "";
      query = "";
      clear.hidden = true;
      paintTabs();
      paintPanel();
      input.focus();
    });

    doc.querySelectorAll("[data-open-tab]").forEach(function (link) {
      link.addEventListener("click", function () {
        var id = link.getAttribute("data-open-tab");
        var tab = TABS.filter(function (t) { return t.id.toLowerCase() === id; })[0];
        if (tab) selectTab(tab.id, false);
      });
    });
    bindTabKeys();
  }

  /* ---------- Gallery ---------- */
  var galleryItems = [];
  var galleryFilter = "all";

  function resolveSrc(item) {
    var src = item && item.src ? String(item.src) : "";
    var api = src.match(/\/api\/home-media\?id=([a-z0-9-]+)/i);
    var file = src.match(/^home-media\/([a-z0-9-]+)\.(jpg|jpeg|png|mp4|webm)$/i);
    var id = (api && api[1]) || (file && file[1]) || "";
    if (!id) return src;
    if (item.type === "video") {
      if (file && /^(mp4|webm)$/i.test(file[2])) return "home-media/" + id + "." + file[2].toLowerCase();
      return "home-media/" + id + ".mp4";
    }
    return "/api/home-media?id=" + id;
  }

  function thumbKey(src) { return "sheger-vthumb:" + src; }

  function videoThumb(img, src) {
    var cached = "";
    try { cached = sessionStorage.getItem(thumbKey(src)) || ""; } catch (e) { cached = ""; }
    if (cached) {
      img.src = cached;
      return;
    }
    var poster = String(src).replace(/\.(mp4|webm)$/i, ".jpg");
    img.onerror = function () {
      img.onerror = null;
      captureFrame(img, src);
    };
    img.onload = function () {
      if (img.naturalWidth > 0 && img.src.indexOf("data:") !== 0) {
        try { sessionStorage.setItem(thumbKey(src), poster); } catch (e) { /* ignore */ }
      }
    };
    img.src = poster;
  }

  function captureFrame(img, src) {
    var video = doc.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.setAttribute("muted", "");
    video.setAttribute("playsinline", "");
    video.preload = "auto";
    video.src = src;
    video.style.cssText = "position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;pointer-events:none";
    doc.body.appendChild(video);
    var done = false;
    function finish(url) {
      if (done) return;
      done = true;
      if (url) {
        img.src = url;
        try { if (url.length < 450000) sessionStorage.setItem(thumbKey(src), url); } catch (e) { /* ignore */ }
      }
      video.pause();
      video.removeAttribute("src");
      try { video.load(); } catch (e) { /* ignore */ }
      if (video.parentNode) video.parentNode.removeChild(video);
    }
    function snap() {
      if (!video.videoWidth) return;
      var canvas = doc.createElement("canvas");
      var scale = Math.min(1, 480 / Math.max(video.videoWidth, video.videoHeight));
      canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
      canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
      try {
        canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
        finish(canvas.toDataURL("image/jpeg", 0.72));
      } catch (e) {
        finish("");
      }
    }
    video.addEventListener("loadeddata", function () {
      try {
        var t = video.duration && isFinite(video.duration) ? Math.min(1, Math.max(0.15, video.duration * 0.08)) : 0.35;
        video.currentTime = t;
      } catch (e) {
        snap();
      }
    });
    video.addEventListener("seeked", snap);
    video.addEventListener("error", function () { finish(""); });
    setTimeout(function () { finish(""); }, 8000);
  }

  function visibleGallery() {
    return galleryItems.filter(function (item) {
      return galleryFilter === "all" || galleryFilter === (item.type === "video" ? "video" : "photo");
    });
  }

  function paintGallery() {
    var grid = doc.getElementById("gal-grid");
    var filters = doc.getElementById("gal-filters");
    var fallback = doc.getElementById("gal-fallback");
    var empty = doc.getElementById("gal-empty");
    if (!grid) return;
    galleryItems = ((menu.home && menu.home.media) || []).filter(function (item) { return item && item.src; });
    if (!galleryItems.length) {
      grid.hidden = true;
      filters.hidden = true;
      fallback.hidden = false;
      return;
    }
    var hasVideo = galleryItems.some(function (item) { return item.type === "video"; });
    var hasPhoto = galleryItems.some(function (item) { return item.type !== "video"; });
    filters.hidden = !(hasVideo && hasPhoto);
    grid.innerHTML = "";
    var list = visibleGallery();
    list.forEach(function (item, index) {
      var video = item.type === "video";
      var src = resolveSrc(item);
      var tile = doc.createElement("button");
      tile.type = "button";
      tile.className = "gal-item reveal" + (index % 4 ? " reveal-d" + (index % 4) : "");
      tile.setAttribute("aria-label", (video ? "Play video" : "Open photo") + (item.caption ? ": " + item.caption : ""));
      var img = doc.createElement("img");
      img.alt = "";
      img.loading = "lazy";
      img.decoding = "async";
      if (video) videoThumb(img, src);
      else img.src = src;
      tile.appendChild(img);
      tile.insertAdjacentHTML("beforeend",
        (video ? "<span class='gal-play'>" + icon("play") + "</span>" : "") +
        (item.caption ? "<span class='gal-cap'>" + esc(item.caption) + "</span>" : ""));
      tile.addEventListener("click", function () { openLightbox(index); });
      grid.appendChild(tile);
    });
    empty.hidden = list.length > 0;
    Elo.reveal(grid);
  }

  function bindGalleryFilters() {
    doc.querySelectorAll("#gal-filters [data-filter]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        galleryFilter = btn.getAttribute("data-filter");
        doc.querySelectorAll("#gal-filters [data-filter]").forEach(function (other) {
          other.setAttribute("aria-pressed", other === btn ? "true" : "false");
        });
        paintGallery();
      });
    });
  }

  /* ---------- Lightbox ---------- */
  function openLightbox(start) {
    var list = visibleGallery();
    if (!list.length) return;
    var index = start;
    var box = doc.createElement("div");
    box.className = "lightbox";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    box.setAttribute("aria-label", "Gallery");
    box.innerHTML =
      "<div class='lb-top'><span class='lb-count'></span><button type='button' class='icon-btn lb-close' aria-label='Close'>" + icon("close") + "</button></div>" +
      "<div class='lb-stage'></div>" +
      "<p class='lb-cap'></p>";
    var stage = box.querySelector(".lb-stage");
    if (list.length > 1) {
      stage.insertAdjacentHTML("beforeend",
        "<button type='button' class='lb-nav lb-prev' aria-label='Previous'>" + icon("chevron-left") + "</button>" +
        "<button type='button' class='lb-nav lb-next' aria-label='Next'>" + icon("chevron-right") + "</button>");
    }
    doc.body.appendChild(box);
    Elo.lock();
    var release = Elo.trapFocus(box, close);

    function show(i) {
      index = (i + list.length) % list.length;
      var item = list[index];
      var old = stage.querySelector("img, video");
      if (old) {
        if (old.tagName === "VIDEO") old.pause();
        old.parentNode.removeChild(old);
      }
      var media;
      if (item.type === "video") {
        media = doc.createElement("video");
        media.src = resolveSrc(item);
        media.controls = true;
        media.autoplay = true;
        media.playsInline = true;
        media.setAttribute("playsinline", "");
        media.preload = "auto";
      } else {
        media = doc.createElement("img");
        media.src = resolveSrc(item);
        media.alt = item.caption || "Elo Restaurant";
      }
      stage.insertBefore(media, stage.firstChild);
      if (media.tagName === "VIDEO" && media.play) media.play().catch(function () { /* user can press play */ });
      box.querySelector(".lb-count").textContent = (index + 1) + " / " + list.length;
      box.querySelector(".lb-cap").textContent = item.caption || "";
    }

    function close() {
      var media = stage.querySelector("video");
      if (media) media.pause();
      doc.removeEventListener("keydown", onKey);
      if (box.parentNode) box.parentNode.removeChild(box);
      Elo.unlock();
      release();
    }
    function onKey(event) {
      if (event.key === "ArrowRight") show(index + 1);
      if (event.key === "ArrowLeft") show(index - 1);
    }
    doc.addEventListener("keydown", onKey);
    box.querySelector(".lb-close").addEventListener("click", close);
    var prev = box.querySelector(".lb-prev");
    var next = box.querySelector(".lb-next");
    if (prev) prev.addEventListener("click", function () { show(index - 1); });
    if (next) next.addEventListener("click", function () { show(index + 1); });
    stage.addEventListener("click", function (event) { if (event.target === stage) close(); });

    var startX = 0;
    var startY = 0;
    stage.addEventListener("touchstart", function (event) {
      if (!event.touches || event.touches.length !== 1) return;
      startX = event.touches[0].clientX;
      startY = event.touches[0].clientY;
    }, { passive: true });
    stage.addEventListener("touchend", function (event) {
      var touch = event.changedTouches && event.changedTouches[0];
      if (!touch || list.length < 2) return;
      var dx = touch.clientX - startX;
      var dy = touch.clientY - startY;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) show(index + (dx < 0 ? 1 : -1));
    });

    show(index);
    box.querySelector(".lb-close").focus({ preventScroll: true });
  }

  /* ---------- Boot ---------- */
  Elo.onMenu(function (data) {
    menu = data;
    var firstTab = TABS.filter(function (tab) { return itemsFor(tab.id).length; })[0];
    if (firstTab) activeTab = firstTab.id;
    paintHeroDish();
    paintFastNote();
    paintSignatures();
    paintTabs();
    paintPanel();
    bindMenu();
    bindGalleryFilters();
    paintGallery();
  });
})();
