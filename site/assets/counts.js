// The open counter. It needs a service that can count a click from a static page, and none is
// chosen yet, so with provider "none" the line stays hidden rather than showing a number nobody
// measured. Choosing the service is #2 in the README roadmap; until then this file is the seam,
// and pointing it at one is a change here and nowhere else.
(function (global) {
  "use strict";

  var CONFIG = {
    provider: "none",
    endpoint: "",
  };

  /**
   * Fills the page's counter line with the number the service reports, and shows it. Returns the
   * count, or null when there is nothing to fill or nothing configured.
   * @param {Document} doc
   * @param {{provider: string, endpoint: string}} config
   * @param {(url: string) => Promise<{json: () => Promise<{count: number}>}>} doFetch
   */
  function mount(doc, config, doFetch) {
    var line = doc.querySelector("[data-count-key]");
    if (!line) return null;
    if (config.provider === "none") return null;
    var key = line.getAttribute("data-count-key");
    return doFetch(config.endpoint + encodeURIComponent(key))
      .then(function (response) {
        return response.json();
      })
      .then(function (body) {
        line.querySelector("[data-count]").textContent = String(body.count);
        line.hidden = false;
        return body.count;
      });
  }

  global.sematCounts = { config: CONFIG, mount: mount };
  if (global.document) mount(global.document, CONFIG, global.fetch);
})(globalThis);
