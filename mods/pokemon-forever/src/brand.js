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
    const rules =
      "#landing .splash.pokemon-forever-splash{font-size:12cqw;white-space:normal;width:100%;box-sizing:border-box;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;line-height:1;left:50%;right:auto;transform:translateX(-50%)}" +
      "#landing .files{display:none!important}" +
      "#landing .content-overview{padding:clamp(64px,9vw,130px) var(--gutter);background:var(--deep);color:#f4f1e8;border-top:6px solid #2a4f9e}" +
      "#landing .content-overview .co-head{max-width:780px;margin-bottom:48px}" +
      "#landing .content-overview .co-head small{font:800 14px/1 var(--dv-font);text-transform:uppercase;letter-spacing:.1em;color:var(--gold);margin-bottom:14px;display:block}" +
      "#landing .content-overview h2{color:#fff}" +
      "#landing .content-overview h2 em{color:var(--gold);font-style:normal;display:block;margin-top:.12em}" +
      "#landing .content-overview .co-head p{color:#b8c7e4;margin-top:20px;font-size:clamp(17px,1.5vw,20px);max-width:52ch}" +
      "#landing .content-overview .co-stats{display:grid;grid-template-columns:repeat(4,1fr);gap:24px 20px;text-align:center;background:var(--navy);border-radius:20px;padding:32px 24px;margin-bottom:40px;box-shadow:0 12px 32px #070d1a66}" +
      "#landing .content-overview .co-stats>div{min-width:0;container-type:inline-size}" +
      "#landing .content-overview .co-stats b{font:800 clamp(28px,16cqi,64px)/1 var(--dv-font);color:var(--gold);font-variant-numeric:tabular-nums;display:block}" +
      "#landing .content-overview .co-stats span{color:#cfdcf5;margin-top:8px;font-size:15px;display:block}" +
      "#landing .content-overview .co-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:22px}" +
      "#landing .content-overview .co-grid article{background:#162344;border:1px solid #2b4270;border-radius:18px;padding:24px;box-shadow:0 6px 18px #070d1a40}" +
      "#landing .content-overview .co-grid h3{font:800 21px/1.2 var(--dv-font);color:var(--gold);margin:0 0 10px}" +
      "#landing .content-overview .co-grid p{color:#d7e1f4;font-size:15.5px;line-height:1.55}" +
      "@media (max-width:960px){#landing .content-overview .co-grid{grid-template-columns:repeat(2,1fr)}}" +
      "@media (max-width:700px){#landing .content-overview .co-stats{grid-template-columns:repeat(2,1fr)}#landing .content-overview .co-grid{grid-template-columns:1fr}}";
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