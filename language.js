// Both languages work as ordinary HTML links. Enhance the switch in place so
// forms, category filters, loaded widgets and keyboard focus survive the change.
(() => {
  const links = document.querySelectorAll(".language a");
  const language = () => document.documentElement.lang.slice(0, 2);
  const pages = new Map();
  const metadata =
    "title, meta[content]:not([name=viewport]), link[rel=canonical], script[type='application/ld+json']";

  // Capture the static nodes before consent widgets or third parties modify them.
  function snapshot(doc) {
    const nodes = [];
    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (
        node.data.trim() &&
        !node.parentElement.closest("script, svg, #hours")
      ) {
        nodes.push(node);
      }
    }
    const fields = [];
    for (const attr of ["aria-label", "alt", "placeholder", "title", "href"]) {
      for (const el of doc.body.querySelectorAll("[" + attr + "]")) {
        fields.push(el.getAttributeNode(attr));
      }
    }
    return {
      lang: doc.documentElement.lang,
      head: [...doc.head.querySelectorAll(metadata)],
      nodes: [...nodes, ...fields],
    };
  }
  const live = snapshot(document);
  pages.set(language(), {
    ...live,
    values: live.nodes.map((node) => node.nodeValue),
  });

  async function switchTo(link) {
    const lang = link.lang;
    const url = new URL(link.href);
    url.hash = location.hash;
    url.search = location.search;
    if (!pages.has(lang)) {
      const response = await fetch(link.href);
      if (!response.ok) throw new Error("Missing translation");
      const doc = new DOMParser().parseFromString(
        await response.text(),
        "text/html",
      );
      const page = snapshot(doc);
      if (
        !page.lang.startsWith(lang) ||
        page.nodes.length !== live.nodes.length
      ) {
        throw new Error("Language versions differ");
      }
      pages.set(lang, {
        ...page,
        values: page.nodes.map((node) => node.nodeValue),
      });
    }
    const page = pages.get(lang);
    document.documentElement.lang = page.lang;
    live.nodes.forEach((node, i) => {
      node.nodeValue = page.values[i];
    });
    document.head.querySelectorAll(metadata).forEach((node) => node.remove());
    page.head.forEach((node) => document.head.append(node.cloneNode(true)));
    links.forEach((item) => {
      if (item.lang === lang) item.setAttribute("aria-current", "true");
      else item.removeAttribute("aria-current");
    });
    history.replaceState(history.state, "", url);
    document.dispatchEvent(new Event("hagis-language-change"));
  }

  links.forEach((link) =>
    link.addEventListener("click", (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey)
        return;
      event.preventDefault();
      try {
        localStorage.setItem("hagis-language", link.lang);
      } catch {}
      if (link.lang !== language())
        switchTo(link).catch(() => location.assign(link.href));
    }),
  );

  // Explicit deep links always win. Remember English on a fresh homepage visit.
  if (location.pathname === "/" && !location.hash && !document.referrer) {
    try {
      if (localStorage.getItem("hagis-language") === "en") {
        switchTo(document.querySelector('.language [lang="en"]')).catch(
          () => {},
        );
      }
    } catch {}
  }
})();
