/**
 * template.js — The nominee page as a template: data in, HTML out. No DOM, no dependencies, so the same file serves
 *   · scripts/build-de-cu.js  (data/de-cu/*.json → one page per nominee)
 *   · the editing tool        (tool/, live preview and export)
 * The shape of the data is described in data/README.md. Every text is escaped here; allowed inside texts:
 * line break → <br>, **bold**, *italic*. A blank line starts a new paragraph.
 */
export const SCHEMA = 1;

const ENTITY = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const esc = (text) => String(text ?? "").replace(/[&<>"]/g, (char) => ENTITY[char]);
const line = (text) => esc(text).trim().replace(/\s*\n\s*/g, " ");
const rich = (text) =>
  esc(text)
    .trim()
    .replace(/\*\*(?=\S)([^\n]+?)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*(?=[^\s*])([^*\n]+?)\*(?!\*)/g, "$1<em>$2</em>")
    .replace(/[ \t]*\n[ \t]*/g, "<br />");
const paragraphs = (text) =>
  String(text ?? "")
    .replace(/\r/g, "")
    .split(/\n[ \t]*\n+/)
    .filter((part) => part.trim())
    .map((part) => `<p>${rich(part)}</p>`)
    .join("");
const textBlock = (text) => (String(text ?? "").trim() ? `<div class="detail-article__text">${paragraphs(text)}</div>` : "");
const color = (value) => (/^#[0-9a-f]{6}$/i.test(value) ? value : "#bbd085");
const percent = (value, other) => (Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : other);
const https = (url) => (/^https?:\/\//i.test(url ?? "") ? esc(url) : "javascript:;");
const has = (image) => !!image && !!(image.src || image.asset);

const SHARE = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 4V8C6.425 9.028 3.98 14.788 3 20C2.963 20.206 8.384 14.038 13 14V18L21 11L13 4Z" /></svg>`;

/** grey picture that names what belongs there (only in the tool) */
const blank = (w, h, label) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"><path fill="#dcdcd8" d="M0 0h${w}v${h}H0z"/><text x="50%" y="50%" fill="#8b8b86" font-family="sans-serif" font-size="${Math.round(Math.min(w, h) / 22)}" text-anchor="middle">${label} · ${w} × ${h}</text></svg>`)}`;

/**
 * data → contents of <main>.
 * url(image)  where a picture or film lies (default: its src)
 * blanks      show grey pictures where one is missing (tool); otherwise the part is left out
 * marks       data-s="<section>" on every section (tool: click in the preview → field)
 */
export const renderMain = (data, { url = (file) => file.src, blanks = false, marks = false } = {}) => {
  const { cover = {}, intro = {}, video = {}, opening = {}, body = [], press = {}, others = {} } = data;
  const name = data.name || "";
  const mark = (id) => (marks ? ` data-s="${esc(id)}"` : "");
  const picture = (image, w, h, label, attributes = 'loading="lazy" decoding="async"') => {
    if (!has(image) && !blanks) return "";
    const at = has(image) && Number.isFinite(image.x) ? ` style="object-position: ${percent(image.x)}% ${percent(image.y, 50)}%"` : "";
    const src = has(image) ? url(image) : blank(w, h, label);
    return `<img src="${esc(src)}" width="${(has(image) && image.w) || w}" height="${(has(image) && image.h) || h}" ${attributes} alt="${line((image && image.alt) || name)}"${at} />`;
  };
  const people = (list, from) => (list || []).filter((one) => one.role || one.name).map((one, i) => `<div style="--i: ${from + i}"><dt>${line(one.role)}</dt><dd>${line(one.name)}</dd></div>`).join("");
  const makers = (intro.makers || []).filter((one) => one.role || one.name);

  // ── scenes 1–5 ──
  const mobile = has(cover.photoMobile) ? cover.photoMobile : null;
  const scenes = `
      <section class="detail-page__track" aria-labelledby="detail-title">
        <div class="detail-page__stage">
          <div class="detail-page__panel">
            <div class="detail-page__bg" style="--focus-x: ${percent(cover.photo?.x, 50)}%; --focus-y: ${percent(cover.photo?.y, 35)}%"${mark("cover")}>
              <picture>
                ${mobile ? `<source media="(max-width: 767px)" srcset="${esc(url(mobile))}" />` : ""}
                ${picture(cover.photo ? { ...cover.photo, x: undefined } : null, 2400, 1435, "Ảnh mở đầu", 'fetchpriority="high"').replace("<img ", '<img class="detail-page__photo" ') || '<img class="detail-page__photo" alt="" />'}
              </picture>
            </div>
            <div class="detail-page__shade"></div>
            <p class="detail-page__hint detail-page__hint--first"><span>Cuộn để xem thêm</span></p>
            <div class="detail-page__awards" aria-hidden="true">
              <p class="detail-page__line"><span>WECHOICE</span></p>
              <p class="detail-page__line"><span><i>A</i><b>W</b>ARDS 2026</span></p>
            </div>
            <div class="detail-page__flood"></div>
            <div class="detail-page__info"${mark("intro")}>
              <div class="detail-page__head">
                <div class="detail-page__makers">
                  ${makers.map((one) => `<div class="detail-page__mask" data-line><p><span>${line(one.role)}</span> ${line(one.name)}</p></div>`).join("\n                  ")}
                </div>
                <p class="detail-page__desc" data-lines>${line(intro.desc)}</p>
              </div>
              <h1 class="detail-page__title" id="detail-title" data-lines>${esc(intro.title || name).trim().replace(/\s*\n\s*/g, "<br />")}</h1>
              <div class="detail-page__motto">
                <div class="detail-page__mask" data-line><p><span>Làm điều trái tim hát</span><span>11th WECHOICE AWARDS</span><span>WCA2026</span></p></div>
              </div>
            </div>
          </div>
          <div class="detail-page__video"${mark("video")}>
            <video${has(video.film) ? ` src="${esc(url(video.film))}"` : ""}${has(video.poster) || blanks ? ` poster="${esc(has(video.poster) ? url(video.poster) : blank(1920, 1080, "Ảnh bìa video"))}"` : ""} muted loop playsinline preload="metadata" disablepictureinpicture></video>
          </div>
          <aside class="detail-page__credits" aria-label="Đội ngũ thực hiện"${mark("video")}>
            <h2 class="detail-page__credits-title"><span>Đội ngũ thực hiện</span></h2>
            <div class="detail-page__credits-lists">
              <dl>${people(makers, 1)}</dl>
              <dl>${people(video.crew, 1 + makers.length)}</dl>
            </div>
          </aside>
          <button class="detail-page__play" type="button" aria-label="Phát video">
            <svg viewBox="0 0 40 40" aria-hidden="true">
              <path class="detail-page__icon-pause" d="M8.34 1.67V38.33H15.01V1.67H8.34ZM25 1.67V38.33H31.66V1.67H25Z" />
              <path class="detail-page__icon-play" d="M11 4V36L35 20L11 4Z" />
            </svg>
          </button>
        </div>
      </section>`;

  // ── article ──
  const bar = `
        <div class="detail-bar">
          <div class="detail-page__who">
            <div><p>Tên đề cử</p><b>${line(name)}</b></div>
            <div><p>Hạng mục</p><b>${line(data.category)}</b></div>
          </div>
          <div class="detail-page__cta">
            <button class="site-nominee__vote" type="button"><span>Bình chọn</span><b>${line(data.votes)}</b></button>
            <button class="site-nominee__share" type="button" data-share aria-label="Chia sẻ">${SHARE}</button>
            <span class="detail-page__tip" role="status"></span>
          </div>
        </div>`;
  const portrait = picture(opening.portrait, 900, 1160, "Chân dung");
  const start = `
        <div class="detail-article__hold"${mark("opening")}>
          <header class="detail-article__intro">
            <p class="detail-article__kicker">Bài viết</p>
            <h2 class="detail-article__title" id="detail-article-title">${line(opening.title)}</h2>
            <p class="detail-article__lead">${line(opening.lead)}</p>
            ${portrait && `<div class="detail-article__portrait">${portrait}</div>`}
          </header>
        </div>`;

  const inside = (part) => {
    if (part.type === "text") return textBlock(part.text);
    if (part.type === "quote") return part.text?.trim() ? `<blockquote class="detail-article__quote">${rich(part.text)}</blockquote>` : "";
    const image = picture(part.image, part.wide ? 1500 : 834, part.wide ? 1000 : 985, "Ảnh trong bài");
    return image && `<span class="detail-article__photo${part.wide ? "" : " detail-article__photo--tall"}">${image}</span>`;
  };
  const facts = (box) => {
    const list = (box.facts || []).filter((one) => one.title || one.note);
    if (!list.length) return "";
    return `<div class="detail-article__facts"><h4>${line(box.factsTitle)}</h4><ul>${list.map((one) => `<li><b><span>${rich(one.title)}</span></b>${one.note ? `<small>${rich(one.note)}</small>` : ""}</li>`).join("")}</ul></div>`;
  };
  const links = (press.links || []).filter((one) => one.title);
  const pressBlock = links.length
    ? `<section class="detail-article__press"${mark("press")}><h3>${line(press.title || "Báo chí viết về đề cử")}</h3><ul>${links
        .map((one) => `<li><span>${line(one.source)}</span><a href="${https(one.url)}"${/^https?:/i.test(one.url ?? "") ? ' target="_blank" rel="noopener"' : ""}>${line(one.title)}</a></li>`)
        .join("")}</ul></section>`
    : "";

  const shown = body.filter((part) => part.type !== "photo" || has(part.image) || blanks);
  const rows = shown.map((part) => part.type === "chapter" || part.type === "profile");
  const pressAt = rows.lastIndexOf(true); // the press links close the last chapter
  const article = shown.map((part, i) => {
    if (part.type === "photo") return `
        <div class="detail-article__pop"${mark(part.id)}>
          <div class="detail-article__pop-frame">${picture(part.image, 2400, 1600, "Ảnh tràn màn")}</div>
        </div>`;
    if (part.type === "quote") return `
        <div class="detail-article__hold detail-article__hold--quote"${mark(part.id)}>
          <blockquote class="detail-article__banner${part.dark ? " detail-article__banner--dark" : ""}">
            <p>${rich(part.text)}</p>
            <footer><span>Wechoice<br />awards 2026</span><span>${line(opening.title)}</span></footer>
          </blockquote>
        </div>`;
    const texts = part.type === "profile"
      ? `<section class="detail-article__box"><h3 class="detail-article__heading">${line(part.heading)}</h3>${textBlock(part.text)}${facts(part)}${textBlock(part.outro)}</section>${textBlock(part.after)}`
      : `${part.heading ? `<h3 class="detail-article__heading">${line(part.heading)}</h3>` : ""}${(part.parts || []).map(inside).join("")}`;
    return `
        <div class="detail-article__row${shown[i - 1]?.type === "photo" ? " detail-article__row--over" : ""}"${mark(part.id)}>
          <div class="detail-article__side${part.sideOnce ? " detail-article__side--again" : ""}">${picture(part.side, 1400, 1732, "Ảnh dọc bên trái")}</div>
          <div class="detail-article__body">${texts}${i === pressAt ? pressBlock : ""}</div>
        </div>`;
  });

  return `
      <div data-html-module="assets/html-modules/header.html"></div>
      <div class="detail-page__content">${scenes}
      <article class="detail-article" aria-labelledby="detail-article-title">${bar}${start}${article.join("")}
      </article>
      <div class="detail-end">
        <section class="detail-others" data-category="${line(data.category)}" data-nominee="${line(data.shortName || name)}" aria-labelledby="detail-others-title"${mark("others")}>
          <h2 class="detail-others__title" id="detail-others-title">${rich(others.title || "Đề cử khác\ncùng hạng mục")}</h2>
          <ul class="detail-others__list"></ul>
        </section>
        <div data-html-module="assets/html-modules/footer.html"></div>
      </div>
      </div>`;
};

/** shell = any page made from this template (detail.html): head, loader and scripts stay, everything about the nominee is replaced */
export const renderPage = (shell, data, options) => {
  const title = `${line(data.pageTitle || data.name)} - WECHOICE 2026`;
  const put = (text, pattern, value) => {
    if (!pattern.test(text)) throw new Error(`template: ${pattern} not found in the shell`);
    return text.replace(pattern, () => value);
  };
  let page = put(shell, /<title>[^]*?<\/title>/, `<title>${title}</title>`);
  page = put(page, /<meta\s+name="description"\s+content="[^"]*"\s*\/>/, `<meta name="description" content="${line(data.description || data.opening?.title)}" />`);
  page = put(page, /<body[^>]*>/, `<body data-page="detail" data-stage="vote" data-nominee="${line(data.name)}" data-category="${line(data.category)}" data-votes="${line(data.votes)}">`);
  return put(page, /<main[^]*<\/main>/, `<main class="home-layout wca2026-main detail-page" style="--accent: ${color(data.accent)}">${renderMain(data, options)}\n    </main>`);
};
