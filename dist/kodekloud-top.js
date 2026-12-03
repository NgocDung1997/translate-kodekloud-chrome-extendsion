(() => {
  // src/kodekloud-parser.js
  var KODEKLOUD_LESSON_RE = /^\/learn\/course\/([^/?#]+)(?:\/module\/([^/?#]+))?(?:\/lesson\/([^/?#]+))?(?:\/|$)/;
  function parseKodeKloudUrl(urlOrPathname) {
    if (typeof urlOrPathname !== "string" || !urlOrPathname.trim()) {
      return null;
    }
    let pathname = urlOrPathname.trim();
    if (/^https?:\/\//i.test(pathname)) {
      try {
        pathname = new URL(pathname).pathname;
      } catch {
        return null;
      }
    } else {
      pathname = pathname.split("#")[0].split("?")[0];
    }
    const match = pathname.match(KODEKLOUD_LESSON_RE);
    if (!match) {
      return null;
    }
    return {
      courseSlug: decodeURIComponent(match[1]),
      moduleId: match[2] ? decodeURIComponent(match[2]) : null,
      lessonId: match[3] ? decodeURIComponent(match[3]) : null
    };
  }

  // src/kodekloud-top.js
  function humanizeSlug(slug) {
    return String(slug || "").replace(/[-_]+/g, " ").trim();
  }
  function readLessonMetadata() {
    const parsed = parseKodeKloudUrl(location.href);
    if (!parsed) return null;
    const h1 = document.querySelector("h1")?.textContent?.trim() ?? "";
    const pageTitle = document.title?.replace(/\s*\|\s*KodeKloud.*$/i, "").trim() ?? "";
    return {
      courseSlug: parsed.courseSlug,
      courseTitle: humanizeSlug(parsed.courseSlug),
      lessonId: parsed.lessonId || `${parsed.courseSlug}:${parsed.moduleId || "root"}`,
      lessonTitle: h1 || pageTitle || humanizeSlug(parsed.courseSlug)
    };
  }
  function sendCurrentContext() {
    const meta = readLessonMetadata();
    if (!meta) return;
    chrome.runtime.sendMessage({
      type: "SET_TAB_CONTEXT",
      ...meta
    }).catch(() => {
    });
  }
  function watchSpaNavigation(onChange) {
    let lastUrl = location.href;
    const check = () => {
      if (location.href !== lastUrl) {
        lastUrl = location.href;
        onChange();
      }
    };
    for (const method of ["pushState", "replaceState"]) {
      const original = history[method];
      if (typeof original !== "function") continue;
      history[method] = function wrapped(...args) {
        const res = original.apply(this, args);
        queueMicrotask(check);
        return res;
      };
    }
    window.addEventListener("popstate", check);
    setInterval(check, 1e3);
  }
  if (typeof chrome !== "undefined" && chrome.runtime?.sendMessage && typeof window !== "undefined") {
    console.log("[KodeKloudVi] loaded tr\xEAn trang KodeKloud");
    sendCurrentContext();
    setTimeout(sendCurrentContext, 1500);
    watchSpaNavigation(() => {
      console.log("[KodeKloudVi] Ph\xE1t hi\u1EC7n chuy\u1EC3n b\xE0i tr\xEAn KodeKloud.");
      sendCurrentContext();
      setTimeout(sendCurrentContext, 1500);
    });
  }
})();
//# sourceMappingURL=kodekloud-top.js.map
