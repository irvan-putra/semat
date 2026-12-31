// The thumbnail and the icon on a card are the linked page's own: they are loaded from the
// address the page gives for them, and nothing is ever copied into this repository.
//
// What the page gives is not always there. An image that 404s, that the page no longer serves, or
// that the reader's network refuses would otherwise leave a broken icon or an empty box on the
// card, which looks like the board's fault. So an image that fails is removed: what is left is
// the plain card, exactly as it would be for an entry whose page gave no image at all.
(function (global) {
  "use strict";

  /**
   * Removes one image that will not load.
   * @param {any} image
   */
  function drop(image) {
    image.remove();
  }

  /**
   * Watches every image the page marks as droppable, and drops the ones that fail. An image that
   * had already failed before this ran fires no error event here, so it is checked as well: a
   * complete image with no width is one the browser could not load.
   * @param {Document} doc
   */
  function watch(doc) {
    var images = doc.querySelectorAll("[data-drop-if-broken]");
    Array.prototype.forEach.call(images, function (image) {
      if (image.complete && image.naturalWidth === 0) {
        drop(image);
        return;
      }
      image.addEventListener("error", function () {
        drop(image);
      });
    });
    return images.length;
  }

  global.sematImages = { drop: drop, watch: watch };
  if (global.document) watch(global.document);
})(globalThis);
