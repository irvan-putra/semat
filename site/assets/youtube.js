// The player on a video's page. A page nobody plays should send nothing to YouTube, so the player
// is not in the page at all until a reader presses the button: then this swaps the button for an
// iframe on the no-cookie host, without autoplay, and the reader presses YouTube's own play.
//
// With scripts off the button does nothing and the page's own link is the way to the video.
(function () {
  "use strict";

  var HOST = "https://www.youtube-nocookie.com/embed/";

  /**
   * The frame for one video: the no-cookie host, no autoplay, and the id written by the page rather
   * than by the reader.
   * @param {string} id
   */
  function frame(id, doc) {
    var page = doc || document;
    var iframe = page.createElement("iframe");
    iframe.src = HOST + encodeURIComponent(id);
    iframe.title = "The video";
    iframe.setAttribute("allowfullscreen", "");
    iframe.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
    iframe.setAttribute("width", "560");
    iframe.setAttribute("height", "315");
    return iframe;
  }

  /**
   * Replace the button inside one embed with the frame, once.
   * @param {Element} embed
   */
  function play(embed, doc) {
    var id = embed.getAttribute("data-youtube-id");
    if (!id) return;
    embed.textContent = "";
    embed.appendChild(frame(id, doc));
  }

  function start() {
    var page = document;
    var buttons = page.querySelectorAll("[data-youtube-play]");
    Array.prototype.forEach.call(buttons, function (button) {
      button.addEventListener("click", function () {
        var embed = button.closest ? button.closest(".embed") : null;
        if (embed) play(embed, page);
      });
    });
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { frame: frame, play: play, start: start };
  }
  if (typeof document !== "undefined" && document !== null) start();
})();
