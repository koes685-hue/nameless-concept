/* 물빛동 마을 보드 · 디자인·미디어 팀 · v1 (2026-11-29)
 *
 * 한 장짜리 마을을 코드 SVG로 그린다. 그림 파일·외부 라이브러리 없음.
 * 양식 규칙: 선은 먹색(--ink) 한 가지 굵기(LINE), 면은 토큰 색 7개, 그림자·그라디언트 없음.
 * 상태는 색만으로 보여 주지 않는다: 강 색 + 물고기 수(그림과 숫자) + 연기 개수 + 등대 불빛 줄기 + 글자 라벨.
 *
 *   var svg = Muldong.render(el, {
 *     focus: "factory" | "lighthouse" | null,  // 보는 구역 (다른 구역은 흐리게)
 *     factories: [3, 5, 2, 4],                 // 공장별 생산량 1~5 (공장 수 = 배열 길이, 최대 8)
 *     pollution: 0.0 ~ 1.0,                    // 강 오염 정도 (없으면 factories 합으로 계산)
 *     fish: 12,                                // 하류 물고기 수 (그림은 최대 30마리, 숫자는 그대로)
 *     sign: null | "과징금",                    // 대책 표지판 글자 (강가 공장 라운드 2)
 *     lit: null | true | false,                // 등대 불 (null이면 등대 게임 아님: 불 꺼진 평소 모습)
 *     taxSign: null | "세금",                   // 등대 쪽 대책 표지판 (등대 모금 라운드 2)
 *     labels: true                             // 마을 안 숫자 라벨 표시
 *   });
 *   Muldong.update(svg, state)  // 같은 svg를 새 상태로 다시 그림 (라운드 바뀔 때)
 *
 * 크기: viewBox 1600×900. 교사 화면에서 폭 1100~1280px로 띄우는 것을 기준으로 선 굵기를 맞춤
 * (LINE 3 → 화면에서 약 2.2~2.4px, 무명이 선 2.2와 같음).
 */
(function (root) {
  "use strict";
  var NS = "http://www.w3.org/2000/svg";
  var LINE = 3;
  var W = 1600, H = 900;

  // 마을 색 (tokens.css의 --town-* 와 같은 값. CSS 변수가 있으면 그걸 씀)
  var C = {
    ink: "var(--ink, #1A2233)",
    paper: "var(--town-land, #E8ECDD)",
    field: "var(--town-field, #D9E2C6)",
    water: "#86BFD0",          // 맑은 물 (아래 mix로 오염 색과 섞음)
    dirty: "#7D7A5C",          // 오염된 물
    roof: "var(--town-roof, #C97B5A)",
    wall: "var(--surface, #FFFFFF)",
    light: "var(--town-light, #FFF3C4)", // 등대 불빛. 형광펜 노랑(--mark)과 일부러 다른 연한 크림색
    mute: "var(--muted, #5B6476)"
  };

  function el(tag, attrs, parent) {
    var n = document.createElementNS(NS, tag);
    for (var k in attrs) { if (attrs[k] !== undefined && attrs[k] !== null) { n.setAttribute(k, attrs[k]); } }
    if (parent) { parent.appendChild(n); }
    return n;
  }
  function txt(parent, x, y, s, size, opt) {
    opt = opt || {};
    var t = el("text", { x: x, y: y, "font-size": size, "font-weight": opt.weight || 700, fill: opt.fill || C.ink,
      "text-anchor": opt.anchor || "middle", "font-family": "var(--font-ui, 'IBM Plex Sans KR', sans-serif)",
      "paint-order": "stroke", stroke: opt.halo === false ? "none" : C.paper, "stroke-width": opt.halo === false ? 0 : 8, "stroke-linejoin": "round" }, parent);
    t.textContent = s;
    return t;
  }
  function hex(c) { return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]; }
  function mix(a, b, t) {
    var x = hex(a), y = hex(b);
    return "rgb(" + x.map(function (v, i) { return Math.round(v + (y[i] - v) * t); }).join(",") + ")";
  }
  var ln = { stroke: C.ink, "stroke-width": LINE, "stroke-linejoin": "round", "stroke-linecap": "round" };
  function o(extra) { var r = {}; for (var k in ln) { r[k] = ln[k]; } for (var j in extra) { r[j] = extra[j]; } return r; }

  // 강 중심선 (왼쪽 위 공장 지대 → 오른쪽 아래 바다)
  var RIVER = "M -60 330 C 200 320, 380 360, 560 420 S 860 560, 1000 600 S 1180 650, 1340 640";
  // 바다 (오른쪽)
  var SEA = "M 1290 -20 C 1260 140, 1330 260, 1300 400 S 1260 640, 1320 760 S 1300 880, 1310 920 L 1640 920 L 1640 -20 Z";

  function factory(g, x, y, out, i, k) {
    // 공장: 건물 + 굴뚝 + 연기(생산량만큼) + 강으로 가는 관. (x, y) = 건물 왼쪽 아래, k = 크기
    var f = el("g", { class: "md-factory", "data-i": i, transform: "translate(" + x + " " + y + ") scale(" + k + ")" }, g);
    el("path", o({ d: "M 34 0 V 70", fill: "none", "stroke-width": LINE / k }), f); // 관
    el("path", o({ d: "M 0 0 V -40 L 22 -26 V -40 L 44 -26 V -40 L 66 -26 V 0 Z", fill: C.wall, "stroke-width": LINE / k }), f);
    el("rect", o({ x: 46, y: -74, width: 14, height: 34, fill: C.roof, "stroke-width": LINE / k }), f); // 굴뚝
    for (var j = 0; j < out; j++) { // 연기: 생산량 1개당 하나, 오른쪽 위로 비스듬히
      el("circle", o({ cx: 56 + j * 13, cy: -88 - j * 13, r: 8 + j * 1.2, fill: C.wall, "stroke-width": LINE / k }), f);
    }
    txt(f, 33, -8, String(out), 22, { halo: false });
  }

  function house(g, x, y, s) {
    s = s || 1;
    el("path", o({ d: "M" + x + " " + (y + 26 * s) + " V " + (y + 50 * s) + " H " + (x + 44 * s) + " V " + (y + 26 * s), fill: C.wall }), g);
    el("path", o({ d: "M" + (x - 6 * s) + " " + (y + 28 * s) + " L " + (x + 22 * s) + " " + y + " L " + (x + 50 * s) + " " + (y + 28 * s) + " Z", fill: C.roof }), g);
  }
  function boat(g, x, y, s) {
    s = s || 1;
    el("path", o({ d: "M" + (x - 24 * s) + " " + y + " H " + (x + 24 * s) + " L " + (x + 14 * s) + " " + (y + 12 * s) + " H " + (x - 14 * s) + " Z", fill: C.wall }), g);
    el("path", o({ d: "M" + x + " " + y + " V " + (y - 30 * s) + " L " + (x + 18 * s) + " " + (y - 6 * s) + " Z", fill: C.wall }), g);
  }
  function fishAt(g, x, y, a) {
    var f = el("g", { transform: "translate(" + x + " " + y + ") rotate(" + a + ") scale(1.5)" }, g);
    el("path", o({ d: "M -12 0 C -6 -8, 6 -8, 12 0 C 6 8, -6 8, -12 0 Z M 12 0 L 20 -6 L 20 6 Z", fill: C.wall, "stroke-width": 2 }), f);
    el("circle", { cx: -5, cy: -1, r: 1.8, fill: C.ink }, f);
  }

  function signpost(g, x, y, label) {
    var s = el("g", { class: "md-sign" }, g);
    el("path", o({ d: "M" + x + " " + (y + 10) + " V " + (y + 70), fill: "none" }), s);
    var w = Math.max(120, label.length * 30 + 40);
    el("rect", o({ x: x - w / 2, y: y - 36, width: w, height: 50, rx: 8, fill: C.wall }), s);
    txt(s, x, y - 2, label, 28, { halo: false });
  }

  function lighthouse(g, X, Y, lit, k) {
    var L = el("g", { class: "md-lighthouse", transform: "translate(" + X + " " + Y + ") scale(" + k + ")" }, g);
    var x = 0, y = 0;
    if (lit === true) { // 불빛 줄기 두 갈래 + 빛살 짧은 선 (색 + 모양)
      el("path", o({ d: "M" + x + " " + (y - 112) + " L " + (x - 300) + " " + (y - 190) + " L " + (x - 300) + " " + (y - 70) + " Z", fill: C.light, "stroke-dasharray": "2 10" }), L);
      el("path", o({ d: "M" + x + " " + (y - 112) + " L " + (x + 260) + " " + (y - 180) + " L " + (x + 260) + " " + (y - 60) + " Z", fill: C.light, "stroke-dasharray": "2 10" }), L);
    }
    el("ellipse", o({ cx: x, cy: y + 6, rx: 70, ry: 22, fill: C.field }), L);               // 바위섬
    el("path", o({ d: "M" + (x - 30) + " " + y + " L " + (x - 20) + " " + (y - 96) + " H " + (x + 20) + " L " + (x + 30) + " " + y + " Z", fill: C.wall }), L);
    el("path", o({ d: "M" + (x - 27) + " " + (y - 30) + " H " + (x + 27) + " M" + (x - 24) + " " + (y - 62) + " H " + (x + 24), fill: "none" }), L); // 띠
    el("path", { d: "M" + (x - 27) + " " + (y - 30) + " H " + (x + 27) + " L " + (x + 24) + " " + (y - 46) + " H " + (x - 24) + " Z", fill: C.roof }, L);
    el("path", { d: "M" + (x - 23) + " " + (y - 62) + " H " + (x + 23) + " L " + (x + 21) + " " + (y - 78) + " H " + (x - 21) + " Z", fill: C.roof }, L);
    el("rect", o({ x: x - 18, y: y - 124, width: 36, height: 28, rx: 4, fill: lit === true ? C.light : "#6B7180" }), L); // 등 칸: 켜짐 크림 / 꺼짐 회색
    el("path", o({ d: "M" + (x - 26) + " " + (y - 124) + " L " + x + " " + (y - 146) + " L " + (x + 26) + " " + (y - 124) + " Z", fill: C.roof }), L);
    if (lit === false) { el("path", o({ d: "M" + (x - 10) + " " + (y - 116) + " L " + (x + 10) + " " + (y - 104) + " M" + (x + 10) + " " + (y - 116) + " L " + (x - 10) + " " + (y - 104), fill: "none", stroke: C.wall, "stroke-width": 3 }), L); }
  }

  var clipSeq = 0;
  function draw(svg, st) {
    while (svg.firstChild) { svg.removeChild(svg.firstChild); }
    st = st || {};
    var fac = (st.factories && st.factories.length ? st.factories : [2, 2, 2, 2]).slice(0, 8).map(function (v) { return Math.max(1, Math.min(5, Math.round(v))); });
    var sum = fac.reduce(function (a, b) { return a + b; }, 0);
    var pol = typeof st.pollution === "number" ? st.pollution : Math.max(0, Math.min(1, (sum - fac.length) / (fac.length * 4)));
    var fish = typeof st.fish === "number" ? Math.max(0, Math.round(st.fish)) : Math.round(36 * (1 - pol));
    var labels = st.labels !== false;
    var water = mix(C.water, C.dirty, pol);

    el("rect", { x: 0, y: 0, width: W, height: H, fill: C.paper }, svg);
    // 밭 몇 칸 (마을 바닥 무늬)
    var fl = el("g", {}, svg);
    [[50, 560, 250, 130], [330, 600, 220, 150], [60, 720, 230, 140]].forEach(function (r) {
      el("rect", o({ x: r[0], y: r[1], width: r[2], height: r[3], rx: 10, fill: C.field }), fl);
      el("path", { d: "M" + (r[0] + 20) + " " + (r[1] + r[3] / 2) + " H " + (r[0] + r[2] - 20), stroke: C.ink, "stroke-width": 2, "stroke-dasharray": "6 10", opacity: 0.35 }, fl);
    });
    // 강: 먹색 넓은 선 위에 물색 선 → 테두리가 있는 강
    el("path", { d: RIVER, fill: "none", stroke: C.ink, "stroke-width": 104, "stroke-linecap": "round" }, svg);
    var river = el("path", { d: RIVER, fill: "none", stroke: water, "stroke-width": 98, "stroke-linecap": "round", class: "md-river" }, svg);
    // 오염 띠: 공장 관 아래부터 하류로 (생산량 많을수록 진하고 길게)
    if (pol > 0.05) {
      el("path", { d: RIVER, fill: "none", stroke: C.dirty, "stroke-width": 34, "stroke-linecap": "round", opacity: Math.min(0.85, 0.25 + pol * 0.6),
        "stroke-dasharray": "40 26", "stroke-dashoffset": 0 }, svg);
    }

    // 바다 (강 끝을 덮어서 강이 바다로 흘러드는 모양)
    el("path", o({ d: SEA, fill: mix(C.water, C.dirty, pol * 0.35) }), svg);

    // 공장 지대 (강 위쪽 기슭)
    var fz = el("g", { class: "md-zone-factory" }, svg);
    var n = fac.length, gap = Math.min(150, 820 / n), k = n > 6 ? 1.3 : 1.55;
    fac.forEach(function (v, i) { var fx = 70 + i * gap; factory(fz, fx, 250 + fx * 0.07 + (i % 2) * 16, v, i, k); });
    // 등대 판에서는 공장 숫자 깃발을 숨김(공장 판과 헷갈리지 않게)
    if (st.focus === "lighthouse") { Array.prototype.slice.call(fz.querySelectorAll("text")).forEach(function (t) { t.parentNode.removeChild(t); }); }
    if (st.sign) { signpost(fz, 1010, 300, st.sign); }

    // 하류 마을 (강 아래쪽 기슭) + 배
    var vz = el("g", { class: "md-zone-village" }, svg);
    [[700, 680], [790, 730], [880, 690], [980, 740], [1080, 720], [760, 810], [870, 820], [980, 830], [1100, 810]].forEach(function (p) { house(vz, p[0], p[1], 1.45); });
    boat(vz, 1060, 610, 1.5); boat(vz, 1200, 650, 1.3);
    [[640, 800], [1190, 790], [620, 700]].forEach(function (p) { el("circle", o({ cx: p[0], cy: p[1], r: 24, fill: C.field }), vz); });

    // 물고기: 하류 강을 따라 (그림 최대 30, 숫자는 그대로)
    var fg = el("g", { class: "md-fish" }, svg);
    var Lr = river.getTotalLength ? river.getTotalLength() : 0;
    var shown = Math.min(30, fish);
    for (var i = 0; i < shown && Lr; i++) {
      var t = 0.5 + 0.44 * ((i * 0.618) % 1);
      var p = river.getPointAtLength(Lr * t), q = river.getPointAtLength(Lr * Math.min(1, t + 0.002));
      var ang = Math.atan2(q.y - p.y, q.x - p.x) * 180 / Math.PI;
      var off = ((i * 37) % 56) - 28, nx = -(q.y - p.y), ny = q.x - p.x, nl = Math.sqrt(nx * nx + ny * ny) || 1;
      fishAt(fg, p.x + nx / nl * off, p.y + ny / nl * off, ang + (i % 3 ? 0 : 180));
    }

    // 등대 + 바다 배
    var lz = el("g", { class: "md-zone-lighthouse" }, svg);
    lighthouse(lz, 1460, 360, st.lit === undefined ? null : st.lit, 1.6);
    boat(lz, 1420, 600, 1.8); boat(lz, 1530, 720, 1.6); boat(lz, 1380, 820, 1.5);
    if (st.taxSign) { signpost(lz, 1150, 470, st.taxSign); }

    // 라벨 (숫자는 그림 옆에 같이)
    if (labels) {
      if (st.focus !== "lighthouse") { txt(svg, 300, 520, "공장 " + n + "곳 · 생산 합 " + sum, 34, {}); }
      txt(svg, 950, 420, "물고기 " + fish, 46, {});
      if (st.lit === true) { txt(svg, 1460, 440, "등대 켜짐", 38, {}); }
      if (st.lit === false) { txt(svg, 1460, 440, "등대 꺼짐", 38, {}); }
    }

    // 보는 구역: 나머지는 종이색으로 덮어 흐리게
    if (st.focus === "factory") { el("path", { d: "M 1270 -10 H 1610 V 910 H 1270 Z", fill: C.paper, opacity: 0.6 }, svg); }
    if (st.focus === "lighthouse") { el("path", { d: "M -10 -10 H 1250 V 910 H -10 Z", fill: C.paper, opacity: 0.72 }, svg); }
    if (st.taxSign && st.focus === "lighthouse") { signpost(svg, 1150, 470, st.taxSign); } // 등대 대책 팻말은 덮개 위에 선명하게
    // 화면 비율이 16:9가 아니어도 viewBox 밖(강 시작점·바다 끝)이 보이지 않게 잘라 냄
    var cid = svg.getAttribute("data-md-clip") || ("md-clip-" + (++clipSeq));
    svg.setAttribute("data-md-clip", cid);
    var g = document.createElementNS(NS, "g");
    g.setAttribute("clip-path", "url(#" + cid + ")");
    while (svg.firstChild) { g.appendChild(svg.firstChild); }
    var cp = el("clipPath", { id: cid }, el("defs", null, svg));
    el("rect", { x: 0, y: 0, width: W, height: H }, cp);
    svg.appendChild(g);
    svg.setAttribute("aria-label", "물빛동 마을: 공장 " + n + "곳, 생산 합 " + sum + ", 물고기 " + fish + "마리" +
      (st.lit === true ? ", 등대 켜짐" : st.lit === false ? ", 등대 꺼짐" : "") + (st.sign ? ", 대책 " + st.sign : ""));
    return svg;
  }

  function render(container, state) {
    var svg = el("svg", { viewBox: "0 0 " + W + " " + H, role: "img", class: "md-board", width: "100%" });
    container.appendChild(svg); // 경로 길이 계산을 위해 먼저 붙임
    return draw(svg, state);
  }
  root.Muldong = { render: render, update: draw, LINE: LINE };
})(typeof window !== "undefined" ? window : this);
