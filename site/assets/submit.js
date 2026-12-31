// The form's title, filled from the link.
//
// GitHub's new-issue screen will not submit without a title, and a person who has just pasted a
// link should not have to type one. The title is the link itself: it is honest, it is easy to find
// in a list, and the workflow replaces it with the page's own title when it writes the entry.
//
// No script is needed for the form to work. Without this one the title arrives empty, GitHub asks
// for it, and the person types one, which is the old behaviour; what the workflow refuses is the
// template's own "[link]", which only a submission that did not come through this page carries.
(function (global) {
  "use strict";

  /**
   * The link, as the title, whenever the link changes and again on submit.
   * @param {Document} doc
   */
  function start(doc) {
    var form = doc.querySelector("form[data-submit]");
    if (!form) return null;
    var link = form.querySelector('input[name="url"]');
    var title = form.querySelector('input[name="title"]');
    if (!link || !title) return null;
    var fill = function () {
      title.value = link.value.trim();
    };
    link.addEventListener("input", fill);
    form.addEventListener("submit", fill);
    fill();
    return title.value;
  }

  global.sematSubmit = { start: start };
  if (global.document) start(global.document);
})(globalThis);
