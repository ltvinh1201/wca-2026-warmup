/**
 * popup.js — Fancybox popups.
 */

// ── Config ──
const FANCYBOX_OPTIONS = {
  closeButton: false, // popups ship their own [data-fancybox-close] button
  dragToClose: false,
  // the mobile detail popup opens under the nav; a non-modal dialog keeps the nav visible and clickable
  modal: (fancybox) =>
    !(
      matchMedia("(max-width: 767px)").matches &&
      fancybox.getOptions?.().triggerEl?.dataset.src === "#nominee-detail-popup"
    )
};

// next frame, or soon when the tab is in the background and gets no frames

// ── Fancybox ──
let isFancyboxBound = false;

/**
 * Binds Fancybox once (delegated on document), so triggers injected later
 * by importHtml (header, popups) work without re-binding.
 */
export const fancyboxPopup = () => {
  if (isFancyboxBound || !window.Fancybox) return;

  window.Fancybox.bind("[data-fancybox]", FANCYBOX_OPTIONS);
  isFancyboxBound = true;
};
