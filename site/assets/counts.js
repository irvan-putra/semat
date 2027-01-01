// The counter. GoatCounter counts two things per entry: the visit to the entry's page, and the
// click on its link. The board reads both numbers back from GoatCounter's public counter route
// and shows them on the entry page, so the two are counted where a reader can see them and
// nowhere else.
//
// The site code is "vanipy", for https://vanipy.goatcounter.com. While it is empty nothing is
// counted and the numbers stay hidden, rather than rendering a zero nobody measured, and that is
// also what happens while the site's "Allow adding visitor counts on your website" setting is off:
// the counter route answers 403, both reads fail, and the line stays hidden.
//
// The visit is counted on the entry's own path (/entry/<slug>/), not on the address the board is
// served from, so the same entry counts the same whether it is read at vanipy.com/semat/ or at
// irvan-putra.github.io/semat/. The click is counted by the link's data-goatcounter-click, which
// the page carries as /entry/<slug>/click.
//
// Two things the numbers are not: they are cached by GoatCounter for about four hours, so the
// figure on the page is the figure from the last update, not from a minute ago; and a click is
// sent as the browser leaves the page, so one can occasionally be lost. The README says both.
(function (global) {
  "use strict";

  var CONFIG = {
    code: "vanipy",
    script: "https://gc.zgo.at/count.js",
  };

  /**
   * The public counter route for one path.
   * @param {{code: string}} config
   * @param {string} path
   */
  function counterUrl(config, path) {
    return (
      "https://" + config.code + ".goatcounter.com/counter/" + path + ".json"
    );
  }

  /**
   * One number from the public counter route, or null when it cannot be read: a counter that is
   * not switched on, or a request that failed, hides the numbers rather than showing a wrong one.
   * @param {(url: string) => Promise<{json: () => Promise<{count: string}>}>} doFetch
   * @param {string} url
   */
  function readCount(doFetch, url) {
    return doFetch(url)
      .then(function (response) {
        return response.json();
      })
      .then(function (body) {
        return Number(body.count);
      })
      .catch(function () {
        return null;
      });
  }

  /**
   * The counter line on this page, or null when the page has none or no site code is set.
   * @param {Document} doc
   * @param {{code: string}} config
   */
  function lineFor(doc, config) {
    if (config.code === "") return null;
    return doc.querySelector("[data-count-key]");
  }

  /**
   * Fills both numbers and shows them. Returns them, or null when there is nothing to fill or
   * nothing could be read.
   * @param {Document} doc
   * @param {{code: string}} config
   * @param {(url: string) => Promise<{json: () => Promise<{count: string}>}>} doFetch
   */
  function mount(doc, config, doFetch) {
    var line = lineFor(doc, config);
    if (!line) return null;
    var key = line.getAttribute("data-count-key");
    return Promise.all([
      readCount(doFetch, counterUrl(config, key)),
      readCount(doFetch, counterUrl(config, key + "/click")),
    ]).then(function (counts) {
      var opens = counts[0];
      var clicks = counts[1];
      if (opens === null || clicks === null) return null;
      line.querySelector('[data-count="opens"]').textContent = String(opens);
      line.querySelector('[data-count="clicks"]').textContent = String(clicks);
      line.hidden = false;
      return { clicks: clicks, opens: opens };
    });
  }

  /**
   * Starts GoatCounter on an entry page, with the visit counted on the entry's own path.
   * Returns the script it added, or null when nothing is configured or the page has no entry.
   * @param {Document} doc
   * @param {any} global
   * @param {{code: string, script: string}} config
   */
  function start(doc, global, config) {
    var line = lineFor(doc, config);
    if (!line) return null;
    var key = line.getAttribute("data-count-key");
    global.goatcounter = { path: "/" + key + "/" };
    var script = doc.createElement("script");
    script.src = config.script;
    script.setAttribute(
      "data-goatcounter",
      "https://" + config.code + ".goatcounter.com/count",
    );
    script.async = true;
    doc.body.appendChild(script);
    return script;
  }

  global.sematCounts = { config: CONFIG, mount: mount, start: start };
  if (global.document) {
    start(global.document, global, CONFIG);
    mount(global.document, CONFIG, global.fetch);
  }
})(globalThis);
