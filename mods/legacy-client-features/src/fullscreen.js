(() => {
  const buttonId = "legacy-fullscreen-button";
  const styleId = "legacy-fullscreen-style";

  function refresh(button) {
    const active = Boolean(document.fullscreenElement);
    button.textContent = active ? "Exit fullscreen" : "Fullscreen";
    button.setAttribute("aria-label", button.textContent);
    button.setAttribute("aria-pressed", String(active));
    button.disabled = document.fullscreenEnabled === false
      || typeof document.documentElement.requestFullscreen !== "function";
  }

  function mount() {
    const menu = document.getElementById("menubar");
    if (!menu || document.getElementById(buttonId)) return;

    const button = document.createElement("button");
    button.id = buttonId;
    button.type = "button";
    button.title = "Fullscreen";
    button.style.cssText = "font:inherit;cursor:pointer;";
    button.addEventListener("click", async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen?.();
        else await document.documentElement.requestFullscreen?.();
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