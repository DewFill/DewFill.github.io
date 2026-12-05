(function () {
  var root = document.documentElement;
  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var glyphs = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789#$%&*+-<>/";
  var cache = {};
  var siteRootURL = (function () {
    var script = document.querySelector('script[src*="app.js"]');
    var raw = script ? script.getAttribute("src") : "";
    if (raw) return new URL(".", new URL(raw, window.location.href));
    return new URL(".", window.location.href);
  })();
  var pointerX = -1000;
  var pointerY = -1000;

  document.addEventListener("mousemove", function (event) {
    pointerX = event.clientX;
    pointerY = event.clientY;
  }, { passive: true });

  function overName(element) {
    var box = element.getBoundingClientRect();
    var pad = 14;
    return pointerX >= box.left - pad && pointerX <= box.right + pad &&
      pointerY >= box.top - pad && pointerY <= box.bottom + pad;
  }

  function assetsVersion() {
    return document.documentElement.dataset.assets || "";
  }

  function currentTheme() {
    if (root.dataset.theme === "dark") return "dark";
    return "light";
  }

  function paintThemeLabel(button) {
    if (currentTheme() === "dark") {
      button.textContent = button.dataset.light;
      button.setAttribute("aria-label", button.dataset.labelLight);
      return;
    }
    button.textContent = button.dataset.dark;
    button.setAttribute("aria-label", button.dataset.labelDark);
  }

  function initTheme() {
    var button = document.getElementById("theme-toggle");
    if (!button) return;
    button.addEventListener("click", function () {
      var next = "dark";
      if (currentTheme() === "dark") next = "light";
      root.dataset.theme = next;
      try {
        localStorage.setItem("theme", next);
      } catch (error) {
        /* private mode: the choice lasts until reload */
      }
      paintThemeLabel(button);
    });
    paintThemeLabel(button);
  }

  function randomGlyph() {
    return glyphs.charAt(Math.floor(Math.random() * glyphs.length));
  }

  function makeDecoder(el) {
    var text = el.textContent;
    if (!text) return;

    if (!el.hasAttribute("aria-label")) {
      el.setAttribute("aria-label", text);
    }

    var wrap = document.createElement("span");
    wrap.className = "decode";
    wrap.setAttribute("aria-hidden", "true");

    var chars = [];
    for (var i = 0; i < text.length; i++) {
      var cell = document.createElement("span");
      cell.className = "decode-char";
      cell.textContent = text[i];
      wrap.appendChild(cell);
      chars.push({ cell: cell, glyph: text[i] });
    }

    el.textContent = "";
    el.appendChild(wrap);

    window.requestAnimationFrame(function () {
      for (var j = 0; j < chars.length; j++) {
        var width = chars[j].cell.getBoundingClientRect().width;
        chars[j].cell.style.width = width + "px";
      }
    });

    var running = false;

    function reset() {
      for (var k = 0; k < chars.length; k++) {
        chars[k].cell.textContent = chars[k].glyph;
      }
      el.classList.remove("is-decoding");
    }

    function run() {
      if (running) return;
      if (el.classList.contains("is-counting")) return;
      if (el.dataset.skipEnter === "1") {
        el.dataset.skipEnter = "";
        return;
      }
      running = true;
      el.classList.add("is-decoding");

      var start = window.performance.now();
      var withDigits = Math.random() < 0.01;
      var delays = [];
      var total = 0;

      for (var d = 0; d < chars.length; d++) {
        var delay = 160 + d * 22;
        delays.push(delay);
        total = delay;
      }

      total += 80;

      function frame(now) {
        var elapsed = now - start;
        var digits = withDigits && elapsed > total * 0.35 && elapsed < total * 0.6;
        for (var k = 0; k < chars.length; k++) {
          var item = chars[k];
          if (item.glyph === " ") continue;
          if (elapsed < delays[k]) {
            if (digits) {
              var phase = Math.floor(elapsed / 80);
              if ((k + phase) % 2 === 0) {
                item.cell.textContent = "6";
              } else {
                item.cell.textContent = "7";
              }
            } else if (Math.random() < 0.55) {
              item.cell.textContent = randomGlyph();
            }
          } else {
            item.cell.textContent = item.glyph;
          }
        }
        if (elapsed < total) {
          window.requestAnimationFrame(frame);
          return;
        }
        reset();
        running = false;
      }

      window.requestAnimationFrame(frame);
    }

    el.__decode = run;

    el.addEventListener("mouseenter", run);
    el.addEventListener("focus", run);
    el.addEventListener("mouseleave", function () {
      if (!running) reset();
    });
  }

  function initName() {
    var name = document.querySelector(".site-name");
    if (!name) return;

    if (!name.dataset.linked) {
      name.dataset.linked = "1";
      name.addEventListener("click", function (event) {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

        if (isSamePage(name.href)) {
          event.preventDefault();
          if (reduced) {
            window.scrollTo(0, 0);
          } else {
            window.scrollTo({ top: 0, behavior: "smooth" });
          }
          return;
        }

        var next = new URL(name.href, window.location.href);
        if (next.origin !== window.location.origin) return;

        event.preventDefault();
        navigate(name.href, true);
      });
    }

    if (reduced || name.dataset.decoded) return;
    name.dataset.decoded = "1";
    makeDecoder(name);
  }

  var loadTimer = null;
  var loadDelayTimer = null;
  var loadPercentTimer = null;
  var loadShown = false;
  var percentShown = false;
  var loadProgress = 0;

  var percentAnimating = false;

  function animateDigits(el, text, done) {
    var started = window.performance.now();
    var duration = 420;
    var digits = "0123456789";
    var token = window.performance.now();

    function frame(now) {
      if (!document.body.contains(el)) return;
      var progress = (now - started) / duration;
      if (progress >= 1) {
        el.textContent = text;
        if (done) done();
        return;
      }
      var positions = [];
      for (var p = 0; p < text.length; p++) {
        if (text.charAt(p) !== "%") positions.push(p);
      }

      var revealed = Math.floor(progress * positions.length);
      var out = "";
      for (var i = 0; i < text.length; i++) {
        var ch = text.charAt(i);
        if (ch === "%") {
          out += ch;
          continue;
        }
        var rank = positions.indexOf(i);
        var fromRight = positions.length - 1 - rank;
        if (fromRight < revealed) {
          out += ch;
        } else {
          out += digits.charAt(Math.floor(Math.random() * digits.length));
        }
      }
      el.textContent = out;
      window.requestAnimationFrame(frame);
    }

    window.requestAnimationFrame(frame);
  }

  function positionPercent() {
    var name = document.querySelector(".site-name");
    var label = document.getElementById("load-percent");
    if (!name || !label) return;
    var rect = name.getBoundingClientRect();
    label.style.left = (rect.left + window.scrollX) + "px";
    label.style.top = (rect.top + rect.height / 2 + window.scrollY) + "px";
  }

  function setLoadProgress(value) {
    loadProgress = Math.max(0, Math.min(1, value));
    var name = document.querySelector(".site-name");
    if (name) name.style.setProperty("--load-progress", String(loadProgress));
    if (!percentShown || percentAnimating) return;
    var label = document.getElementById("load-percent");
    if (!label) return;
    label.textContent = Math.round(loadProgress * 100) + "%";
    positionPercent();
  }

  function showPercent() {
    if (!loadShown) return;
    percentShown = true;

    var name = document.querySelector(".site-name");
    if (name) {
      name.classList.add("is-counting");
      var chars = name.querySelectorAll(".decode-char");
      if (chars.length) {
        for (var i = 0; i < chars.length; i++) {
          chars[i].style.transitionDelay = ((chars.length - 1 - i) * 12) + "ms";
          chars[i].classList.add("is-gone");
        }
      } else {
        name.style.transition = "opacity 0.18s ease";
        name.style.opacity = "0";
      }
    }

    var label = document.getElementById("load-percent");
    if (!label) {
      label = document.createElement("span");
      label.id = "load-percent";
      label.className = "load-percent";
      label.setAttribute("aria-hidden", "true");
      document.body.appendChild(label);
    }
    var target = Math.round(loadProgress * 100) + "%";
    positionPercent();

    window.requestAnimationFrame(function () {
      label.classList.add("is-visible");
    });

    if (reduced) {
      label.textContent = target;
      return;
    }

    percentAnimating = true;
    animateDigits(label, target, function () {
      percentAnimating = false;
      setLoadProgress(loadProgress);
    });
  }

  function hidePercent(animate) {
    percentAnimating = false;
    var label = document.getElementById("load-percent");
    var name = document.querySelector(".site-name");

    if (name) {
      name.classList.remove("is-counting");
      var chars = name.querySelectorAll(".decode-char");
      if (chars.length) {
        for (var i = 0; i < chars.length; i++) {
          chars[i].style.transitionDelay = (i * 10) + "ms";
          chars[i].classList.remove("is-gone");
        }
      } else {
        name.style.opacity = "";
      }
    }

    percentShown = false;
    if (!label) return;

    if (animate && !reduced) {
      label.classList.remove("is-visible");
      label.classList.add("is-leaving");
      window.setTimeout(function () {
        if (label.parentNode) label.remove();
      }, 180);
      return;
    }

    label.remove();
  }

  function showLoading() {
    var name = document.querySelector(".site-name");
    if (!name) return;
    loadShown = true;
    name.classList.add("is-loading");
    setLoadProgress(0.06);
    window.clearInterval(loadTimer);
    loadTimer = window.setInterval(function () {
      if (!loadShown) return;
      setLoadProgress(loadProgress + (0.9 - loadProgress) * 0.1);
    }, 160);
    window.clearTimeout(loadPercentTimer);
    loadPercentTimer = window.setTimeout(showPercent, 3000);
  }

  function clearLoadingTimers() {
    window.clearTimeout(loadDelayTimer);
    window.clearInterval(loadTimer);
    window.clearTimeout(loadPercentTimer);
    loadDelayTimer = null;
    loadTimer = null;
    loadPercentTimer = null;
  }

  function scheduleLoading() {
    clearLoadingTimers();
    hidePercent();
    loadShown = false;
    var name = document.querySelector(".site-name");
    if (name) {
      name.classList.remove("is-loading");
      name.style.removeProperty("--load-progress");
    }
    loadDelayTimer = window.setTimeout(showLoading, 3000);
  }

  function stopLoading() {
    clearLoadingTimers();
    hidePercent();
    if (!loadShown) return;
    loadShown = false;
    var name = document.querySelector(".site-name");
    if (!name) return;
    name.classList.remove("is-loading");
    name.style.removeProperty("--load-progress");
  }

  function finishLoading() {
    clearLoadingTimers();
    var wasShown = loadShown;
    hidePercent(wasShown);
    if (!wasShown) return;
    loadShown = false;

    var name = document.querySelector(".site-name");
    if (!name) return;
    name.classList.add("is-loading");
    name.style.setProperty("--load-progress", "1");

    if (!reduced && name.__decode) {
      name.dataset.skipEnter = "";
      name.__decode();
    }

    window.setTimeout(function () {
      var current = document.querySelector(".site-name");
      if (current !== name) return;
      name.classList.remove("is-loading");
      name.style.removeProperty("--load-progress");
    }, 240);
  }

  function noteProgress(value) {
    if (!loadShown) return;
    window.clearInterval(loadTimer);
    loadTimer = null;
    if (value > loadProgress) setLoadProgress(value);
  }

  window.addEventListener("resize", function () {
    if (percentShown) positionPercent();
  });

  function normalizePath(pathname) {
    return pathname.replace(/\/index\.html$/, "/");
  }

  function isSamePage(target) {
    var next = new URL(target, window.location.href);
    var here = new URL(window.location.href);
    return next.origin === here.origin && normalizePath(next.pathname) === normalizePath(here.pathname);
  }

  function setMetaTag(selector, tagName, attrs, keep) {
    var el = document.head.querySelector(selector);
    if (!keep) {
      if (el) el.remove();
      return;
    }
    if (!el) {
      el = document.createElement(tagName);
      document.head.appendChild(el);
    }
    Object.keys(attrs).forEach(function (key) {
      el.setAttribute(key, attrs[key]);
    });
  }

  function replaceAlternates(nodes) {
    var old = document.querySelectorAll('link[rel="alternate"][hreflang]');
    for (var i = 0; i < old.length; i++) old[i].remove();
    for (var j = 0; j < nodes.length; j++) {
      document.head.appendChild(document.importNode(nodes[j], true));
    }
  }

  function syncHeadDoc(doc) {
    var desc = doc.querySelector('meta[name="description"]');
    setMetaTag('meta[name="description"]', "meta", {
      name: "description",
      content: desc ? desc.getAttribute("content") : ""
    }, !!desc);

    var canonical = doc.querySelector('link[rel="canonical"]');
    setMetaTag('link[rel="canonical"]', "link", {
      rel: "canonical",
      href: canonical ? canonical.getAttribute("href") : ""
    }, !!canonical);

    replaceAlternates(doc.querySelectorAll('link[rel="alternate"][hreflang]'));
  }

  function syncHeadMeta(meta) {
    setMetaTag('meta[name="description"]', "meta", {
      name: "description",
      content: meta.description || ""
    }, !!meta.description);

    setMetaTag('link[rel="canonical"]', "link", {
      rel: "canonical",
      href: meta.canonical || ""
    }, !!meta.canonical);

    var alternates = meta.alternates || [];
    var nodes = alternates.map(function (alt) {
      var link = document.createElement("link");
      link.setAttribute("rel", "alternate");
      link.setAttribute("hreflang", alt.hreflang);
      link.setAttribute("href", alt.href);
      return link;
    });
    replaceAlternates(nodes);
  }

  function swapWrap(nextWrap) {
    var currentWrap = document.querySelector(".wrap");
    if (!currentWrap) throw new Error("no current wrap");
    currentWrap.replaceWith(document.importNode(nextWrap, true));
  }

  function afterSwap(url, push, background) {
    if (push) window.history.pushState({ url: url }, "", url);
    initTheme();
    initName();
    bindLangLinks();
    if (!background) window.scrollTo(0, 0);

    var name = document.querySelector(".site-name");
    if (name && overName(name)) name.dataset.skipEnter = "1";

    finishLoading();
    schedulePrefetch();
  }

  function applyFragment(text, url, push, background) {
    var doc = new DOMParser().parseFromString(text, "text/html");
    var nextWrap = doc.querySelector(".wrap");
    var metaEl = doc.querySelector("#page-meta");
    if (!nextWrap || !metaEl) throw new Error("bad fragment");

    var meta = JSON.parse(metaEl.textContent);
    swapWrap(nextWrap);
    document.title = meta.title || document.title;
    root.lang = meta.lang || root.lang;
    syncHeadMeta(meta);
    afterSwap(url, push, background);
  }

  function applyFull(html, url, push) {
    var doc = new DOMParser().parseFromString(html, "text/html");
    var nextWrap = doc.querySelector(".wrap");
    if (!nextWrap) throw new Error("bad page");

    swapWrap(nextWrap);
    document.title = doc.title;
    root.lang = doc.documentElement.lang;
    syncHeadDoc(doc);
    afterSwap(url, push);
  }

  var inflight = {};

  var validators = {};

  function rememberValidators(url, response) {
    var etag = response.headers.get("ETag");
    var modified = response.headers.get("Last-Modified");
    if (!etag && !modified) return;
    validators[url] = { etag: etag, modified: modified };
  }

  function fetchFresh(url) {
    return window.fetch(url, {
      credentials: "same-origin",
      cache: "no-store"
    }).then(function (response) {
      if (!response.ok) return null;
      rememberValidators(url, response);
      return response.text();
    }).catch(function () {
      return null;
    });
  }

  function revalidate(url) {
    var saved = validators[url];
    if (!saved) return fetchFresh(url);
    if (!saved.etag && !saved.modified) return fetchFresh(url);

    return new Promise(function (resolve) {
      var xhr = new XMLHttpRequest();
      xhr.open("GET", url, true);

      if (saved.modified) xhr.setRequestHeader("If-Modified-Since", saved.modified);
      else xhr.setRequestHeader("If-None-Match", saved.etag);

      xhr.onload = function () {
        if (xhr.status === 304) {
          resolve(null);
          return;
        }

        if (xhr.status < 200 || xhr.status >= 300) {
          resolve(null);
          return;
        }

        var etag = xhr.getResponseHeader("ETag");
        var modified = xhr.getResponseHeader("Last-Modified");
        if (etag || modified) validators[url] = { etag: etag, modified: modified };
        resolve(xhr.responseText);
      };

      xhr.onerror = function () {
        resolve(null);
      };

      xhr.send();
    });
  }

  function fetchText(url, onProgress, revalidate) {
    if (!revalidate) {
      if (cache[url]) return Promise.resolve(cache[url]);
      if (inflight[url]) return inflight[url];
    }

    var fetchOptions = { credentials: "same-origin", cache: "default" };
    if (revalidate) fetchOptions.cache = "no-store";

    var request = window.fetch(url, fetchOptions).then(function (response) {
      if (!response.ok) throw new Error("HTTP " + response.status);
      rememberValidators(url, response);

      var encoding = response.headers.get("Content-Encoding");
      var length = parseInt(response.headers.get("Content-Length") || "0", 10);
      var canStream = onProgress && response.body && response.body.getReader && length > 0 && !encoding;

      if (!canStream) return response.text();

      var reader = response.body.getReader();
      var chunks = [];
      var received = 0;

      function pump() {
        return reader.read().then(function (result) {
          if (result.done) {
            var merged = new Uint8Array(received);
            var offset = 0;
            for (var i = 0; i < chunks.length; i++) {
              merged.set(chunks[i], offset);
              offset += chunks[i].length;
            }
            return new TextDecoder("utf-8").decode(merged);
          }
          chunks.push(result.value);
          received += result.value.length;
          onProgress(Math.min(0.99, received / Math.max(length, received)));
          return pump();
        });
      }

      return pump();
    }).then(function (text) {
      cache[url] = text;
      delete inflight[url];
      return text;
    }, function (error) {
      delete inflight[url];
      throw error;
    });

    if (!revalidate) inflight[url] = request;
    return request;
  }

  var prefetchQueue = [];
  var prefetchQueued = {};
  var prefetchRunning = 0;

  function connectionIsSlow() {
    var connection = navigator.connection;
    if (!connection) return false;
    if (connection.saveData) return true;
    var type = connection.effectiveType || "";
    return type === "slow-2g" || type === "2g";
  }

  function prefetch(fragment) {
    if (!fragment || cache[fragment] || inflight[fragment]) return;
    fetchText(fragment).catch(function () {});
  }

  function pumpPrefetch() {
    while (prefetchRunning < 2 && prefetchQueue.length) {
      var fragment = prefetchQueue.shift();
      delete prefetchQueued[fragment];
      if (cache[fragment] || inflight[fragment]) continue;
      prefetchRunning++;
      fetchText(fragment).catch(function () {}).then(function () {
        prefetchRunning--;
        pumpPrefetch();
      });
    }
  }

  function collectPrefetch() {
    if (connectionIsSlow()) return;

    var links = document.querySelectorAll("a[href]");
    for (var i = 0; i < links.length; i++) {
      var link = links[i];
      if (link.target && link.target !== "_self") continue;
      if (link.hasAttribute("download")) continue;
      var raw = link.getAttribute("href");
      if (!raw || raw.charAt(0) === "#") continue;

      var url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin) continue;
      if (url.protocol !== "http:" && url.protocol !== "https:") continue;
      if (url.pathname.indexOf("/cdn-cgi/") === 0) continue;
      if (url.pathname === window.location.pathname && url.search === window.location.search) continue;

      var fragment = fragmentURL(url.href);
      if (!fragment || cache[fragment] || inflight[fragment] || prefetchQueued[fragment]) continue;

      prefetchQueued[fragment] = "1";
      prefetchQueue.push(fragment);
    }

    pumpPrefetch();
  }

  function schedulePrefetch() {
    window.setTimeout(function () {
      if (window.requestIdleCallback) {
        window.requestIdleCallback(collectPrefetch, { timeout: 2500 });
        return;
      }
      collectPrefetch();
    }, 500);
  }

  function prefetchFromEvent(event) {
    var link = event.target.closest ? event.target.closest("a") : null;
    if (!link) return;
    if (link.target && link.target !== "_self") return;
    if (link.hasAttribute("download")) return;

    var raw = link.getAttribute("href");
    if (!raw || raw.charAt(0) === "#") return;

    var url = new URL(link.href, window.location.href);
    if (url.origin !== window.location.origin) return;
    if (url.pathname.indexOf("/cdn-cgi/") === 0) return;

    var fragment = fragmentURL(url.href);
    if (fragment) prefetch(fragment);
  }

  document.addEventListener("pointerover", prefetchFromEvent, { passive: true });
  document.addEventListener("touchstart", prefetchFromEvent, { passive: true });

  var recentMoves = [];
  var lastPrediction = 0;

  function predictFromMove(event) {
    if (connectionIsSlow()) return;

    var now = window.performance.now();
    if (now - lastPrediction < 60) return;
    lastPrediction = now;

    recentMoves.push({ x: event.clientX, y: event.clientY, t: now });
    if (recentMoves.length > 4) recentMoves.shift();
    if (recentMoves.length < 3) return;

    var first = recentMoves[0];
    var last = recentMoves[recentMoves.length - 1];
    var elapsed = last.t - first.t;
    if (elapsed < 30) return;

    var vx = (last.x - first.x) / elapsed;
    var vy = (last.y - first.y) / elapsed;
    if (Math.abs(vx) + Math.abs(vy) < 0.12) return;

    var px = last.x + vx * 140;
    var py = last.y + vy * 140;
    if (px < 0 || py < 0 || px > window.innerWidth || py > window.innerHeight) return;

    var target = document.elementFromPoint(px, py);
    var link = target && target.closest ? target.closest("a") : null;
    if (!link) return;
    if (link.target && link.target !== "_self") return;
    if (link.hasAttribute("download")) return;

    var raw = link.getAttribute("href");
    if (!raw || raw.charAt(0) === "#") return;

    var url = new URL(link.href, window.location.href);
    if (url.origin !== window.location.origin) return;

    var fragment = fragmentURL(url.href);
    if (fragment) prefetch(fragment);
  }

  document.addEventListener("mousemove", predictFromMove, { passive: true });

  function siteRoot() {
    return siteRootURL;
  }

  function fragmentURL(target) {
    var url = new URL(target, window.location.href);
    var rootURL = siteRoot();
    if (url.pathname.indexOf(rootURL.pathname) !== 0) return "";

    var path = url.pathname;
    if (path.charAt(path.length - 1) === "/") {
      path += "index.html";
    } else if (!/\.html$/.test(path)) {
      path += ".html";
    }

    var relative = path.slice(rootURL.pathname.length);
    url.pathname = rootURL.pathname + "_frag/" + relative;

    var version = assetsVersion();
    if (version) url.search = "?v=" + version;

    return url.href;
  }

  var navigationId = 0;

  function navigate(url, push) {
    var token = ++navigationId;
    var fragment = fragmentURL(url);

    function loadFull() {
      return fetchText(url, noteProgress, true).then(function (html) {
        applyFull(html, url, push);
      });
    }

    if (fragment && cache[fragment]) {
      var rendered = cache[fragment];
      applyFragment(rendered, url, push, false);

      revalidate(fragment).then(function (text) {
        if (!text || token !== navigationId) return;
        if (text === rendered) return;
        cache[fragment] = text;
        applyFragment(text, url, false, true);
      }).catch(function () {});

      return;
    }

    scheduleLoading();

    var request;
    if (fragment) {
      request = fetchText(fragment, noteProgress, true).then(function (text) {
        applyFragment(text, url, push, false);
      }).catch(loadFull);
    } else {
      request = loadFull();
    }

    request.catch(function () {
      stopLoading();
      window.location.href = url;
    });
  }

  function onLanguageClick(event) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(this.href, true);
  }

  function bindLangLinks() {
    var links = document.querySelectorAll(".lang-switch a");
    for (var i = 0; i < links.length; i++) {
      if (links[i].dataset.bound) continue;
      links[i].dataset.bound = "1";
      links[i].addEventListener("click", onLanguageClick);
    }
  }

  function decodeCfEmail(hex) {
    if (!hex) return "";
    var bytes = hex.match(/.{2}/g) || [];
    if (bytes.length < 2) return "";
    var key = parseInt(bytes[0], 16);
    var out = "";
    for (var i = bytes.length - 1; i >= 1; i--) {
      out += String.fromCharCode(parseInt(bytes[i], 16) ^ key);
    }
    return out;
  }

  function onDocumentClick(event) {
    if (event.defaultPrevented) return;
    if (event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

    var link = event.target.closest ? event.target.closest("a") : null;
    if (!link) return;
    if (link.target && link.target !== "_self") return;
    if (link.hasAttribute("download")) return;

    var raw = link.getAttribute("href");
    if (!raw || raw.charAt(0) === "#") return;

    var next = new URL(link.href, window.location.href);
    if (next.origin !== window.location.origin) return;
    if (next.protocol !== "http:" && next.protocol !== "https:") return;
    if (next.pathname.indexOf("/cdn-cgi/") === 0) return;
    if (next.hash && next.pathname === window.location.pathname && next.search === window.location.search) return;

    if (next.pathname === window.location.pathname && next.search === window.location.search) {
      event.preventDefault();
      if (reduced) {
        window.scrollTo(0, 0);
      } else {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
      return;
    }

    event.preventDefault();
    navigate(next.href, true);
  }

  document.addEventListener("click", onDocumentClick);

  window.addEventListener("popstate", function () {
    navigate(window.location.href, false);
  });

  initTheme();
  initName();
  bindLangLinks();

  if (document.readyState === "complete") {
    schedulePrefetch();
  } else {
    window.addEventListener("load", schedulePrefetch);
  }
})();
