/**
 * others.js — "Đề cử khác cùng hạng mục" below the article (detail.html, Figma 1019:3126).
 * The cards come from the same list as the hero of the home page (js/home/nominees.js); data-category / data-nominee on the
 * section say which list and who is left out.
 */
import { nomineesOf } from "../home/nominees.js";

const HOW_MANY = 4;
const escape = (text) => text.replace(/[&<>"]/g, (char) => `&#${char.charCodeAt(0)};`);

const card = ({ name, desc, photo, votes, link }) => {
  const [title, text] = [name, desc].map(escape);
  return `
    <li class="detail-others__item">
      <article class="article-card article-card--nominee">
        <a class="article-card__thumb-link" href="${link}" tabindex="-1" aria-hidden="true"><img class="article-card__thumb" src="${photo}" width="400" height="500" loading="lazy" decoding="async" alt="" /></a>
        <div class="article-card__info">
          <div class="article-card__text">
            <h3 class="article-card__title"><a class="article-card__title-link" href="${link}">${title}</a></h3>
            <p class="article-card__desc">${text}</p>
          </div>
          <div class="detail-others__actions">
            <a class="wca-btn wca-btn--pill detail-others__vote" href="${link}" aria-label="Bình chọn ${title}">
              <span class="wca-btn__icon"><img src="skin/cta-arrow-card.svg" width="20" height="20" alt="" /></span>
              <span class="wca-btn__label">Bình chọn</span>
            </a>
            <p class="detail-others__votes"><img src="skin/hero-vote/heart.svg" width="24" height="24" alt="Lượt bình chọn:" /> ${votes.toLocaleString("vi-VN")}</p>
          </div>
        </div>
      </article>
    </li>`;
};

export const otherNominees = () => {
  const section = document.querySelector(".detail-others");
  if (!section) return;
  const others = nomineesOf(section.dataset.category).filter(({ name }) => !name.includes(section.dataset.nominee));
  section.querySelector(".detail-others__list").innerHTML = others.slice(0, HOW_MANY).map(card).join("");
};
