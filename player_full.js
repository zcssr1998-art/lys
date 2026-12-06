/* ============ lys 全屏播放器（黄果同款）============
   用法：LYSPlayer.open(list, idx)   list = 视频对象数组，idx = 起始下标
   依赖全局：U(p) decodeCover(url) fmtTime(s) fmtCount(n) esc(s)，以及 hls.min.js
*/
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var PL = null, VID = null, HLS = null, LIST = [], IDX = 0, MODE = "", SRC = "", SPIN = false;
  var OPT = { hideTimer: 0, seekDragging: false, holdT: 0, holding: false, spdBack: 1, gT: 0, nextT: 0, tickT: 0 };
  var SPDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
  var SPD = 1;
  var KEEPUI = /[?&]ui/.test(location.search);   /* 截图/排查用：控件常显 */

  function store(k, v) {
    try {
      if (v === undefined) return localStorage.getItem(k);
      localStorage.setItem(k, v);
    } catch (e) { return null; }
    return v;
  }
  function fmtT(s) {
    s = Math.max(0, Number(s) || 0) | 0;
    var h = (s / 3600) | 0, m = ((s % 3600) / 60) | 0, ss = s % 60, p = function (x) { return String(x).padStart(2, "0"); };
    return h > 0 ? h + ":" + p(m) + ":" + p(ss) : m + ":" + p(ss);
  }

  /* ---------- 构建 DOM ---------- */
  function build() {
    if (PL) return;
    PL = document.createElement("div");
    PL.id = "pl";
    PL.innerHTML =
      '<div class="wrap">' +
        '<video id="plVid" playsinline webkit-playsinline x5-playsinline="true" x5-video-player-type="h5" x5-video-player-fullscreen="true" airplay="allow" preload="metadata"></video>' +
        '<div class="top"><button id="plBack">‹</button><div class="nm" id="plName"></div><button id="plInfo">☰</button></div>' +
        '<button class="big-play" id="plBig">▶</button>' +
        '<div class="spin-c" id="plSpin"><div class="spn"></div></div>' +
        '<div class="gtoast" id="plToast"></div>' +
        '<div class="spdbox" id="plSpdBox"><div class="ttl">播放速度</div><div class="it" id="plSpdList">' +
          '<button data-s="0.75">0.75×<i>慢</i></button>' +
          '<button data-s="1">1.0×<i>正常</i></button>' +
          '<button data-s="1.25">1.25×</button>' +
          '<button data-s="1.5">1.5×<i>快</i></button>' +
          '<button data-s="2">2.0×<i>更快</i></button>' +
          '<button data-s="0.5" style="margin-top:3px">0.5×<i>很慢</i></button>' +
        '</div></div>' +
        '<div class="ctr">' +
          '<div class="line"><span class="tm" id="plCur">0:00</span>' +
            '<input class="sk" id="plSk" type="range" min="0" max="1000" value="0" step="1">' +
            '<span class="tm" id="plDur">0:00</span></div>' +
          '<div class="btns">' +
            '<button id="plPrev" title="上一个">⏮ 上一个</button>' +
            '<button id="plNextBtn" title="下一个">下一个 ⏭</button>' +
            '<button class="spd" id="plSpdBtn">1.0×</button>' +
            '<button class="fs" id="plFs">⛶</button>' +
          '</div>' +
        '</div>' +
        '<div class="nx" id="plNext"><div class="a" id="plNextT">即将播放下一个</div>' +
          '<div class="b"><button class="y" id="plNextY">立即播放</button><button class="n" id="plNextN">取消</button></div></div>' +
        '<div class="err" id="plErr"><div class="c"><div class="t" id="plErrT">播放失败</div>' +
          '<div class="s" id="plErrS"></div><div class="a"><button id="plRetry">重试</button>' +
          '<button class="p" id="plNative">换播放器</button></div></div></div>' +
        '<div class="infobox" id="plBox"><div class="hd">视频信息 <span id="plBoxClose">收起 ▾</span></div>' +
          '<img class="cov" id="plCov" alt=""><div class="ttl2" id="plTitle2"></div>' +
          '<div class="meta2" id="plMeta2"></div><div class="tg2" id="plTags"></div></div>' +
      '</div>';
    document.body.appendChild(PL);
    VID = $("plVid");
    bind();
    setSpd(Number(store("lys.spd")) || 1, true);
  }

  function spin(on) { var s = $("plSpin"); if (s) s.classList.toggle("on", !!on); SPIN = !!on; }
  function toast(txt) {
    var g = $("plToast");
    if (!g) return;
    g.textContent = txt; g.classList.add("on");
    clearTimeout(OPT.gT); OPT.gT = setTimeout(function () { g.classList.remove("on"); }, 1200);
  }
  function showCtl() {
    var p = PL; if (!p) return;
    p.classList.remove("hide-ctl");
    clearTimeout(OPT.hideTimer);
    if (KEEPUI) return;
    OPT.hideTimer = setTimeout(function () { if (VID && !VID.paused) p.classList.add("hide-ctl"); }, 2800);
  }
  function errShow(t, s, canNative) {
    spin(false);
    $("plErrT").textContent = t;
    $("plErrS").textContent = s || "";
    $("plNative").style.display = canNative ? "" : "none";
    $("plErr").classList.add("on");
  }
  function errHide() { $("plErr").classList.remove("on"); }

  function hlsErrText(d) {
    d = String(d || "");
    if (/manifestLoad/i.test(d)) return "播放清单加载失败（线路或防盗链问题）";
    if (/manifestParsed|manifestIncompatibleCodecs/i.test(d)) return "播放清单解析失败（线路返回异常）";
    if (/levelLoad/i.test(d)) return "码率清单加载失败";
    if (/fragLoad|fragParsing/i.test(d)) return "视频分片加载失败";
    if (/keyLoad/i.test(d)) return "解密密钥加载失败";
    if (/bufferAppend/i.test(d)) return "视频解码失败（该编码不被支持）";
    if (/bufferStalled/i.test(d)) return "缓冲卡住，网速不够";
    if (/networkError/i.test(d)) return "网络错误，视频流拉取失败";
    return "播放出错：" + (d || "未知原因");
  }
  function destroyHls() { if (HLS) { try { HLS.destroy(); } catch (e) {} HLS = null; } }

  function useHls(src) {
    MODE = "hls";
    if (!window.Hls || !Hls.isSupported()) { useNative(src); return; }
    destroyHls();
    var H = window.Hls;
    HLS = new H({
      enableWorker: true, lowLatencyMode: false,
      maxBufferLength: 24, maxMaxBufferLength: 48,
      manifestLoadingTimeOut: 20000, manifestLoadingMaxRetry: 3,
      fragLoadingTimeOut: 30000, fragLoadingMaxRetry: 4, fragLoadingRetryDelay: 700
    });
    HLS.attachMedia(VID);
    HLS.on(H.Events.MANIFEST_PARSED, function () {
      spin(false); resumeSeek();
      var p = VID.play();
      if (p && p.catch) p.catch(function () { syncBig(); });
    });
    HLS.on(H.Events.ERROR, function (_, d) {
      if (!d || !d.fatal) return;
      var t = String(d.details || d.type || "");
      if (/(manifest|level|frag|Load|network)/i.test(t) && MODE !== "native") {
        toast("换用系统播放器重试"); useNative(SRC); return;
      }
      spin(false); errShow("播放失败", hlsErrText(t), true);
    });
    HLS.loadSource(src);
  }
  function useNative(src) {
    MODE = "native";
    destroyHls();
    try { VID.src = src; VID.load(); var p = VID.play(); if (p && p.catch) p.catch(function () { syncBig(); }); } catch (e) { errShow("播放失败", String(e.message || e), false); }
  }

  function resumeSeek() {
    try {
      var p = JSON.parse(store("lys.pos") || "null");
      var cur = LIST[IDX];
      if (!p || !cur || p.id !== cur.i) return;
      var t = parseFloat(store("lys.t") || "0");
      if (t > 5 && t < ((VID.duration || 1e9) - 15) && Math.abs(VID.currentTime - t) > 10) {
        VID.currentTime = t;
        toast("从 " + fmtT(t) + " 继续");
      }
    } catch (e) {}
  }
  function savePos(v) { try { store("lys.pos", JSON.stringify({ id: v.i, t: v.t || "" })); } catch (e) {} }

  function paintSk() {
    var el = $("plSk"); if (!el) return;
    var d = VID.duration || 0, cur = VID.currentTime || 0;
    var pct = d ? Math.min(100, Math.max(0, cur / d * 100)) : 0, buf = pct;
    try { if (VID.buffered && VID.buffered.length && d) buf = Math.min(100, Math.max(pct, VID.buffered.end(VID.buffered.length - 1) / d * 100)); } catch (e) {}
    el.style.setProperty("--p", pct.toFixed(2) + "%");
    el.style.setProperty("--b", buf.toFixed(2) + "%");
  }
  function syncBig() {
    var b = $("plBig"); if (!b) return;
    b.textContent = VID.paused ? "▶" : "❚❚";
    b.classList.toggle("show", VID.paused);
  }
  function setSpd(v, silent) {
    SPD = v || 1;
    try { VID.playbackRate = SPD; } catch (e) {}
    store("lys.spd", String(SPD));
    var btn = $("plSpdBtn");
    if (btn) btn.textContent = (SPD === 1 ? "1.0" : String(SPD)) + "×";
    var bs = $("plSpdList") ? $("plSpdList").querySelectorAll("[data-s]") : [];
    for (var i = 0; i < bs.length; i++) bs[i].classList.toggle("cur", Number(bs[i].dataset.s) === SPD);
    if (!silent) toast(SPD === 1 ? "正常速度" : SPD + " 倍速");
  }
  function toFull() {
    try {
      if (typeof VID.webkitEnterFullscreen === "function") { VID.webkitEnterFullscreen(); return; }
      if (typeof PL.requestFullscreen === "function") { PL.requestFullscreen().catch(function () {}); return; }
      if (typeof VID.requestFullscreen === "function") VID.requestFullscreen().catch(function () {});
    } catch (e) {}
  }

  /* ---------- 打开 / 关闭 ---------- */
  function open(list, idx) {
    build();
    LIST = (list || []).filter(Boolean);
    if (!LIST.length) return;
    IDX = Math.max(0, Math.min(idx | 0, LIST.length - 1));
    play();
  }
  function play() {
    var v = LIST[IDX];
    if (!v) return;
    errHide(); spin(true);
    PL.classList.add("on");
    PL.classList.remove("hide-ctl");
    document.body.style.overflow = "hidden";
    $("plName").textContent = v.t || "";
    $("plTitle2").textContent = v.t || "";
    $("plMeta2").textContent = fmtCount(v.n || 0) + "次播放 · 时长 " + fmtTime(v.p || 0) + (v.u ? " · " + v.u : "") + " · " + (IDX + 1) + "/" + LIST.length;
    $("plTags").innerHTML = (v.g || []).map(function (t) { return "<b>" + esc(t) + "</b>"; }).join("");
    $("plPrev").disabled = IDX <= 0;
    $("plNextBtn").disabled = IDX >= LIST.length - 1;
    $("plNext").classList.remove("on");
    $("plSpdBox").classList.remove("on");
    $("plBox").classList.remove("on");
    clearTimeout(OPT.nextT);
    $("plCov").removeAttribute("src");
    if (v.c) {
      var c0 = U(v.c);
      decodeCover(c0).then(function (u) { $("plCov").src = u; VID.poster = u; });
    }
    savePos(v);
    destroyHls();
    try { VID.removeAttribute("src"); VID.load(); } catch (e) {}
    SRC = v.s ? U(v.s) : "";
    if (!SRC) { spin(false); errShow("没有片源", "这条视频没有可用的播放地址。", false); return; }
    setSpd(SPD, true);
    useHls(SRC);
  }
  function close() {
    if (!PL) return;
    PL.classList.remove("on");
    destroyHls();
    try { VID.pause(); VID.removeAttribute("src"); VID.load(); } catch (e) {}
    document.body.style.overflow = "";
    spin(false);
  }
  function go(delta) {
    var n = IDX + delta;
    if (n < 0) { toast("已经是第一个"); return; }
    if (n >= LIST.length) { toast("已经是最后一个"); return; }
    IDX = n; play();
  }

  /* ---------- 事件绑定 ---------- */
  function bind() {
    var wrap = PL.querySelector(".wrap");

    $("plBack").onclick = function (e) { e.stopPropagation(); close(); };
    $("plInfo").onclick = function (e) { e.stopPropagation(); showCtl(); $("plBox").classList.toggle("on"); };
    $("plBoxClose").onclick = function () { $("plBox").classList.remove("on"); };
    $("plBig").onclick = function (e) {
      e.stopPropagation();
      if (VID.paused) { var p = VID.play(); if (p && p.catch) p.catch(function () {}); }
      else VID.pause();
    };
    $("plPrev").onclick = function (e) { e.stopPropagation(); go(-1); };
    $("plNextBtn").onclick = function (e) {
      e.stopPropagation();
      var b = $("plNextBtn"); b.textContent = "下一个 ⏭";
      go(1);
    };
    $("plFs").onclick = function (e) { e.stopPropagation(); toFull(); };
    $("plSpdBtn").onclick = function (e) { e.stopPropagation(); showCtl(); $("plSpdBox").classList.toggle("on"); };
    $("plSpdList").addEventListener("click", function (e) {
      var b = e.target.closest("[data-s]"); if (!b) return;
      e.stopPropagation(); setSpd(Number(b.dataset.s)); $("plSpdBox").classList.remove("on");
    });
    $("plRetry").onclick = function (e) { e.stopPropagation(); errHide(); play(); };
    $("plNative").onclick = function (e) { e.stopPropagation(); errHide(); if (SRC) useNative(SRC); };
    $("plNextY").onclick = function (e) { e.stopPropagation(); clearTimeout(OPT.nextT); $("plNext").classList.remove("on"); go(1); };
    $("plNextN").onclick = function (e) { e.stopPropagation(); clearTimeout(OPT.nextT); $("plNext").classList.remove("on"); };

    PL.addEventListener("click", function (e) {
      if (e.target.closest(".ctr") || e.target.closest(".top") || e.target.closest(".spdbox") ||
          e.target.closest(".err") || e.target.closest(".nx") || e.target.closest(".infobox") ||
          e.target.closest(".big-play")) return;
      if (PL.classList.contains("hide-ctl")) showCtl(); else PL.classList.add("hide-ctl");
    });

    /* 进度条 */
    var sk = $("plSk");
    sk.addEventListener("input", function () { OPT.seekDragging = true; });
    sk.addEventListener("change", function () {
      if (VID.duration) VID.currentTime = (Number(this.value) / 1000) * VID.duration;
      OPT.seekDragging = false; showCtl();
    });
    sk.addEventListener("pointerup", function () { OPT.seekDragging = false; });

    /* 长按 2 倍速 */
    wrap.addEventListener("pointerdown", function (e) {
      if (e.target.closest("button") || e.target.closest(".ctr") || e.target.closest(".top") ||
          e.target.closest(".infobox") || e.target.closest(".spdbox") || e.target.closest(".err")) return;
      clearTimeout(OPT.holdT);
      OPT.holdT = setTimeout(function () {
        if (VID.paused) return;
        OPT.holding = true; OPT.spdBack = SPD;
        try { VID.playbackRate = 2; } catch (e) {}
        toast("2× 快放中");
      }, 380);
    });
    function endHold() {
      clearTimeout(OPT.holdT);
      if (OPT.holding) { OPT.holding = false; try { VID.playbackRate = SPD; } catch (e) {} $("plToast").classList.remove("on"); }
    }
    wrap.addEventListener("pointerup", endHold);
    wrap.addEventListener("pointercancel", endHold);
    wrap.addEventListener("pointerleave", endHold);

    /* 视频事件 */
    VID.addEventListener("play", function () { syncBig(); showCtl(); });
    VID.addEventListener("pause", function () { syncBig(); });
    VID.addEventListener("playing", function () { spin(false); syncBig(); });
    VID.addEventListener("canplay", function () { spin(false); });
    VID.addEventListener("waiting", function () { spin(true); });
    VID.addEventListener("loadedmetadata", function () {
      $("plDur").textContent = fmtT(VID.duration);
      paintSk();
      if (MODE === "native") resumeSeek();
    });
    VID.addEventListener("progress", paintSk);
    VID.addEventListener("timeupdate", function () {
      if (OPT.seekDragging) return;
      $("plCur").textContent = fmtT(VID.currentTime);
      if (VID.duration) $("plSk").value = String(Math.round(VID.currentTime / VID.duration * 1000));
      paintSk();
    });
    VID.addEventListener("ended", function () {
      if (IDX >= LIST.length - 1) { toast("已经是最后一个"); return; }
      $("plNextT").textContent = "即将播放：" + (LIST[IDX + 1].t || "下一个");
      $("plNext").classList.add("on");
      clearTimeout(OPT.nextT);
      OPT.nextT = setTimeout(function () { $("plNext").classList.remove("on"); go(1); }, 6000);
    });
    VID.addEventListener("error", function () {
      var m = "";
      try {
        var c = VID.error && VID.error.code;
        m = c === 2 ? "网络异常，视频数据加载失败" : c === 3 ? "视频解码失败（浏览器不支持该编码）" : c === 4 ? "当前浏览器不支持该视频格式" : "播放器报错";
      } catch (e) {}
      if (MODE === "native" && window.Hls && Hls.isSupported()) { toast("换用 hls.js 重试"); useHls(SRC); return; }
      spin(false); errShow("播放失败", m, true);
    });

    /* 每 5 秒记进度 */
    OPT.tickT = setInterval(function () {
      try {
        if (!VID || VID.paused || !LIST[IDX]) return;
        if (VID.currentTime > 5) {
          var p = JSON.parse(store("lys.pos") || "null");
          if (p && p.id === LIST[IDX].i) store("lys.t", String(Math.floor(VID.currentTime)));
        }
      } catch (e) {}
    }, 5000);

    /* 键盘（桌面调试用） */
    document.addEventListener("keydown", function (e) {
      if (!PL || !PL.classList.contains("on")) return;
      if (e.key === "Escape") close();
      else if (e.key === " ") { e.preventDefault(); if (VID.paused) VID.play().catch(function () {}); else VID.pause(); }
      else if (e.key === "ArrowRight") VID.currentTime = Math.min((VID.duration || 0), VID.currentTime + 5);
      else if (e.key === "ArrowLeft") VID.currentTime = Math.max(0, VID.currentTime - 5);
    });
  }

  window.LYSPlayer = { open: open, close: close, next: function () { go(1); }, prev: function () { go(-1); } };
})();
