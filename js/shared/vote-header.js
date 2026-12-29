/**
 * vote-header.js — Header of the voting stage: <body data-stage="vote">.
 */

// ── Header of the voting stage (<body data-stage="vote">) ──
// Same header.html as the other pages; label, deadline and right-hand side change. Runs before countdown.
const VOTE_DEADLINE = "2027-01-22T23:59:59+07:00"; // end of the voting stage in the timeline, Vietnam time
export const voteHeader = () => {
  const header = document.querySelector(".site-header");
  if (document.body.dataset.stage !== "vote" || !header || header.dataset.stage) return;
  header.dataset.stage = "vote";
  const timer = header.querySelector(".site-header__countdown");
  timer.setAttribute("aria-label", "Thời gian còn lại của giai đoạn bình chọn");
  timer.querySelector(".site-header__countdown-label").innerHTML = "Giai đoạn bình chọn<br />sẽ đóng lại sau";
  timer.querySelector(".site-header__timer").dataset.deadline = VOTE_DEADLINE;
  // phones: countdown in the grey bar under the nav (Figma 503:3965); the detail page hides that bar
  const stats = header.querySelector(".site-header__stats");
  stats.replaceChildren(timer.querySelector(".site-header__countdown-label").cloneNode(true), timer.querySelector(".site-header__timer").cloneNode(true));
  // TODO: sample picture, belongs to the signed-in visitor
  header.querySelector(".site-header__action").innerHTML =
    '<button class="site-header__avatar" type="button" aria-label="Tài khoản"><img src="assets/images/detail/avatar.webp" width="50" height="50" alt="" /><img class="site-header__avatar-icon" src="skin/icon-user.svg" width="20" height="20" alt="" /></button>';
};
