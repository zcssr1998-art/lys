(function () {
  var CDN = "https://ios03shevstxq.rwojrajy.cn";
  var hls = null;
  var video = null;

  function ensureVideo() {
    if (video) return video;
    video = document.createElement("video");
    video.id = "dVideo";
    video.controls = true;
    video.playsInline = true;
    video.setAttribute("playsinline", "");
    video.style.width = "100%";
    video.style.maxHeight = "60vh";
    video.style.background = "#000";
    video.style.borderRadius = "8px";
    var overlay = document.getElementById("detailOverlay");
    var play = document.getElementById("dPlay");
    if (overlay) {
      if (play) overlay.insertBefore(video, play);
      else overlay.appendChild(video);
    }
    return video;
  }

  function playVideo(v) {
    if (!v || !v.sourceURL) return;
    var vid = ensureVideo();
    var src = CDN + v.sourceURL;
    if (window.Hls && Hls.isSupported()) {
      try {
        if (!hls) hls = new Hls({ enableWorker: false });
        hls.loadSource(src);
        hls.attachMedia(vid);
        hls.on(Hls.Events.MANIFEST_PARSED, function () {
          document.title = "HLS-MANIFEST-OK levels=" + (hls.levels ? hls.levels.length : 0);
          vid.addEventListener("playing", function(){ document.title = "HLS-PLAYING t=" + Math.round(vid.currentTime*10)/10; });
          var p = vid.play();
          if (p && p.catch) p.catch(function () {});
        });
        hls.on(Hls.Events.ERROR, function (_e, data) {
          if (data && data.fatal) {
            try { vid.src = src; vid.play().catch(function () {}); } catch (x) {}
          }
        });
      } catch (e) {
        try { vid.src = src; vid.play().catch(function () {}); } catch (x) {}
      }
    } else if (vid.canPlayType("application/vnd.apple.mpegurl")) {
      vid.src = src;
      var p2 = vid.play();
      if (p2 && p2.catch) p2.catch(function () {});
    }
  }

  var origOpen = window.openDetail;
  if (typeof origOpen === "function") {
    window.openDetail = function (v) {
      origOpen(v);
      playVideo(v);
    };
  }

  // self-test: ?play=0 auto-opens first card
  if (location.search.indexOf("play=") >= 0) {
    document.addEventListener("DOMContentLoaded", function () {
      setTimeout(function () {
        var card = document.querySelector("#grid .item");
        if (card) { document.title = "SELFTEST-CLICK"; card.click(); setTimeout(function(){ document.title += " VIDEO=" + (document.getElementById("dVideo") ? "YES" : "NO"); }, 3000); }
      }, 800);
    });
  }
})();

