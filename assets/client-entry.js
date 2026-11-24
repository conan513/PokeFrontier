for (const href of ["main.css","landing.css"]) {
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = "/assets/" + href;
  document.head.append(link);
}
import("/assets/main.js");
