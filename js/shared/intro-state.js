/**
 * intro-state.js — Hand-over between preloader, hero opening and the rest of the page.
 */

export const HERO_DONE = "heroIntroDone";
// preloader (js/loader.js): reports what has been loaded; `full` resolves when the first screen starts to open
export const loader = window.WCA_LOADER || { step() {}, full: Promise.resolve() };
const INTRO_RUSH = 1.95; // s: up to here the artwork lights up faster, so that the frame does not open on plain black
export const introStep = (it, sec) => sec * (it < INTRO_RUSH ? 2.2 : 1);
export const heroDone = () => document.dispatchEvent(new CustomEvent(HERO_DONE));
