// The comment box, and the whole of it: swapping to giscus, or turning comments off, is this one
// file. utterances turns a comment into an issue in the repository named below, through an OAuth
// service utterances runs; a commenter signs in with a GitHub account, and the app has to be
// installed on that repository once, by its owner.
(function (global) {
  "use strict";

  var CONFIG = {
    provider: "utterances",
    repo: "irvan-putra/semat",
    issueTerm: "pathname",
    label: "feedback",
    theme: "github-light",
  };

  /**
   * Puts the comment box in the page's first [data-feedback] element, when the page has one and
   * a provider is configured. Returns the script it added, or null when it added nothing.
   * @param {Document} doc
   * @param {{provider: string, repo: string, issueTerm: string, label: string, theme: string}} config
   */
  function mount(doc, config) {
    var box = doc.querySelector("[data-feedback]");
    if (!box) return null;
    if (config.provider === "none") return null;
    var script = doc.createElement("script");
    script.src = "https://utteranc.es/client.js";
    script.setAttribute("repo", config.repo);
    script.setAttribute("issue-term", config.issueTerm);
    script.setAttribute("label", config.label);
    script.setAttribute("theme", config.theme);
    script.setAttribute("crossorigin", "anonymous");
    script.async = true;
    box.appendChild(script);
    return script;
  }

  global.sematFeedback = { config: CONFIG, mount: mount };
  if (global.document) mount(global.document, CONFIG);
})(globalThis);
