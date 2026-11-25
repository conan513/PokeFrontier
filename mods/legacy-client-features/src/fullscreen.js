(() => {
  const buttonId = "legacy-fullscreen-button";

  function fullscreenElement() {
    return document.fullscreenElement ?? document.webkitFullscreenElement ?? null;
  }

  function requestFullscreen() {
    const element = document.documentElement;
    const request = element.requestFullscreen ?? element.webkitRequestFullscreen;
    return request?.call(element);
  }

  function exitFullscreen() {
    const exit = document.exitFullscreen ?? document.webkitExitFullscreen;
    return exit?.call(document);
  }

  function refresh(button) {
    const active = Boolean(fullscreenElement());
    const supported = typeof document.documentElement.requestFullscreen === "function"
      || typeof document.documentElement.webkitRequestFullscreen === "function";
    button.textContent = active ? "Exit fullscreen" : "Fullscreen";
    button.setAttribute("aria-label", button.textContent);
    button.setAttribute("aria-pressed", String(active));
    button.disabled = !supported
      || (document.fullscreenEnabled === false && document.webkitFullscreenEnabled === false);
    button.title = button.disabled && !window.isSecureContext
      ? "Fullscreen requires HTTPS or localhost"
      : button.textContent;
  }

  function mount() {
    const menu = document.getElementById("menubar");
    if (!menu || document.getElementById(buttonId)) return;

    const button = document.createElement("button");
    button.id = buttonId;
    button.type = "button";
    button.title = "Fullscreen";
    button.style.cssText = "position:absolute;top:10px;right:10px;z-index:1;font:inherit;cursor:pointer;";
    button.addEventListener("click", async () => {
      try {
        if (fullscreenElement()) await exitFullscreen();
        else await requestFullscreen();
      } catch {
        refresh(button);
      }
    });
    document.addEventListener("fullscreenchange", () => refresh(button));
    menu.append(button);
    refresh(button);
  }

  mount();
  new MutationObserver(mount).observe(document.documentElement, {
    childList: true,
    subtree: true,
  });
})();