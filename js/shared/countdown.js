/**
 * countdown.js — Countdown in the header.
 */

// ── Header countdown ──
// Counts down to data-deadline on .site-header__timer and stays at 00 once it has passed.
export const countdown = () => document.querySelectorAll(".site-header__timer[data-deadline]").forEach(startTimer);

const startTimer = (timer) => {
  if (timer.dataset.ready === "true") return;
  const deadline = Date.parse(timer.dataset.deadline);
  if (Number.isNaN(deadline)) return;
  timer.dataset.ready = "true";

  const cell = (name) => timer.querySelector(`[data-countdown="${name}"]`);
  const cells = { days: cell("days"), hours: cell("hours"), minutes: cell("minutes"), seconds: cell("seconds") };

  const tick = () => {
    const now = Date.now();
    const left = Math.max(0, Math.ceil((deadline - now) / 1000));
    const values = {
      days: Math.floor(left / 86400),
      hours: Math.floor(left / 3600) % 24,
      minutes: Math.floor(left / 60) % 60,
      seconds: left % 60
    };
    for (const [name, el] of Object.entries(cells)) {
      const text = String(values[name]).padStart(2, "0");
      if (el && el.textContent !== text) el.textContent = text;
    }
    // aligned to the clock, so it never skips a second or drifts after the tab has been asleep
    if (left > 0) setTimeout(tick, ((deadline - now) % 1000) + 20);
  };
  tick();
};
