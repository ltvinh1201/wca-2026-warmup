/**
 * submit-popup.js — Submit popup: category dropdown (scss/_submit-popup.scss).
 */

// ── Submit popup: category dropdown ──
// The browser's own <select> list cannot be styled (padding, hover colour), so it is replaced by a listbox.
// The <select> stays in the form as the source of truth: value, required state, input / change events.
export const categorySelect = () => {
  const select = document.querySelector("#submit-category");
  if (!select || select.dataset.ready === "true") return;
  select.dataset.ready = "true";

  const wrap = select.closest(".submit-popup__control-wrap");
  const label = document.querySelector('label[for="submit-category"]');
  const placeholder = select.options[0].text.trim();
  const choices = [...select.options].filter((o) => o.value);

  const button = document.createElement("button");
  button.type = "button";
  button.id = "submit-category-button";
  button.className = "submit-popup__control submit-popup__select";
  button.setAttribute("role", "combobox");
  button.setAttribute("aria-haspopup", "listbox");
  button.setAttribute("aria-expanded", "false");
  button.setAttribute("aria-controls", "submit-category-list");
  button.setAttribute("aria-required", "true");
  label.id = "submit-category-label";
  label.htmlFor = button.id;
  button.setAttribute("aria-labelledby", `${label.id} ${button.id}`);

  const list = document.createElement("ul");
  list.id = "submit-category-list";
  list.className = "submit-popup__options";
  list.setAttribute("role", "listbox");
  list.setAttribute("aria-labelledby", label.id);
  list.hidden = true;
  const items = choices.map((option, i) => {
    const li = document.createElement("li");
    li.id = `submit-category-${i}`;
    li.className = "submit-popup__option";
    li.setAttribute("role", "option");
    li.textContent = option.text.trim();
    list.append(li);
    return li;
  });

  select.classList.add("submit-popup__select-native");
  select.tabIndex = -1;
  select.setAttribute("aria-hidden", "true");
  wrap.classList.add("submit-popup__control-wrap--select");
  wrap.prepend(button);
  wrap.append(list);

  let current = -1;
  const isOpen = () => !list.hidden;
  const highlight = (i) => {
    current = Math.max(0, Math.min(items.length - 1, i));
    items.forEach((el, k) => el.classList.toggle("is-current", k === current));
    button.setAttribute("aria-activedescendant", items[current].id);
    items[current].scrollIntoView({ block: "nearest" });
  };
  const sync = () => {
    const index = choices.findIndex((o) => o.value === select.value);
    button.textContent = index < 0 ? placeholder : items[index].textContent;
    button.classList.toggle("is-empty", index < 0);
    items.forEach((el, k) => el.setAttribute("aria-selected", String(k === index)));
    return index;
  };
  const toggle = (open) => {
    list.hidden = !open;
    wrap.classList.toggle("is-open", open);
    button.setAttribute("aria-expanded", String(open));
    if (open) highlight(Math.max(0, sync()));
    else button.removeAttribute("aria-activedescendant");
  };
  const choose = (i) => {
    toggle(false);
    if (select.value === choices[i].value) return;
    select.value = choices[i].value;
    select.dispatchEvent(new Event("input", { bubbles: true }));
    select.dispatchEvent(new Event("change", { bubbles: true }));
  };

  wrap.addEventListener("click", (e) => {
    const li = e.target.closest(".submit-popup__option");
    if (li) choose(items.indexOf(li));
    else if (!list.contains(e.target)) toggle(!isOpen());
  });
  list.addEventListener("pointermove", (e) => {
    const i = items.indexOf(e.target.closest(".submit-popup__option"));
    if (e.pointerType !== "touch" && i >= 0 && i !== current) highlight(i);
  });
  // keep the focus on the button while the list is used with a mouse
  list.addEventListener("mousedown", (e) => e.preventDefault());

  let typed = "";
  let typedAt = 0;
  button.addEventListener("keydown", (e) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!isOpen()) {
      if (step || e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        toggle(true);
      }
      return;
    }
    if (step) highlight(current + step);
    else if (e.key === "Home") highlight(0);
    else if (e.key === "End") highlight(items.length - 1);
    else if (e.key === "Enter" || e.key === " ") choose(current);
    else if (e.key === "Tab") return toggle(false);
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
      typed = Date.now() - typedAt < 700 ? typed + e.key.toLowerCase() : e.key.toLowerCase();
      typedAt = Date.now();
      const i = items.findIndex((el) => el.textContent.toLowerCase().startsWith(typed));
      if (i >= 0) highlight(i);
    } else return;
    e.preventDefault();
  });
  // Escape closes only the list; capture on window runs before Fancybox would close the whole popup
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.key !== "Escape" || !isOpen()) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      toggle(false);
    },
    true
  );
  document.addEventListener("pointerdown", (e) => isOpen() && !wrap.contains(e.target) && toggle(false), true);
  select.addEventListener("change", sync);
  select.form?.addEventListener("reset", () => setTimeout(sync));
  sync();
};
