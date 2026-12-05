/* Elo Restaurant — online ordering: menu cards, basket, checkout and order tracking. */
(function () {
  "use strict";

  var Elo = window.Elo;
  var doc = document;
  var esc = Elo.esc;
  var fmt = Elo.fmt;
  var money = Elo.money;
  var icon = Elo.icon;
  var norm = Elo.norm;

  var CART_KEY = "sheger-cart";
  var LAST_KEY = "elo-last-order";
  var CUSTOMER_KEY = "elo-customer";
  var TELEBIRR = "0909051024";
  var FOOD_CATS = [["Meats", "meats"], ["Dishes", "dishes"], ["Fasting", "fasting"]];
  var DRINK_CATS = [["Spirits", "spirits"], ["Soft drinks", "soft"]];

  var menu = null;
  var META = {};
  var tab = "food";
  var locationFix = null;
  var locationMsg = "";
  var pollTimer = null;
  var trackState = { status: null, error: "" };
  var releaseDrawer = null;
  var releaseThanks = null;

  function $(id) { return doc.getElementById(id); }
  var form = $("delivery-form");
  var header = $("site-header");
  var toolbar = $("toolbar");

  function field(name) { return form.querySelector('[name="' + name + '"]'); }

  function read(key, fallback) {
    try {
      var value = JSON.parse(localStorage.getItem(key) || "null");
      return value == null ? fallback : value;
    } catch (e) {
      return fallback;
    }
  }
  function store(key, value) {
    try {
      if (value == null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(value));
    } catch (e) { /* storage full or private mode */ }
  }

  function stickyOffset() {
    return (header ? header.offsetHeight : 70) + (toolbar ? toolbar.offsetHeight : 0);
  }
  function scrollToEl(el, extra) {
    if (!el) return;
    var y = el.getBoundingClientRect().top + window.pageYOffset - stickyOffset() - (extra || 12);
    window.scrollTo({ top: Math.max(0, y), behavior: Elo.reduceMotion ? "auto" : "smooth" });
  }
  function plural(n, word) { return n + " " + word + (n === 1 ? "" : "s"); }

  /* ---------- Basket ---------- */
  function loadCart() {
    var rows = read(CART_KEY, []);
    if (!Array.isArray(rows)) return [];
    return rows.filter(function (row) { return row && row.key && Number(row.qty) > 0; }).map(function (row) {
      return { key: String(row.key), name: String(row.name || ""), size: String(row.size || ""), price: money(row.price), qty: Math.min(99, Math.round(Number(row.qty))) };
    });
  }
  function saveCart(rows) {
    store(CART_KEY, rows);
    paintCart();
  }
  function qtyMap() {
    var map = {};
    loadCart().forEach(function (row) { map[row.key] = row.qty; });
    return map;
  }
  function qtyOf(key) { return qtyMap()[key] || 0; }

  function setQty(key, qty) {
    qty = Math.max(0, Math.min(99, qty));
    var found = false;
    var rows = loadCart().map(function (row) {
      if (row.key !== key) return row;
      found = true;
      row.qty = qty;
      return row;
    }).filter(function (row) { return row.qty > 0; });
    if (!found && qty > 0 && META[key]) {
      var meta = META[key];
      rows.push({ key: meta.key, name: meta.name, size: meta.size || "", price: money(meta.price), qty: qty });
    }
    saveCart(rows);
  }

  function add(key) {
    var meta = META[key];
    if (!meta || meta.available === false) return;
    setQty(key, qtyOf(key) + 1);
    Elo.toast(meta.name + (meta.size ? " · " + meta.size : "") + " added");
    var btn = $("cart-open");
    if (btn) {
      btn.classList.remove("bump");
      void btn.offsetWidth;
      btn.classList.add("bump");
    }
  }

  /* Bring prices and names in the basket up to date with the current menu. */
  function reconcileCart() {
    var rows = loadCart();
    if (!rows.length) return;
    var changed = false;
    var dropped = 0;
    var next = rows.filter(function (row) {
      var meta = META[row.key];
      if (!meta || meta.available === false) {
        dropped += 1;
        changed = true;
        return false;
      }
      var price = money(meta.price);
      if (price && price !== row.price) { row.price = price; changed = true; }
      if (meta.name && meta.name !== row.name) { row.name = meta.name; changed = true; }
      return true;
    });
    if (changed) saveCart(next);
    if (dropped) {
      Elo.toast(dropped === 1 ? "One item is no longer available and was removed" : dropped + " items are no longer available and were removed");
    }
  }

  function controlHtml(qty, label) {
    if (!qty) {
      return "<button type='button' class='add-btn' data-act='add' aria-label='Add " + esc(label) + "'>" + icon("plus") + "Add</button>";
    }
    return "<span class='stepper'>" +
      "<button type='button' data-act='dec' aria-label='One less " + esc(label) + "'>" + icon("minus") + "</button>" +
      "<output aria-live='polite'>" + qty + "</output>" +
      "<button type='button' data-act='inc' aria-label='One more " + esc(label) + "'>" + icon("plus") + "</button>" +
    "</span>";
  }

  function fillControls(scope, map) {
    map = map || qtyMap();
    scope.querySelectorAll(".buy[data-key]").forEach(function (el) {
      var key = el.getAttribute("data-key");
      var meta = META[key];
      if (!meta) return;
      var qty = map[key] || 0;
      if (el.getAttribute("data-qty") === String(qty)) return;
      el.setAttribute("data-qty", String(qty));
      el.innerHTML = controlHtml(qty, meta.name + (meta.size ? " " + meta.size : ""));
    });
  }

  function lineHtml(row) {
    return "<div class='cart-line' data-key='" + esc(row.key) + "'>" +
      "<div><strong>" + esc(row.name) + "</strong>" + (row.size ? "<span class='cl-size'>" + esc(row.size) + "</span>" : "") + "</div>" +
      "<span class='cl-price'>" + fmt(row.price * row.qty) + " ETB</span>" +
      "<div class='cl-ctrl'>" +
        "<span class='stepper stepper--soft'>" +
          "<button type='button' data-act='dec' aria-label='One less " + esc(row.name) + "'>" + icon("minus") + "</button>" +
          "<output>" + row.qty + "</output>" +
          "<button type='button' data-act='inc' aria-label='One more " + esc(row.name) + "'>" + icon("plus") + "</button>" +
        "</span>" +
        "<button type='button' class='cl-remove' data-act='remove'>Remove</button>" +
      "</div>" +
    "</div>";
  }

  function totalsHtml(food, fee) {
    return "<div><span>Food &amp; drinks</span><strong>" + fmt(food) + " ETB</strong></div>" +
      "<div><span>Delivery</span><strong>" + fmt(fee) + " ETB</strong></div>" +
      "<div class='grand'><span>Total</span><strong>" + fmt(food + fee) + " ETB</strong></div>";
  }

  function emptyHtml() {
    return "<div class='cart-empty'>" + icon("bag") + "<b>Your basket is empty</b><span>Tap “Add” on any dish to start your order.</span></div>";
  }

  function paintCart() {
    var rows = loadCart();
    var count = rows.reduce(function (sum, row) { return sum + row.qty; }, 0);
    var food = rows.reduce(function (sum, row) { return sum + row.price * row.qty; }, 0);
    var fee = Elo.fee || 100;
    var lines = rows.map(lineHtml).join("");

    $("cart-count").textContent = String(count);
    $("cart-open").setAttribute("aria-label", "Open your order, " + plural(count, "item"));

    $("panel-count").textContent = plural(count, "item");
    $("panel-lines").innerHTML = rows.length ? lines : emptyHtml();
    $("panel-totals").innerHTML = rows.length ? totalsHtml(food, fee) : "";
    $("panel-checkout").disabled = !rows.length;

    var bar = $("cart-bar");
    bar.hidden = !rows.length;
    $("bar-count").textContent = plural(count, "item");
    $("bar-total").textContent = fmt(food + fee) + " ETB";

    $("order-lines").innerHTML = rows.length ? lines : "<div class='cart-empty'>" + icon("bag") + "<b>Your basket is empty</b><span>Close this panel and add a dish to continue.</span></div>";
    $("order-totals").innerHTML = rows.length ? totalsHtml(food, fee) : "";
    $("place-order").disabled = !rows.length;

    fillControls(doc);
  }

  function byKey(scope, selector, key) {
    var list = scope.querySelectorAll(selector);
    for (var i = 0; i < list.length; i++) {
      if (list[i].getAttribute("data-key") === key) return list[i];
    }
    return null;
  }

  doc.addEventListener("click", function (event) {
    var btn = event.target.closest("[data-act]");
    if (!btn) return;
    var holder = btn.closest("[data-key]");
    if (!holder) return;
    event.preventDefault();
    var key = holder.getAttribute("data-key");
    var act = btn.getAttribute("data-act");
    var isLine = holder.classList.contains("cart-line");
    var container = isLine ? holder.parentNode : null;

    if (act === "add") add(key);
    else if (act === "inc") setQty(key, qtyOf(key) + 1);
    else if (act === "dec") setQty(key, qtyOf(key) - 1);
    else if (act === "remove") setQty(key, 0);

    var target = null;
    if (isLine && container) {
      var line = byKey(container, ".cart-line", key);
      target = line ? line.querySelector("[data-act='" + act + "']") : null;
      if (!target) target = container.querySelector("[data-act]") || null;
    } else if (doc.contains(holder)) {
      target = holder.querySelector("[data-act='" + (act === "add" ? "inc" : act) + "']") || holder.querySelector("[data-act]");
    }
    if (target) target.focus({ preventScroll: true });
  });

  /* ---------- Catalogue ---------- */
  function findFood(id) {
    return ((menu && menu.food) || []).filter(function (item) { return item.id === id; })[0] || null;
  }

  function foodCard(item) {
    var off = item.available === false;
    var images = Elo.images(item);
    var note = Elo.note(item);
    var rows;
    if (item.sizes && item.sizes.length) {
      rows = item.sizes.map(function (size) {
        var key = item.id + "::" + size.name;
        META[key] = { key: key, name: item.name, size: size.name, price: size.price, available: !off };
        return "<div class='buy-row'><span class='br-name'>" + esc(size.name) + "</span><span class='br-price'>" + esc(size.price) + " ETB</span>" +
          (off ? "" : "<span class='buy' data-key='" + esc(key) + "'></span>") + "</div>";
      }).join("");
    } else {
      META[item.id] = { key: item.id, name: item.name, size: "", price: item.price, available: !off };
      rows = "<div class='buy-row is-single'><span class='br-price'>" + esc(item.price) + " ETB</span>" +
        (off ? "" : "<span class='buy' data-key='" + esc(item.id) + "'></span>") + "</div>";
    }
    var tag = off
      ? "<span class='tag tag--off'>Unavailable</span>"
      : (item.category === "Fasting" ? "<span class='tag tag--fast'>" + icon("leaf") + "Fasting</span>" : "");
    return "<article class='pcard" + (off ? " is-off" : "") + "' id='dish-" + esc(item.id) + "' data-id='" + esc(item.id) + "' data-q='" + esc(Elo.searchText(item)) + "'>" +
      "<div class='pcard-media' data-id='" + esc(item.id) + "'>" +
        (images.length ? "" : "<div class='pcard-blank'>" + icon("plate") + "</div>") +
        tag +
        (images.length ? "<span class='zoom' aria-hidden='true'>" + icon("expand") + "</span>" : "") +
      "</div>" +
      "<div class='pcard-body'>" +
        "<h3 class='pcard-name'><button type='button' class='pcard-open' data-open='" + esc(item.id) + "'>" + esc(item.name) + "</button></h3>" +
        (item.am ? "<p class='pcard-am am' lang='am'>" + esc(item.am) + "</p>" : "") +
        (note ? "<p class='pcard-note'>" + esc(note) + "</p>" : "") +
        "<div class='pcard-buy'>" + rows + (off ? "<p class='off-note'>Not available right now</p>" : "") + "</div>" +
      "</div>" +
    "</article>";
  }

  function drinkCard(item) {
    var off = item.available === false;
    var list = item.sizes || item.rows || [];
    return "<article class='pcard pcard--drink" + (off ? " is-off" : "") + "' data-q='" + esc(Elo.searchText(item)) + "' data-name='" + esc(norm(item.name)) + "'>" +
      "<div class='pcard-body'>" +
        "<h3 class='pcard-name'>" + esc(item.name) + "</h3>" +
        "<div class='pcard-buy'>" +
          list.map(function (row) {
            var key = "drink::" + item.name + "::" + row.name;
            META[key] = { key: key, name: item.name, size: row.name, price: row.price, available: !off };
            return "<div class='buy-row' data-q='" + esc(norm([item.name, row.name, row.price].join(" "))) + "'><span class='br-name'>" + esc(row.name) + "</span><span class='br-price'>" + esc(row.price) + " ETB</span>" +
              (off ? "" : "<span class='buy' data-key='" + esc(key) + "'></span>") + "</div>";
          }).join("") +
        "</div>" +
      "</div>" +
    "</article>";
  }

  function sectionHtml(catId, slug, title, am, count, cards, word) {
    return "<section class='cat-section' id='cat-" + slug + "' data-cat='" + slug + "'>" +
      "<h2 class='cat-title'>" + esc(title) + (am ? " <span class='am' lang='am'>" + esc(am) + "</span>" : "") + "<small>" + plural(count, word) + "</small></h2>" +
      "<div class='pgrid'>" + cards + "</div>" +
    "</section>";
  }

  function renderFood() {
    var html = "";
    FOOD_CATS.forEach(function (pair) {
      var items = (menu.food || []).filter(function (item) { return item.category === pair[0]; });
      if (!items.length) return;
      var cat = Elo.CATS[pair[0]];
      html += sectionHtml(pair[0], pair[1], cat.en, cat.am, items.length, items.map(foodCard).join(""), "dish");
    });
    var root = $("food");
    root.innerHTML = html || "<div class='menu-empty'><b>The menu is being updated.</b>Please call us to order.</div>";
    var eager = 4;
    root.querySelectorAll(".pcard-media[data-id]").forEach(function (box) {
      var item = findFood(box.getAttribute("data-id"));
      var images = Elo.images(item);
      if (!images.length) return;
      box.insertBefore(Elo.swipe(images, item.name, { eager: eager-- > 0 }), box.firstChild);
    });
  }

  function renderDrinks() {
    var html = "";
    DRINK_CATS.forEach(function (pair) {
      var items = (menu.drinks || []).filter(function (item) {
        return pair[0] === "Spirits" ? item.category === "Spirits" : item.category !== "Spirits";
      });
      if (!items.length) return;
      var cat = Elo.CATS[pair[0]];
      html += sectionHtml(pair[0], pair[1], cat.en, cat.am, items.length, items.map(drinkCard).join(""), "drink");
    });
    $("drinks").innerHTML = html;
  }

  /* ---------- Tabs, categories, search ---------- */
  function showTab(which, scroll) {
    tab = which === "drinks" ? "drinks" : "food";
    ["food", "drinks"].forEach(function (id) {
      var btn = $("tab-" + id);
      var on = id === tab;
      btn.setAttribute("aria-selected", on ? "true" : "false");
      btn.tabIndex = on ? 0 : -1;
      $(id).hidden = !on;
    });
    paintCats();
    if (scroll) scrollToEl($("catalog"), 4);
  }

  function paintCats() {
    var bar = $("cats");
    var list = tab === "drinks" ? DRINK_CATS : FOOD_CATS;
    var html = "";
    list.forEach(function (pair) {
      var section = $("cat-" + pair[1]);
      if (!section || section.hidden) return;
      var cat = Elo.CATS[pair[0]];
      html += "<button type='button' data-cat-go='" + pair[1] + "'>" + esc(cat.en) + "</button>";
    });
    bar.innerHTML = html;
    bar.hidden = !!norm($("q").value) || !html;
    spy();
  }

  $("cats").addEventListener("click", function (event) {
    var btn = event.target.closest("[data-cat-go]");
    if (!btn) return;
    scrollToEl($("cat-" + btn.getAttribute("data-cat-go")), 8);
  });

  function spy() {
    var bar = $("cats");
    var buttons = bar.querySelectorAll("[data-cat-go]");
    if (!buttons.length) return;
    var line = stickyOffset() + 40;
    var current = buttons[0].getAttribute("data-cat-go");
    buttons.forEach(function (btn) {
      var section = $("cat-" + btn.getAttribute("data-cat-go"));
      if (section && section.getBoundingClientRect().top <= line) current = btn.getAttribute("data-cat-go");
    });
    buttons.forEach(function (btn) {
      if (btn.getAttribute("data-cat-go") === current) btn.setAttribute("aria-current", "true");
      else btn.removeAttribute("aria-current");
    });
  }
  var spyTick = false;
  window.addEventListener("scroll", function () {
    if (spyTick) return;
    spyTick = true;
    window.requestAnimationFrame(function () {
      spyTick = false;
      spy();
    });
  }, { passive: true });

  ["food", "drinks"].forEach(function (id) {
    $("tab-" + id).addEventListener("click", function () {
      showTab(id, false);
      if (norm($("q").value)) applySearch(false);
    });
  });
  $("tab-food").parentNode.addEventListener("keydown", function (event) {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    var next = tab === "food" ? "drinks" : "food";
    showTab(next, false);
    $("tab-" + next).focus();
  });

  function applySearch(autoSwitch) {
    var input = $("q");
    var q = norm(input.value);
    $("clear-search").hidden = !q;
    var foodHits = 0;
    var drinkHits = 0;

    doc.querySelectorAll("#food .pcard").forEach(function (card) {
      var on = Elo.matches(q, card.getAttribute("data-q") || "");
      card.hidden = !!q && !on;
      if (q && on) foodHits += 1;
    });
    doc.querySelectorAll("#drinks .pcard").forEach(function (card) {
      var nameHit = Elo.matches(q, card.getAttribute("data-name") || "");
      var shown = 0;
      card.querySelectorAll(".buy-row[data-q]").forEach(function (row) {
        var on = !q || nameHit || Elo.matches(q, row.getAttribute("data-q") || "");
        row.hidden = !on;
        if (on) shown += 1;
      });
      card.hidden = !!q && shown === 0;
      if (q && shown) drinkHits += shown;
    });
    doc.querySelectorAll(".cat-section").forEach(function (section) {
      section.hidden = !!q && !section.querySelector(".pcard:not([hidden])");
    });

    doc.body.classList.toggle("is-searching", !!q);
    var status = $("search-status");
    status.innerHTML = "";
    status.hidden = !q;
    if (q && autoSwitch !== false) {
      if (tab === "food" && !foodHits && drinkHits) showTab("drinks", false);
      else if (tab === "drinks" && !drinkHits && foodHits) showTab("food", false);
    }
    if (q) {
      var here = tab === "drinks" ? drinkHits : foodHits;
      var other = tab === "drinks" ? foodHits : drinkHits;
      if (!foodHits && !drinkHits) {
        status.textContent = "Nothing matches “" + input.value.trim() + "”. Try another word, like kitfo, shiro or beer.";
      } else {
        status.appendChild(doc.createTextNode(here + (here === 1 ? " match" : " matches") + " in " + (tab === "drinks" ? "drinks" : "food")));
        if (other) {
          var jump = doc.createElement("button");
          jump.type = "button";
          jump.textContent = "See " + other + " in " + (tab === "drinks" ? "food" : "drinks");
          jump.addEventListener("click", function () {
            showTab(tab === "drinks" ? "food" : "drinks", true);
            applySearch(false);
          });
          status.appendChild(jump);
        }
      }
    }
    paintCats();
  }

  var searchTimer = null;
  $("q").addEventListener("input", function () {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(function () { applySearch(true); }, 120);
  });
  $("menu-search").addEventListener("submit", function (event) {
    event.preventDefault();
    applySearch(true);
    $("q").blur();
    var hit = doc.querySelector("#" + tab + " .pcard:not([hidden])");
    if (hit) scrollToEl(hit, 12);
  });
  $("clear-search").addEventListener("click", function () {
    $("q").value = "";
    applySearch(false);
    $("q").focus();
  });

  /* ---------- Dish sheet ---------- */
  function openSheet(item) {
    Elo.openDish(item, {
      prices: function (dish, container) {
        var rows = dish.sizes && dish.sizes.length
          ? dish.sizes.map(function (size) { return { key: dish.id + "::" + size.name, name: size.name, price: size.price }; })
          : [{ key: dish.id, name: "Price", price: dish.price }];
        container.innerHTML = rows.map(function (row) {
          return "<div class='price-row'><span class='pr-name'>" + esc(row.name) + "</span><span class='pr-price'>" + esc(row.price) + " ETB</span>" +
            (dish.available === false ? "" : "<span class='buy' data-key='" + esc(row.key) + "'></span>") + "</div>";
        }).join("");
        fillControls(container);
      },
      actions: item.available === false ? [] : [{
        label: "Continue to checkout",
        primary: true,
        icon: "bag",
        onClick: function () {
          if (!loadCart().length) {
            Elo.toast("Add this dish first, then continue");
            return;
          }
          Elo.closeDish();
          openCheckout();
        }
      }]
    });
  }

  $("food").addEventListener("click", function (event) {
    if (event.target.closest(".swipe-dots, .swipe-arrow, [data-act]")) return;
    var opener = event.target.closest("[data-open]");
    var media = event.target.closest(".pcard-media");
    var id = opener ? opener.getAttribute("data-open") : (media ? media.getAttribute("data-id") : "");
    if (!id) return;
    var item = findFood(id);
    if (item) openSheet(item);
  });

  /* ---------- Checkout ---------- */
  function openCheckout() {
    if (!loadCart().length) {
      Elo.toast("Your basket is empty — add a dish first");
      return;
    }
    var drawer = $("checkout");
    if (!drawer.hidden) return;
    paintCart();
    prefill();
    paintLocation();
    paintPay();
    $("order-status").textContent = "";
    drawer.hidden = false;
    Elo.lock();
    releaseDrawer = Elo.trapFocus(drawer, closeCheckout);
    $("checkout-close").focus({ preventScroll: true });
    if (!locationFix) askLocation(false);
  }

  function closeCheckout() {
    var drawer = $("checkout");
    if (drawer.hidden) return;
    drawer.hidden = true;
    Elo.unlock();
    if (releaseDrawer) {
      releaseDrawer();
      releaseDrawer = null;
    }
  }

  $("cart-open").addEventListener("click", openCheckout);
  $("cart-bar").addEventListener("click", openCheckout);
  $("panel-checkout").addEventListener("click", openCheckout);
  $("checkout-close").addEventListener("click", closeCheckout);
  $("checkout-backdrop").addEventListener("click", closeCheckout);

  function prefill() {
    var saved = read(CUSTOMER_KEY, null);
    if (!saved) return;
    ["name", "phone", "address"].forEach(function (name) {
      var input = field(name);
      if (saved[name] && !input.value.trim()) input.value = saved[name];
    });
    var city = field("city");
    if (saved.city && (!city.value.trim() || city.value.trim() === "Addis Ababa")) city.value = saved.city;
  }

  form.addEventListener("input", function (event) {
    var wrap = event.target.closest(".field");
    if (!wrap || !wrap.classList.contains("is-bad")) return;
    wrap.classList.remove("is-bad");
    $("order-status").textContent = "";
  });

  /* Location */
  function paintLocation() {
    var box = $("loc-box");
    var label = $("map-label").querySelector("span");
    var link = $("map-link");
    var btnText = $("use-location").querySelector("span");
    if (!locationFix) {
      box.classList.remove("ready");
      label.textContent = locationMsg || "Share your current location so the driver can find you.";
      link.hidden = true;
      btnText.textContent = "Share my location";
      return;
    }
    box.classList.add("ready");
    label.textContent = locationFix.lat != null ? "Location shared — thank you." : "Map link added — thank you.";
    link.hidden = false;
    link.href = locationFix.url;
    btnText.textContent = "Update my location";
  }

  function askLocation(force) {
    if (!navigator.geolocation) {
      locationMsg = "This phone cannot share its location. Paste a Google Maps link instead.";
      $("loc-paste").hidden = false;
      paintLocation();
      return;
    }
    if (locationFix && !force) {
      paintLocation();
      return;
    }
    locationMsg = "Waiting for you to allow location…";
    paintLocation();
    navigator.geolocation.getCurrentPosition(function (pos) {
      var lat = pos.coords.latitude;
      var lng = pos.coords.longitude;
      locationFix = { lat: lat, lng: lng, url: "https://www.google.com/maps?q=" + lat + "," + lng };
      locationMsg = "";
      paintLocation();
    }, function (error) {
      locationMsg = error && error.code === 1
        ? "Location is blocked. Allow location for this site and try again, or paste a Google Maps link."
        : "We couldn't get your location. Check GPS and try again, or paste a Google Maps link.";
      $("loc-paste").hidden = false;
      paintLocation();
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
  }

  $("use-location").addEventListener("click", function () { askLocation(true); });
  $("loc-paste-toggle").addEventListener("click", function () {
    $("loc-paste").hidden = false;
    $("map-paste").focus();
  });
  $("map-paste").addEventListener("input", function () {
    var value = this.value.trim();
    if (/^https?:\/\/\S+$/i.test(value) && value.length <= 300) {
      locationFix = { lat: null, lng: null, url: value };
      locationMsg = "";
    } else if (locationFix && locationFix.lat == null) {
      locationFix = null;
    }
    paintLocation();
  });

  /* Payment */
  function paintPay() {
    var mobile = form.querySelector("input[name=payment][value=mobile]");
    $("pay-shot").hidden = !(mobile && mobile.checked);
    form.querySelectorAll(".pay-card").forEach(function (card) {
      card.classList.toggle("is-on", card.querySelector("input").checked);
    });
  }
  form.addEventListener("change", function (event) {
    if (event.target && event.target.name === "payment") paintPay();
  });

  $("copy-telebirr").addEventListener("click", function () {
    var done = function () { Elo.toast("Telebirr number copied"); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(TELEBIRR).then(done, function () { Elo.toast("Telebirr: 0909 05 10 24"); });
    } else {
      Elo.toast("Telebirr: 0909 05 10 24");
    }
  });

  var payFile = $("pay-file");
  payFile.addEventListener("change", function () {
    var preview = $("pay-preview");
    var label = $("pay-file-label");
    var file = payFile.files && payFile.files[0];
    if (preview.getAttribute("data-url")) URL.revokeObjectURL(preview.getAttribute("data-url"));
    if (!file) {
      preview.hidden = true;
      preview.removeAttribute("src");
      preview.removeAttribute("data-url");
      label.textContent = "Add the screenshot";
      return;
    }
    var url = URL.createObjectURL(file);
    preview.setAttribute("data-url", url);
    preview.src = url;
    preview.hidden = false;
    label.textContent = "Change the screenshot";
  });

  function compressShot(file) {
    return new Promise(function (resolve, reject) {
      var image = new Image();
      var url = URL.createObjectURL(file);
      image.onload = function () {
        var scale = Math.min(1, 1200 / Math.max(image.width, image.height));
        var canvas = doc.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        canvas.toBlob(function (blob) {
          if (!blob) reject(new Error("That picture could not be opened. Take a screenshot and try again."));
          else resolve(blob);
        }, "image/jpeg", 0.72);
      };
      image.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error("That picture could not be opened. Take a screenshot and try again."));
      };
      image.src = url;
    });
  }

  function blobToDataUrl(blob) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(reader.result); };
      reader.onerror = function () { reject(new Error("The screenshot was not read.")); };
      reader.readAsDataURL(blob);
    });
  }

  function validate() {
    var first = null;
    var message = "";
    form.querySelectorAll(".field.is-bad").forEach(function (el) { el.classList.remove("is-bad"); });
    function fail(input, text) {
      input.closest(".field").classList.add("is-bad");
      if (!first) {
        first = input;
        message = text;
      }
    }
    if (!field("name").value.trim()) fail(field("name"), "Add your full name.");
    var digits = field("phone").value.replace(/\D/g, "");
    if (digits.length < 9 || digits.length > 13) fail(field("phone"), "Add a phone number we can call, like 0911 22 33 44.");
    if (!field("city").value.trim()) fail(field("city"), "Add your city.");
    if (!field("address").value.trim()) fail(field("address"), "Add the delivery address.");
    return { input: first, message: message };
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    var rows = loadCart();
    var status = $("order-status");
    var button = $("place-order");
    if (!rows.length) {
      status.textContent = "Add food to your order first.";
      return;
    }
    var check = validate();
    if (check.input) {
      status.textContent = check.message;
      check.input.focus();
      return;
    }
    if (!locationFix) {
      status.textContent = "Share your location first, so the driver can find you.";
      $("loc-box").scrollIntoView({ block: "center", behavior: Elo.reduceMotion ? "auto" : "smooth" });
      askLocation(true);
      return;
    }
    var payment = (form.querySelector("input[name=payment]:checked") || {}).value || "cash";
    if (payment === "mobile" && !(payFile.files && payFile.files[0])) {
      status.textContent = "Attach the Telebirr screenshot.";
      $("pay-shot").scrollIntoView({ block: "center", behavior: Elo.reduceMotion ? "auto" : "smooth" });
      return;
    }

    var customer = {
      name: field("name").value.trim(),
      phone: field("phone").value.trim(),
      city: field("city").value.trim(),
      address: field("address").value.trim(),
      note: field("note").value.trim()
    };
    var map = locationFix.lat != null ? { lat: locationFix.lat, lng: locationFix.lng, url: locationFix.url } : { url: locationFix.url };
    var payload = { items: rows, payment: payment, customer: customer, map: map };
    var count = rows.reduce(function (sum, row) { return sum + row.qty; }, 0);
    var total = rows.reduce(function (sum, row) { return sum + row.price * row.qty; }, 0) + (Elo.fee || 100);

    button.disabled = true;
    button.textContent = "Sending your order…";
    status.textContent = "";
    var prepare = payment === "mobile"
      ? compressShot(payFile.files[0]).then(blobToDataUrl).then(function (dataUrl) { payload.receipt = dataUrl; })
      : Promise.resolve();

    prepare.then(function () {
      return fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok || !data || !data.id) throw new Error((data && data.error) || "The order was not sent. Please try again.");
        return data;
      });
    }).then(function (data) {
      store(LAST_KEY, { id: data.id, phone: customer.phone, at: Date.now(), items: rows, total: total, count: count });
      if ($("remember-me").checked) {
        store(CUSTOMER_KEY, { name: customer.name, phone: customer.phone, city: customer.city, address: customer.address });
      } else {
        store(CUSTOMER_KEY, null);
      }
      saveCart([]);
      field("note").value = "";
      if (!$("remember-me").checked) {
        field("name").value = "";
        field("phone").value = "";
        field("address").value = "";
      }
      payFile.value = "";
      payFile.dispatchEvent(new Event("change"));
      form.querySelector("input[name=payment][value=cash]").checked = true;
      paintPay();
      locationFix = null;
      locationMsg = "";
      $("map-paste").value = "";
      paintLocation();
      closeCheckout();
      trackState = { status: "new", error: "" };
      renderTrack();
      startTracking();
      showThanks(data.id);
    }).catch(function (error) {
      status.textContent = error && error.message ? error.message : "The order was not sent. Check your connection and try again.";
    }).then(function () {
      button.disabled = !loadCart().length;
      button.textContent = "Place order";
    });
  });

  /* ---------- Thank-you dialog ---------- */
  function showThanks(id) {
    var dialog = $("thanks");
    $("thanks-no").textContent = "Order #" + id;
    dialog.hidden = false;
    Elo.lock();
    releaseThanks = Elo.trapFocus(dialog, hideThanks);
    $("thanks-ok").focus({ preventScroll: true });
  }
  function hideThanks() {
    var dialog = $("thanks");
    if (dialog.hidden) return;
    dialog.hidden = true;
    Elo.unlock();
    if (releaseThanks) {
      releaseThanks();
      releaseThanks = null;
    }
    var track = $("track");
    if (track && !track.hidden) scrollToEl(track, 20);
  }
  $("thanks-ok").addEventListener("click", hideThanks);
  $("thanks").addEventListener("click", function (event) { if (event.target === event.currentTarget) hideThanks(); });

  /* ---------- Order tracking ---------- */
  var STEPS = [
    { title: "Received", sub: "Waiting for the kitchen" },
    { title: "Preparing", sub: "The kitchen is on it" },
    { title: "Completed", sub: "Enjoy your meal" }
  ];

  function lastOrder() {
    var order = read(LAST_KEY, null);
    if (!order || !order.id) return null;
    if (Date.now() - (Number(order.at) || 0) > 3 * 86400000) {
      store(LAST_KEY, null);
      return null;
    }
    return order;
  }

  function finalStatus() {
    return trackState.status === "done" || trackState.status === "cancelled" || trackState.error === "missing";
  }

  function renderTrack() {
    var box = $("track");
    var order = lastOrder();
    if (!order) {
      box.hidden = true;
      return;
    }
    var status = trackState.status;
    var index = status === "done" ? 3 : status === "accepted" ? 1 : status === "new" ? 0 : -1;
    var badge = status === "cancelled" ? "<span class='track-badge is-bad'>Cancelled</span>"
      : status === "done" ? "<span class='track-badge is-good'>Completed</span>"
      : status === "accepted" ? "<span class='track-badge'>Preparing</span>"
      : "<span class='track-badge'>Received</span>";
    var placed = new Date(Number(order.at) || Date.now());
    var time = placed.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    var steps = STEPS.map(function (step, i) {
      var cls = "";
      if (status !== "cancelled" && index >= 0) cls = i < index ? " is-done" : i === index ? " is-now" : "";
      return "<div class='track-step" + cls + "'>" + esc(step.title) + "<small>" + esc(step.sub) + "</small></div>";
    }).join("");
    var phones = (menu && menu.info && menu.info.phones) || [];
    var phone = phones[0] ? "<a href='" + esc(Elo.telHref(phones[0])) + "'>" + esc(phones[0]) + "</a>" : "us";
    var note;
    if (status === "cancelled") note = "This order was cancelled. Questions? Call " + phone + ".";
    else if (status === "done") note = "Thank you for ordering from Elo. Questions? Call " + phone + ".";
    else if (trackState.error === "missing") note = "We couldn't find live updates for this order. Questions? Call " + phone + ".";
    else if (trackState.error === "unavailable" || trackState.error === "offline") note = "Live updates are not available right now. Questions? Call " + phone + ".";
    else note = "This page checks for updates every 30 seconds. Questions? Call " + phone + ".";

    var count = Number(order.count) || (Array.isArray(order.items) ? order.items.reduce(function (s, r) { return s + (Number(r.qty) || 0); }, 0) : 0);
    box.className = "track" + (status === "cancelled" ? " is-cancelled" : "");
    box.innerHTML =
      "<div class='track-head'>" +
        "<div>" + badge + "<h2>Order #" + esc(order.id) + "</h2><p>Placed at " + esc(time) + " · " + plural(count, "item") + " · " + fmt(order.total) + " ETB</p></div>" +
        "<div class='track-actions'>" +
          (finalStatus() ? "" : "<button type='button' class='btn btn-outline btn-sm' data-track='refresh'>" + icon("refresh") + "Refresh</button>") +
          "<button type='button' class='btn btn-outline btn-sm' data-track='again'>" + icon("repeat") + "Order again</button>" +
          "<button type='button' class='icon-btn' data-track='hide' aria-label='Hide this order'>" + icon("close") + "</button>" +
        "</div>" +
      "</div>" +
      (status === "cancelled" ? "" : "<div class='track-steps'>" + steps + "</div>") +
      "<p class='track-note'>" + note + "</p>";
    box.hidden = false;
  }

  function fetchStatus() {
    var order = lastOrder();
    if (!order) return Promise.resolve();
    return fetch("/api/orders/status", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      body: JSON.stringify({ id: order.id, phone: order.phone })
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (res.ok && data && data.status) trackState = { status: data.status, error: "" };
        else if (res.status === 404 && data && data.error === "We could not find that order.") trackState = { status: null, error: "missing" };
        else trackState = { status: trackState.status, error: "unavailable" };
      });
    }).catch(function () {
      trackState = { status: trackState.status, error: "offline" };
    }).then(renderTrack);
  }

  function startTracking() {
    clearInterval(pollTimer);
    fetchStatus().then(function () {
      if (finalStatus() || trackState.error === "unavailable") return;
      pollTimer = setInterval(function () {
        if (doc.hidden) return;
        if (finalStatus() || trackState.error === "unavailable") {
          clearInterval(pollTimer);
          return;
        }
        fetchStatus();
      }, 30000);
    });
  }

  doc.addEventListener("visibilitychange", function () {
    if (!doc.hidden && lastOrder() && !finalStatus() && trackState.error !== "unavailable") fetchStatus();
  });

  function orderAgain() {
    var order = lastOrder();
    if (!order || !Array.isArray(order.items)) return;
    var rows = loadCart();
    var added = 0;
    var skipped = 0;
    order.items.forEach(function (item) {
      var meta = META[item.key];
      if (!meta || meta.available === false) {
        skipped += 1;
        return;
      }
      var existing = rows.filter(function (row) { return row.key === item.key; })[0];
      var qty = Math.max(1, Math.min(99, Number(item.qty) || 1));
      if (existing) existing.qty = Math.min(99, existing.qty + qty);
      else rows.push({ key: meta.key, name: meta.name, size: meta.size || "", price: money(meta.price), qty: qty });
      added += 1;
    });
    saveCart(rows);
    if (!added) {
      Elo.toast("Those dishes are not available right now");
      return;
    }
    Elo.toast(skipped ? "Added what's available from your last order" : "Your last order is in the basket");
    openCheckout();
  }

  $("track").addEventListener("click", function (event) {
    var btn = event.target.closest("[data-track]");
    if (!btn) return;
    var act = btn.getAttribute("data-track");
    if (act === "refresh") {
      btn.disabled = true;
      fetchStatus().then(function () { Elo.toast("Order status updated"); });
    } else if (act === "again") {
      orderAgain();
    } else if (act === "hide") {
      clearInterval(pollTimer);
      store(LAST_KEY, null);
      $("track").hidden = true;
    }
  });

  /* ---------- Deep links and boot ---------- */
  function handleHash() {
    var match = window.location.hash.match(/^#dish-(.+)$/);
    if (!match) return;
    var id = decodeURIComponent(match[1]);
    var card = $("dish-" + id);
    if (!card) return;
    showTab("food", false);
    setTimeout(function () {
      scrollToEl(card, 24);
      card.classList.add("is-flash");
      setTimeout(function () { card.classList.remove("is-flash"); }, 2000);
    }, 200);
  }

  function paintFastNote() {
    var note = $("fast-note");
    var fast = Elo.fasting();
    if (!note || !fast || !$("cat-fasting")) return;
    $("fast-note-text").innerHTML = "<b>" + esc(fast.title) + "</b> · " + esc(fast.text);
    note.hidden = false;
    note.addEventListener("click", function (event) {
      event.preventDefault();
      if ($("q").value) {
        $("q").value = "";
        applySearch(false);
      }
      showTab("food", false);
      scrollToEl($("cat-fasting"), 8);
    });
  }

  paintCart();

  Elo.onMenu(function (data) {
    menu = data;
    META = {};
    renderFood();
    renderDrinks();
    showTab("food", false);
    reconcileCart();
    paintCart();
    paintFastNote();
    handleHash();
    if (lastOrder()) {
      renderTrack();
      startTracking();
    }
  });
})();
