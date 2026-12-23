export function illustration(i: number, j: number, v: number, name: string) {
  const a = ["#63e4ff", "#fa845d", "#aff069", "#ca9bff", "#ffcb52"][j],
    d = "#10141e",
    m = "url(#metal)";
  const r = (x: number, y: number, w: number, h: number, t = 10, f = m) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${t}" fill="${f}"/>`;
  const c = (x: number, y: number, t: number, f = d) =>
    `<circle cx="${x}" cy="${y}" r="${t}" fill="${f}"/>`;
  const rep = (n: number, fn: (k: number) => string) =>
    Array.from({ length: n }, (_, k) => fn(k)).join("");
  const art = [
    '<path d="M155 230V176a145 145 0 0 1 290 0V230" fill="none" stroke="#262d3f" stroke-width="34"/>' +
      rep(
        2,
        (k) =>
          r(119 + 270 * k, 167, 92, 160, 39) +
          r(143 + 270 * k, 185, 44, 126, 20, a),
      ) +
      '<path d="M170 282Q188 365 280 350" fill="none" stroke="#212738" stroke-width="13"/>' +
      r(254, 335, 62, 25),
    '<path fill="url(#metal)" d="M119 145Q147 57 237 92H363Q453 57 481 145L520 294Q514 372 447 327L376 258H224L153 327Q86 372 80 294Z"/>' +
      r(155, 149, 78, 22, 5, d) +
      r(183, 121, 22, 78, 5, d) +
      rep(4, (k) =>
        c(
          410 + Math.sin((k * Math.PI) / 2) * 30,
          160 + Math.cos((k * Math.PI) / 2) * 30,
          13,
          a,
        ),
      ) +
      rep(2, (k) => c(253 + 94 * k, 221, 31) + c(253 + 94 * k, 221, 21, m)),
    r(45, 93, 510, 214, 20) +
      rep(60, (k) =>
        r(
          63 + (k % 12) * 40,
          110 + Math.floor(k / 12) * 36,
          34,
          30,
          5,
          k % 12 === 11 || [13, 24, 25, 26].includes(k) ? a : d,
        ),
      ) +
      r(180, 254, 195, 30, 5, d),
    r(184, 30, 232, 340, 110) +
      r(198, 80, 204, 244, 85, d) +
      r(297, 32, 6, 133, 3, a) +
      r(282, 82, 36, 64, 17, m) +
      r(290, 91, 20, 44, 10, a) +
      c(300, 267, 18, a),
    r(202, 327, 196, 32, 16) +
      r(284, 242, 32, 100) +
      r(214, 39, 172, 245, 82) +
      rep(10, (k) => r(236, 85 + k * 12, 128, 6, 3, d)) +
      c(300, 234, 23) +
      c(300, 234, 15, a),
    rep(
      2,
      (k) =>
        r(85 + k * 224, 54, 206, 292, 24) +
        c(188 + k * 224, 223, 85) +
        c(188 + k * 224, 223, 69, m) +
        c(188 + k * 224, 223, 36) +
        c(188 + k * 224, 109, 34) +
        c(188 + k * 224, 109, 19, a),
    ),
    r(43, 67, 514, 266, 23, a) +
      r(49, 73, 502, 254, 20, d) +
      rep(
        9,
        (k) =>
          '<path d="M' +
          (66 + k * 34) +
          ' 311l136 -218" stroke="' +
          a +
          '" opacity="' +
          (k + 1) / 11 +
          '" stroke-width="8"/>',
      ),
    r(210, 222, 180, 104, 18) +
      r(113, 93, 374, 175, 68) +
      c(300, 180, 108) +
      c(300, 180, 91, m) +
      c(300, 180, 73) +
      c(300, 180, 46, "#243762") +
      c(282, 161, 15, "#aec5e7") +
      c(431, 178, 8, a),
  ][i];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 400" width="1200" height="800"><title>${name}</title><defs><linearGradient id="metal" x2=".6" y2="1"><stop stop-color="#586275"/><stop offset=".45" stop-color="#2f3543"/><stop offset="1" stop-color="#161923"/></linearGradient></defs><rect width="600" height="400" fill="${["#eef1f7", "#dce4ef", "#bbc8dc"][v]}"/><ellipse cx="300" cy="361" rx="200" ry="16" fill="#102044" opacity=".12"/><g stroke="#697485" stroke-width="1" transform="${["translate(30 20) scale(.9)", "rotate(-12 300 200) translate(42 28) scale(.86)", "translate(-194 -124) scale(1.7)"][v]}">${art}</g></svg>`;
}
