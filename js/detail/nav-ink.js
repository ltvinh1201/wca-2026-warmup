/**
 * nav-ink.js — Menu icon, logo and texts of the nominee nav, drawn in the reverse of the page below them, in greys only.
 * One strip over the page turns everything below it grey and reverses it (backdrop-filter, scss/_detail-nav.scss __ink) and is
 * cut to the shape of icon, logo and texts: that shape is painted here from the real header, which stays clickable but invisible.
 * (mix-blend-mode: difference alone gives the opposite colours too: violet on green.)
 */
export const navInk = (header) => {
  const ink = document.createElement("i");
  ink.className = "site-header__ink";
  ink.setAttribute("aria-hidden", "true");
  header.after(ink);

  let url = "";
  const paint = () => {
    const base = header.getBoundingClientRect();
    if (!base.width || document.documentElement.classList.contains("is-menu-open")) return;
    const ratio = Math.max(2, Math.min(3, devicePixelRatio || 1));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(base.width * ratio);
    canvas.height = Math.round(header.offsetHeight * ratio);
    const context = canvas.getContext("2d");
    context.scale(ratio, ratio);
    const place = (el) => {
      const box = el.getBoundingClientRect();
      return { x: box.left - base.left, y: box.top - base.top, w: box.width, h: box.height };
    };

    header.querySelectorAll(".site-header__menu-icon i").forEach((line) => {
      const { x, y, w, h } = place(line);
      context.fillRect(x, y, w, h);
    });

    header.querySelectorAll(".site-header__logo-img").forEach((img) => {
      const { x, y, w, h } = place(img);
      if (!w) return;
      if (img.complete && img.naturalWidth) context.drawImage(img, x, y, w, h);
      else img.addEventListener("load", paint, { once: true });
    });

    header.querySelectorAll(".site-nominee p span").forEach((span) => {
      const { x, y, w, h } = place(span);
      if (!w) return;
      const style = getComputedStyle(span);
      const line = span.parentElement;
      const room = line.clientWidth + 0.5;
      const spacing = parseFloat(style.letterSpacing) || 0;
      context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      const width = (text) => context.measureText(text).width + spacing * [...text].length;
      let text = span.textContent.normalize("NFC");
      if (style.textTransform === "uppercase") text = text.toLocaleUpperCase("vi");
      if (width(text) > room) {
        while (text && width(`${text}…`) > room) text = text.slice(0, -1);
        text = `${text.trimEnd()}…`;
      }
      const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = context.measureText("H");
      context.globalAlpha = parseFloat(getComputedStyle(line).opacity);
      const baseline = y + (h - up - down) / 2 + up;
      // letter by letter: canvas letter spacing is missing in some browsers
      [...text].forEach((letter, i, all) => context.fillText(letter, x + width(all.slice(0, i).join("")), baseline));
      context.globalAlpha = 1;
    });

    canvas.toBlob((blob) => {
      if (!blob) return;
      const old = url;
      url = URL.createObjectURL(blob);
      const show = () => {
        ink.style.webkitMaskImage = ink.style.maskImage = `url("${url}")`;
        ink.classList.add("is-ready");
        if (old) setTimeout(() => URL.revokeObjectURL(old), 1000);
      };
      const ready = new Image();
      ready.onload = show; // decoded first, or the nav blinks
      ready.src = url;
    });
  };

  let queued = 0;
  const later = () => {
    clearTimeout(queued);
    queued = setTimeout(paint, 60);
  };
  paint();
  document.fonts?.ready.then(paint);
  document.fonts?.addEventListener?.("loadingdone", later);
  addEventListener("resize", later);
  if ("ResizeObserver" in window) new ResizeObserver(later).observe(header.querySelector(".site-header__right"));
  return paint;
};
