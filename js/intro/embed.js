import { play } from "./intro.js";

window.MosaicIntro = { play };
const start = () => document.querySelectorAll(".mosaic-intro").forEach((el) => play(el));
if (document.readyState === "loading") addEventListener("DOMContentLoaded", start);
else start();
