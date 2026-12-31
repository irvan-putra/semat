// The prompt block on the guide page, copied with one press. The text is already on the page, so
// nothing is fetched and nothing is generated: the button reads the block beside it and puts it on
// the clipboard. A browser that refuses the clipboard gets the text selected instead, which is the
// same thing one keystroke later rather than a button that appears to do nothing.
(function (global) {
  "use strict";

  /**
   * @param {Document} doc
   * @param {{writeText?: (text: string) => Promise<void>}} [clipboard]
   */
  function wire(doc, clipboard) {
    if (!doc) return;
    var buttons = doc.querySelectorAll("[data-copy]");
    var board =
      clipboard === undefined || clipboard === null
        ? global.navigator && global.navigator.clipboard
        : clipboard;
    for (var at = 0; at < buttons.length; at += 1) {
      wireOne(doc, buttons[at], board);
    }
  }

  /**
   * @param {Document} doc
   * @param {HTMLElement} button
   * @param {{writeText?: (text: string) => Promise<void>} | undefined} board
   */
  function wireOne(doc, button, board) {
    button.addEventListener("click", function () {
      var block = doc.getElementById(button.getAttribute("data-copy"));
      if (block === null) return;
      var text = block.textContent;
      var said = button.textContent;
      var done = function (label) {
        button.textContent = label;
        global.setTimeout(function () {
          button.textContent = said;
        }, 2000);
      };
      if (board === undefined || board.writeText === undefined) {
        select(doc, block);
        done("Select the text above");
        return;
      }
      board.writeText(text).then(
        function () {
          done("Copied");
        },
        function () {
          select(doc, block);
          done("Select the text above");
        },
      );
    });
  }

  /**
   * @param {Document} doc
   * @param {HTMLElement} block
   */
  function select(doc, block) {
    if (doc.createRange === undefined || global.getSelection === undefined)
      return;
    var range = doc.createRange();
    range.selectNodeContents(block);
    var selection = global.getSelection();
    if (selection !== null) {
      selection.removeAllRanges();
      selection.addRange(range);
    }
  }

  // Named so a test can wire a document it made up: the button is the whole behaviour, and a real
  // browser is not needed to see what pressing it does.
  global.sematCopy = { wire: wire };

  wire(global.document);
})(typeof window === "undefined" ? globalThis : window);
