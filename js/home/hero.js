/**
 * hero.js — Home: animated hero.
 */

import { heroDone, introStep, loader } from "../shared/intro-state.js";
import { HERO_KV, LIT_RANK } from "../shared/kv-engine.js";
import { nextFrame, onPageScroll, pageScrollY } from "../shared/util.js";

/**
 * Hero KV: WebGL2 artwork canvas for `.hero-news` (markup lives in the page, JS only enhances it).
 * Data attributes on `.hero-news`: data-kv-src (default "https://event.mediacdn.vn/wca/2026/warmup/skin/hero-kv/kv.json").
 * Idempotent: safe to call more than once.
 */

export const heroKv = () => {
  const hero = document.querySelector(".hero-news");
  const cv = hero?.querySelector(".hero-news__canvas");
  if (!cv || hero.dataset.ready === "true") return;
  hero.dataset.ready = "true";

  const { Engine, KW, KH, about, mul, makeMotion, GROUPS, G_OF } = HERO_KV;
  const still = matchMedia("(prefers-reduced-motion: reduce)");

  const P = { T: 12, flow: 'swing', fly: 1,
    bgFlow: 1, bgWave: 1, hill: 1, hillFlow: 1, egg: 1, sun: 1, str: 1, wFan: 1, wSweep: 1, wFlow: 1, wDoor: 1, cone: 1, coneSpin: 1, chain: 1, chainFlip: true, chainFlow: 1,
    ball: 1, ballFlow: 1, star: 1, starTurn: 1, fire: 1, fireFlow: 2, stem: 1, stemFlow: 1, pill: 1, pillFlow: 1,
    grain: .75, cell: 1.1, gfps: 12, con: 1, sat: 1, bri: 0, dep: 1, coverLogo: 0, hide: {}, pal: null };

  // ---------- bố cục: 8 ô của artwork (cột + hàng×4) xếp lại theo tỉ lệ khung
  const CW = KW / 4, CH = KH / 2, CENTER = 8; // ô 8 = nền phụ nằm sau chữ W khi xếp 3×3 (dùng lại hình của ô 1)
  const LAYOUTS = {
    wide:   { c: 4, r: 2, g: [0,1,2,3, 4,5,6,7],            w: 1,    frac: .92, logo: .456 }, // logo: bề rộng cụm logo / khung chữ W
    square: { c: 3, r: 3, g: [0,1,2, 4,CENTER,3, 5,6,7],    w: 1.36, frac: .8,  logo: .47 },
    tall:   { c: 2, r: 4, g: [0,1, 4,5, 2,3, 6,7],          w: 1.24, frac: .78, logo: .5 },
  };
  const WB = [1564, 655, 3316, 2270], WC = [KW/2, 1462]; // khung bao và tâm chữ W
  const pickLayout = a => Object.entries(LAYOUTS).map(([k, l]) => [Math.abs(Math.log(a / (l.c*CW / (l.r*CH)))), k]).sort((a, b) => a[0]-b[0])[0][1];
  const target = (w, h) => { const name = pickLayout(w/h), l = LAYOUTS[name], k = Math.max(w / (l.c*CW), h / (l.r*CH));
    const s = Math.min(l.w, l.frac*w / ((WB[2]-WB[0])*k), .9*h / ((WB[3]-WB[1])*k)), pos = Array(9).fill([0, 0]);
    l.g.forEach((p, i) => pos[p] = [i % l.c - l.c/2 + .5, Math.floor(i / l.c) - l.r/2 + .5]);
    return { name, k, s, logo: l.logo, pos }; };

  let E, mot, cur, from, goal, t0 = 0, dpr = 1, cap = 3, t = 0, last = 0, playing = !still.matches, need = true, bakeT = 0, visible = true, rafId = 0, clipTop = 0;
  // ---------- màn mở đầu (giây): đen tuyền → từng ô sáng lần lượt theo vòng kim đồng hồ quanh chữ W → chữ W → logo
  const IN = { soft: .3, start: .3, step: .22, tile: 2.1, w: 2.3, wd: 1.5, w2: .6, logo: 3.1, ld: .9, get end() { return Math.max(this.start + 7*this.step + this.tile, this.w + this.w2 + this.wd) + .05; } };
  let it = still.matches ? IN.end : 0;
  const smooth = x => { x = Math.min(1, Math.max(0, x)); return x*x*(3-2*x); };
  const seg = (a, d) => smooth((it-a)/d);
  const order = pos => { const g = i => Math.atan2(pos[i][1], pos[i][0]), a = [0,1,2,3,4,5,6,7].map(i => [(g(i) - g(0) + Math.PI*2 + .01) % (Math.PI*2), i]).sort((p, q) => p[0]-q[0]), o = Array(9).fill(8); a.forEach((p, n) => o[p[1]] = n); return o; };
  const WL = '3371a', WR = '3371b', LEFT = ['3373','3376','3377','3378'], mix = (a, b, f) => a + (b-a)*f, ease = x => 1 - Math.pow(1-x, 4);

  // ---------- parallax: mỗi lớp một độ sâu; hình gần lệch nhiều và ngược hướng con trỏ, gradient nền lệch nhẹ cùng hướng
  const PAR = { amt: 1, amp: 75, bg: .07, w: 1.15, w2: 3, gap: 0, logo: 1.6 }; // w2: hai cánh chữ W trôi ngược nhau bao nhiêu · gap: khoảng tách cố định giữa hai cánh
  G_OF[WL] = G_OF[WR] = 'w';
  const DEPTH = { str: .25, sun: .2, ball: .5, fire: .6, cone: .75, chain: .75, pill: .9, star: 1 };
  const TIP = ['4473','3469','3473','3470'], rnd = id => (parseInt(id) * .6180339) % 1; // sao đầu pháo hoa đi cùng pháo hoa
  const depth = id => id === '3471' ? 0 : TIP.includes(id.slice(0, 4)) ? DEPTH.fire : id === '3353' || id === '3356' ? .4 : (DEPTH[G_OF[id]] || 0) * (G_OF[id] === 'star' || G_OF[id] === 'pill' ? .8 + .4*rnd(id) : 1);
  const par = { x: 0, y: 0, tx: 0, ty: 0, s: 0, ts: 0, b0: null, free: matchMedia('(hover: none)').matches };
  // parallax khi cuộn, càng xa càng chậm (tỉ lệ so với tốc độ cuộn của trang):
  //   UI trước (hình rời: sao, nón, chuỗi, bóng, viên) ≥ 1× · logo W 0.82× · nền 0.65×
  // LAG = phần chậm lại so với trang; RISE = hình rời gần nhất trôi nhanh hơn trang bao nhiêu.
  const SCROLL = { bgLag: .35, logoLag: .18, rise: .12 };
  // Mobile: parallax chỉ có ở nền và logo W; hình rời giữ nguyên chuyển động riêng và đi cùng nền.
  const phone = matchMedia('(max-width: 767px)');
  const FRONT = new Set(['star', 'cone', 'chain', 'ball', 'pill']);
  const scrollAim = () => { par.ts = still.matches ? 0 : Math.max(0, Math.min(1, pageScrollY() / (hero.offsetHeight || 1))); need = true; };
  onPageScroll(scrollAim);
  const parStep = sec => { if (still.matches || !PAR.amt || !playing) return;
    if (par.free) { par.tx = .55*Math.sin(performance.now()/3400); par.ty = .55*Math.sin(performance.now()/4700 + 1); } // máy cảm ứng chưa có tín hiệu: tự trôi chậm
    const f = 1 - Math.exp(-sec*3.2); par.x += (par.tx-par.x)*f; par.y += (par.ty-par.y)*f; };
  const clamp1 = v => Math.max(-1, Math.min(1, v)), aim = (x, y) => { par.free = false; par.tx = clamp1(x); par.ty = clamp1(y); };
  addEventListener('pointermove', e => aim(e.clientX/innerWidth*2 - 1, e.clientY/innerHeight*2 - 1), { passive: true });
  document.addEventListener('pointerleave', () => { par.tx = par.ty = 0; });
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { if (e.pointerType !== 'mouse') par.free = !par.b0; });
  addEventListener('deviceorientation', e => { if (e.gamma == null || e.beta == null) return; // nghiêng máy: tư thế cầm quen dần thành mốc giữa
    const b = par.b0 ??= [e.gamma, e.beta]; b[0] += (e.gamma-b[0])*.004; b[1] += (e.beta-b[1])*.004; const land = innerWidth > innerHeight; aim((land ? e.beta-b[1] : e.gamma-b[0])/18, (land ? -(e.gamma-b[0]) : e.beta-b[1])/18); });
  const withPar = (M, S) => { const X = par.x*PAR.amt, Y = par.y*PAR.amt; // S: quãng trôi khi cuộn, đơn vị artwork
    if (Math.abs(X) + Math.abs(Y) + Math.abs(S) < 1e-4) return M;
    return id => { const m = M(id), d = depth(id); if (G_OF[id] === 'bg') { const k = PAR.bg*(.5 + rnd(id)); return { ...m, gp: [X*k, Y*k] }; } if (!d) return m;
      const A = [...(m && m.A || [1,0,0, 0,1,0])]; A[2] -= X*PAR.amp*d; if (G_OF[id] !== 'stem') A[5] -= Y*PAR.amp*d; if (FRONT.has(G_OF[id]) && !TIP.includes(id.slice(0, 4))) A[5] -= S*(SCROLL.bgLag + SCROLL.rise*d); return { ...m, A }; }; };

  // chữ W vốn là hai cánh quạt giống nhau ghép lại: tách thành hai lớp để sáng và trôi riêng
  const splitW = eng => { for (const k of ['ops', 'opsFly']) eng[k] = eng[k].flatMap(o => o.k !== 'comp' || o.n.id !== '3371' ? [o] : [[WL, 1], [WR, 0]].map(([id, l]) => ({ ...o, n: { ...o.n, id }, list: o.list.filter(q => LEFT.includes(q.L.id) == l) }))); };
  const layout = (now = performance.now(), first, keepTs) => {
    const w = hero.clientWidth, h = hero.clientHeight, g = target(w, h);
    // tối đa ~5,2 triệu điểm ảnh để máy yếu không bị nóng
    dpr = Math.min(devicePixelRatio || 1, cap, Math.sqrt(5.2e6 / (w*h)));
    const W = Math.round(w*dpr), H = Math.round(h*dpr), ts = g.k*dpr*Math.max(1, g.s)*1.05;
    if (goal && goal.name !== g.name && playing) { from = cur; t0 = now; } else if (!goal || goal.name !== g.name) from = null;
    goal = g; clearTimeout(bakeT);
    if (first) E.resize(W, H, [0, 0, KW, KH], ts);
    else { E.resize(W, H, [0, 0, KW, KH], E.ts); if (!keepTs) bakeT = setTimeout(() => { E.resize(W, H, [0, 0, KW, KH], ts); need = true; }, 180); }
    need = true;
  };
  const draw = now => {
    const W = cv.width, H = cv.height; let f = 1;
    if (from) { f = Math.min(1, (now-t0) / 900); if (f >= 1) from = null; }
    if (from) { const e = ease(f); cur = { name: goal.name, k: mix(from.k, goal.k, e), s: mix(from.s, goal.s, e), logo: mix(from.logo, goal.logo, e), pos: goal.pos.map((q, i) => [mix(from.pos[i][0], q[0], e), mix(from.pos[i][1], q[1], e)]) }; } else cur = goal;
    const lag = Math.min(par.s*SCROLL.bgLag, par.ts)*H; // nền tụt lại phía sau; không vượt quãng đã cuộn nên mép trên không hở
    // vài trình duyệt trong app cho thấy cả vùng phía trên nav: cắt bỏ dải trống ở đỉnh canvas để lộ nền trắng thay vì đen
    const gap = Math.ceil(lag/dpr); if (gap !== clipTop) { clipTop = gap; cv.style.clipPath = gap ? `inset(${gap}px 0 0)` : ''; }
    const k = cur.k*dpr, tiles = [], ord = order(goal.pos), lin = x => Math.min(1, Math.max(0, x)), on = it < IN.end,
      pack = p => p < 1 ? [p, Math.min(1, p*5), 1] : null, // [sáng lúc mở trang, gradient tối, độ sáng chung]
      litW = n => pack(on ? seg(IN.w + n*IN.w2, IN.wd) : 1), // n: 0 cánh trái sáng trước, 1 cánh phải sáng sau
      tileLit = i => { const a = on ? lin((it-IN.start-ord[i]*IN.step)/IN.tile) : 1; if (a >= 1) return null;
        return id => pack(smooth((a - (1-IN.soft)*(LIT_RANK[id] ?? .5))/IN.soft)); };
    for (const i of [8,0,1,2,3,4,5,6,7]) {
      if (i === CENTER && !from && cur.name !== 'square') continue;
      const p = i === CENTER ? 1 : i, wx = p%4*CW, wy = (p>>2)*CH, X = W/2 + (cur.pos[i][0]-.5)*CW*k, Y = H/2 + (cur.pos[i][1]-.5)*CH*k + lag;
      const x0 = Math.max(0, Math.round(X)), x1 = Math.min(W, Math.round(X+CW*k)); let y0 = Math.max(0, Math.round(Y)), y1 = Math.min(H, Math.round(Y+CH*k)); if (x1 <= x0 || y1 <= y0) continue;
      const view = [wx - X/k, wy - Y/k, W/k, H/k];
      tiles.push({ view, panel: p, box: [x0, y0, x1-x0, y1-y0], world: [view[0]+x0/k, view[1]+y0/k, view[0]+x1/k, view[1]+y1/k], lit: tileLit(i) });
    }
    const ks = k*cur.s, px = -par.x*PAR.amt*PAR.amp, py = -par.y*PAR.amt*PAR.amp, lift = -par.s*SCROLL.logoLag*H/ks, wx = px*PAR.w*k/ks, wy = py*PAR.w*k/ks;
    E.renderTiles({ grade: [P.con, P.sat, P.bri, P.dep], grain: P.grain, cell: cv.clientWidth < 700 ? 1 : Math.max(1, P.cell*dpr*.65), seed: P.gfps ? Math.floor(t*Math.round(P.T*P.gfps) + 1e-6) : 0, sgn: -1, bg: [0, 0, 0], hide: id => P.hide[G_OF[id]], still: id => G_OF[id] === 'bg', motion: withPar(mot(t), phone.matches ? 0 : par.s*H/k), fly: P.fly > 0, inst: id => mot.offsets(t, id) },
      tiles, [[WL, 0, -.6], [WR, 1, 1]].map(([id, n, d]) => ({ ids: new Set([id]), lit: litW(n), view: [WC[0] - W/2/ks - wx - px*PAR.w2*d - (n - .5)*PAR.gap, WC[1] - H/2/ks - wy - py*PAR.w2*d + lift, W/ks, H/ks] })));
  };
  // đo tốc độ thật, chậm thì hạ độ nét một nấc rồi đo lại: có nhanh lên thì giữ, không thì trả lại độ nét và thôi hẳn
  let n = 0, sum = 0, old = null, locked = false;
  const pace = ms => { if (from || it < IN.end || ms > 250 || locked) return; n++; sum += ms; if (n < 60) return; const avg = sum/n, low = Math.min(devicePixelRatio || 1, 1.5); n = sum = 0;
    if (old && avg > old[0]*.85) { cap = old[1]; locked = true; layout(undefined, false, true); return; }
    old = null; if (avg > 21 && dpr > low + .01) { old = [avg, dpr]; cap = Math.max(low, dpr*.7); layout(undefined, false, true); } };
  const frame = now => {
    rafId = requestAnimationFrame(frame); const ms = now - last; last = now;
    if (playing) { t = (t + Math.min(100, ms)/1000/P.T) % 1; pace(ms); }
    parStep(Math.min(60, ms)/1000);
    { const ds = par.ts - par.s; if (Math.abs(ds) > 1e-3) { par.s += ds*(1 - Math.exp(-Math.min(60, ms)/1000*14)); need = true; } }
    if (it < IN.end) { it += introStep(it, Math.min(34, ms)/1000); need = true; if (it >= IN.end) heroDone(); } // máy khựng thì chậm lại chứ không nhảy cóc
    if (playing || from || need) { need = false; draw(now); }
  };
  // hero ra khỏi viewport (hoặc tab bị ẩn) → huỷ vòng rAF; quay lại thì chạy tiếp từ đúng nhịp cũ
  const sync = () => {
    if (visible && !document.hidden) { if (!rafId) { need = true; rafId = requestAnimationFrame(x => { last = x; frame(x); }); } }
    else if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
  };
  const setPlay = v => { playing = v; n = sum = 0; need = true; };

  (async () => {
    try {
      const res = await fetch(hero.dataset.kvSrc || "https://event.mediacdn.vn/wca/2026/warmup/skin/hero-kv/kv.json");
      if (!res.ok) throw Error(`hero-kv: ${res.status}`);
      const { data, params = {} } = await res.json(), { web = {}, ...tuned } = params; loader.step('data');
      Object.assign(P, tuned);
      for (const [o, k] of [[IN, 'in'], [PAR, 'par']]) for (const key in web[k] || {}) if (key in o && key !== 'end') o[key] = web[k][key]; // thông số đã chốt từ bảng chỉnh
      if (P.pal) data.R = P.pal;
      // logo texture is unused (hidden), so a blank canvas stands in for the logo image
      const program = await Engine.prepare(cv); await nextFrame();
      E = new Engine(cv, data, document.createElement("canvas"), false, { program }); await nextFrame();
      splitW(E); GROUPS.bg[1].forEach(i => E.leaves[i].bleed = 2.5);
      for (const o of E.ops) if (o.k === 'comp' && (o.n.id === WL || o.n.id === WR)) o.list.forEach(q => q.L.bleed = 2); // vá khe hở giữa các mảnh chữ W
      for (const o of E.ops) if (o.k === 'comp' && G_OF[o.n.id] === 'hill') o.list.forEach(q => { if (q.L.bb[3] > o.n.bb[3] - 8) q.L.bleed = 4; }); // chân đồi phủ kín mép ô
      mot = makeMotion(E, P);
      { const w = hero.clientWidth, h = hero.clientHeight, g = target(w, h); await E.warm(g.k*Math.min(devicePixelRatio || 1, cap, Math.sqrt(5.2e6 / (w*h)))*Math.max(1, g.s)*1.05); }
      layout(0, true); draw(0); setPlay(playing); hero.classList.add('is-on'); if (it >= IN.end) heroDone();
      await new Promise(x => setTimeout(x, 120)); loader.step('art'); await loader.full; // khung đầu tiên đen tuyền, khớp với vạch đen của preloader
      it = Math.max(it, .3); sync();
      new ResizeObserver(() => layout()).observe(hero);
      new IntersectionObserver(([e]) => { visible = e.isIntersecting; sync(); }).observe(hero);
      document.addEventListener("visibilitychange", sync);
      still.onchange = () => setPlay(!still.matches);
      cv.addEventListener('webglcontextlost', e => { e.preventDefault(); hero.classList.remove('is-on'); hero.classList.add('is-nogl'); });
    } catch (e) { console.error(e); hero.classList.add('is-nogl'); loader.step('data'); loader.step('art'); await loader.full; setTimeout(heroDone, 1900); }
  })();
};
