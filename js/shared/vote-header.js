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
  // home: not signed in, dark icon on grey (Figma 503:3920 / 503:3954) · detail page: signed in
  // TODO: sample picture, belongs to the signed-in visitor
  const icon = document.body.dataset.page === "home" ? "skin/icon-user-dark.svg" : "skin/icon-user.svg";
  header.querySelector(".site-header__action").innerHTML =
    `<button class="site-header__avatar" type="button" aria-label="Tài khoản"><img src="assets/images/detail/avatar.webp" width="50" height="50" alt="" /><img class="site-header__avatar-icon" src="${icon}" width="20" height="20" alt="" /></button>`;
};
