(() => {
  const brand = "Pokemon Forever";
  const protectedContent = ".legal, .disclaimer, .credits, [data-legal], [data-credits]";
  const isProtected = (node) => Boolean(node.parentElement?.closest(protectedContent));
  const setMetaContent = (selector, value) => {
    const meta = document.querySelector(selector);
    if (meta && meta.content !== value) meta.content = value;
  };

  function hideLink(link) {
    if (!link.hidden) link.hidden = true;
    if (link.getAttribute("aria-hidden") !== "true") link.setAttribute("aria-hidden", "true");
    if (link.tabIndex !== -1) link.tabIndex = -1;
  }

  function applyPhoneWordmarkStyle() {
    let style = document.getElementById("pokemon-forever-phone-wordmark");
    if (!style) {
      style = document.createElement("style");
      style.id = "pokemon-forever-phone-wordmark";
      (document.head ?? document.documentElement).append(style);
    }
    const rules = "#landing .splash.pokemon-forever-splash{font-size:12cqw;white-space:normal;width:100%;box-sizing:border-box;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;line-height:1;left:50%;right:auto;transform:translateX(-50%)}";
    if (style.textContent !== rules) style.textContent = rules;
  }

  function setBranding() {
    applyPhoneWordmarkStyle();
    if (document.title !== brand) document.title = brand;
    setMetaContent('meta[name="apple-mobile-web-app-title"]', brand);
    setMetaContent('meta[property="og:title"]', brand);
    setMetaContent('meta[name="twitter:title"]', brand);
    const manifest = document.querySelector('link[rel="manifest"]');
    if (manifest && !manifest.href.endsWith("/assets/pokemon-forever.webmanifest")) {
      manifest.href = "/assets/pokemon-forever.webmanifest";
    }

    for (const logo of document.querySelectorAll("h1.mark")) {
      if (logo.dataset.brand === brand) continue;
      logo.replaceChildren();
      const name = document.createElement("span");
      name.textContent = "Pokemon";
      const separator = document.createElement("span");
      separator.className = "tld";
      separator.textContent = "Forever";
      logo.append(name, document.createTextNode(" "), separator);
      logo.setAttribute("aria-label", brand);
      logo.dataset.brand = brand;
    }

    for (const link of document.querySelectorAll('a[href*="discord" i], [data-platform="discord"], .discord-post')) {
      hideLink(link);
    }
    for (const control of document.querySelectorAll('button[aria-label*="discord" i], [role="button"][aria-label*="discord" i]')) {
      hideLink(control);
    }
    for (const link of document.querySelectorAll('nav a[href*="mitchart.net"]')) {
      hideLink(link);
    }

    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const textNodes = [];
    while (walker.nextNode()) textNodes.push(walker.currentNode);
    for (const node of textNodes) {
      if (isProtected(node) || !/pokem\.onl|pokéfrontier/i.test(node.nodeValue ?? "")) continue;
      node.nodeValue = node.nodeValue
        .replace(/pokem\.onl/gi, brand)
        .replace(/Pokéfrontier/gi, brand);
    }

    for (const element of document.querySelectorAll("[aria-label], [title]")) {
      if (element.matches(protectedContent) || element.closest(protectedContent)) continue;
      for (const attribute of ["aria-label", "title"]) {
        const value = element.getAttribute(attribute);
        if (value && /pokem\.onl|pokéfrontier/i.test(value)) {
          element.setAttribute(attribute, value.replace(/pokem\.onl/gi, brand).replace(/Pokéfrontier/gi, brand));
        }
      }
    }
  }

  let scheduled = false;
  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;
      setBranding();
    });
  };

  setBranding();
  new MutationObserver(schedule).observe(document.documentElement, {
    attributes: true,
    childList: true,
    characterData: true,
    subtree: true,
  });
})();