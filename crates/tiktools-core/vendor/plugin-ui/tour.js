// src/tour/css.generated.ts
var css_generated_default = "/* Tour-only styles; all selectors are scoped to the tour elements. */\n.ui-tour-overlay { position: fixed; inset: 0; z-index: 2147483000; }\n.ui-tour-hole { position: absolute; border-radius: 8px; box-shadow: 0 0 0 9999px rgb(0 0 0 / 55%); transition: all 200ms; }\n.ui-tour-popover { position: absolute; box-sizing: border-box; display: flex; max-width: 19rem; max-height: calc(100vh - 16px); max-height: calc(100dvh - 16px); overflow: auto; flex-direction: column; gap: 8px; border-radius: 8px; border: 1px solid rgb(255 255 255 / 15%); background: #17171f; padding: 16px; color: white; overflow-wrap: anywhere; box-shadow: 0 20px 25px -5px rgb(0 0 0 / 10%), 0 8px 10px -6px rgb(0 0 0 / 10%); font-family: sans-serif; }\n.ui-tour-progress { font-size: 11px; color: #8b8b96; }\n.ui-tour-title { margin: 0; font-size: 16px; font-weight: 600; line-height: 20px; }\n.ui-tour-body { min-height: 0; overflow: auto; margin: 0; font-size: 14px; line-height: 20px; color: #c8c8d2; overflow-wrap: anywhere; }\n.ui-tour-body:not(:empty) { min-height: 1lh; }\n.ui-tour-title, .ui-tour-progress, .ui-tour-close { flex-shrink: 0; }\n.ui-tour-row { flex-shrink: 0; flex-wrap: wrap; margin-top: 8px; display: flex; align-items: center; justify-content: flex-end; gap: 8px; }\n.ui-tour-button { cursor: pointer; border-radius: 6px; border: 1px solid rgb(255 255 255 / 15%); background: #262631; padding: 4px 12px; font: 500 14px/20px sans-serif; color: white; }\n.ui-tour-button:hover { background: #343442; }\n.ui-tour-button-primary { border-color: transparent; background: #2563eb; }\n.ui-tour-button-primary:hover { background: #3b82f6; }\n.ui-tour-button:disabled { cursor: not-allowed; opacity: .5; }\n.ui-tour-close { align-self: flex-end; cursor: pointer; border: 0; background: transparent; color: inherit; font: inherit; }\n@media (prefers-reduced-motion: reduce) { .ui-tour-hole { transition: none; } }\n";

// src/tour/styles.ts
var OVERLAY_CLASSES = "ui-tour-overlay";
var HOLE_CLASSES = "ui-tour-hole";
var POP_CLASSES = "ui-tour-popover";
var ACTIVE_CLASSES = "ui-tour-active-element";
var PROGRESS_CLASSES = "ui-tour-progress";
var TITLE_CLASSES = "ui-tour-title";
var BODY_CLASSES = "ui-tour-body";
var ROW_CLASSES = "ui-tour-row";
var BUTTON_CLASSES = "ui-tour-button";
var PRIMARY_BUTTON_CLASSES = `${BUTTON_CLASSES} ui-tour-button-primary`;
function ensureTourStyles(nonce) {
  if (document.getElementById("tour-engine-styles")) return;
  const style = document.createElement("style");
  style.id = "tour-engine-styles";
  if (nonce !== void 0) style.nonce = nonce;
  style.textContent = css_generated_default;
  document.head.append(style);
}

// src/tour/dom.ts
function composedParent(el) {
  const root = el.getRootNode();
  return el.assignedSlot ?? el.parentElement ?? (root instanceof ShadowRoot ? root.host : null);
}
function hasBlockingModal(root, invoker) {
  const dialogs = root.querySelectorAll('dialog[open], [role="dialog"][aria-modal="true"], [role="alertdialog"][aria-modal="true"]');
  for (const dialog of Array.from(dialogs)) {
    let containsInvoker = false;
    for (let el = invoker; el; el = composedParent(el)) {
      if (el === dialog) {
        containsInvoker = true;
        break;
      }
    }
    if (containsInvoker) continue;
    let hidden = false;
    for (let el = dialog; el; el = composedParent(el)) {
      if (el.matches('[hidden], [inert], [aria-hidden="true"], dialog:not([open])')) {
        hidden = true;
        break;
      }
      if (typeof dialog.checkVisibility !== "function") {
        const style = window.getComputedStyle(el);
        if (style.display === "none" || style.visibility === "hidden") {
          hidden = true;
          break;
        }
      }
    }
    if (hidden || typeof dialog.checkVisibility === "function" && !dialog.checkVisibility({ checkVisibilityCSS: true })) continue;
    if (dialog.getAttribute("aria-modal") === "true") return true;
    try {
      if (typeof CSS !== "undefined" && typeof CSS.supports === "function" && CSS.supports("selector(:modal)") && dialog.matches(":modal")) return true;
    } catch {
    }
  }
  for (const el of Array.from(root.querySelectorAll("*"))) {
    if (el.shadowRoot && hasBlockingModal(el.shadowRoot, invoker)) return true;
  }
  return false;
}
function isTextControl(element) {
  return element instanceof HTMLTextAreaElement || element instanceof HTMLInputElement && !["checkbox", "radio", "button", "submit", "reset", "image", "hidden"].includes(element.type);
}
function editableTarget(target) {
  if (!(target instanceof HTMLElement)) return false;
  return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement || target.isContentEditable;
}
function focusableControl(element) {
  if (element.matches(":disabled") || element.closest('[hidden], [inert], [aria-hidden="true"]') || element instanceof HTMLInputElement && element.type === "hidden") return false;
  for (let parent = element; parent; parent = parent.parentElement) {
    const style = window.getComputedStyle(parent);
    if (style.display === "none" || style.visibility === "hidden") return false;
  }
  return true;
}
function setNativeValue(control, value) {
  const prototype = control instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : control instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(prototype, "value");
  if (descriptor?.set) descriptor.set.call(control, value);
  else control.value = value;
}
function dispatchInputAndChange(element) {
  element.dispatchEvent(new Event("input", { bubbles: true }));
  element.dispatchEvent(new Event("change", { bubbles: true }));
}
function performAction(element, action) {
  if (!(element instanceof HTMLElement)) return;
  if (action.type === "focus") {
    element.focus({ preventScroll: true });
    return;
  }
  if (action.type === "click") {
    element.click();
    return;
  }
  if (action.type === "input" && isTextControl(element) && element.type !== "file") {
    const value = action.append === true ? `${element.value}${action.value}` : action.value;
    setNativeValue(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
    return;
  }
  if (action.type === "select" && element instanceof HTMLSelectElement) {
    setNativeValue(element, action.value);
    dispatchInputAndChange(element);
    return;
  }
  if (action.type === "check" && element instanceof HTMLInputElement && ["checkbox", "radio"].includes(element.type)) {
    element.checked = action.checked;
    dispatchInputAndChange(element);
  }
}
function completionEvents(completion) {
  if (completion.type === "click") return ["click"];
  if (completion.type === "input") return ["input"];
  return ["change"];
}
function completionMatches(element, completion) {
  if (completion.type === "click") return true;
  if (completion.type === "input" && isTextControl(element)) {
    return completion.value === void 0 || element.value === completion.value;
  }
  if (completion.type === "select" && element instanceof HTMLSelectElement) {
    return completion.value === void 0 || element.value === completion.value;
  }
  if (completion.type === "check" && element instanceof HTMLInputElement && ["checkbox", "radio"].includes(element.type)) {
    return completion.checked === void 0 || element.checked === completion.checked;
  }
  return false;
}
function effectiveCompletion(step) {
  if (step.completion) return step.completion;
  if (step.interactive === true) return { type: "click" };
  return null;
}
function blocksManualAdvance(step) {
  return effectiveCompletion(step) !== null || step.advanceWhen !== void 0;
}
function resolveTarget(target) {
  if (typeof target === "string") return document.querySelector(target);
  return target();
}
function visibleTarget(element) {
  if (element.closest("[hidden]")) return false;
  if (element instanceof HTMLElement && typeof element.checkVisibility === "function") {
    return element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
  }
  return true;
}

// src/tour/start.ts
var tourIds = 0;
var activeTours = /* @__PURE__ */ new WeakMap();
function startTour(steps, labels, options = {}) {
  const tourId = ++tourIds;
  let index = 0;
  let phase = "idle";
  const previous = activeTours.get(document);
  let focused = document.activeElement;
  while (focused?.shadowRoot?.activeElement) focused = focused.shadowRoot.activeElement;
  const invoker = previous ? previous.invoker : focused instanceof HTMLElement && focused.isConnected ? focused : null;
  let interactionAdvanced = false;
  let token = 0;
  let poller;
  let performTimer;
  let waitTimer;
  let resolveWait;
  let resizeObserver = null;
  let currentElement = null;
  let currentStep = null;
  const listeners = [];
  if (options.injectStyles !== false) ensureTourStyles(options.nonce);
  const overlay = document.createElement("div");
  overlay.className = OVERLAY_CLASSES;
  overlay.style.margin = "0";
  overlay.style.padding = "0";
  overlay.style.border = "0";
  overlay.style.background = "transparent";
  overlay.style.overflow = "visible";
  overlay.style.maxWidth = "none";
  overlay.style.maxHeight = "none";
  overlay.style.width = "100vw";
  overlay.style.visibility = "hidden";
  overlay.style.height = "100vh";
  const hole = document.createElement("div");
  hole.className = HOLE_CLASSES;
  if (options.animated === false) hole.style.transition = "none";
  hole.setAttribute("aria-hidden", "true");
  const pop = document.createElement("div");
  pop.className = `${POP_CLASSES}${options.popoverClass ? ` ${options.popoverClass}` : ""}`;
  pop.setAttribute("role", "dialog");
  pop.setAttribute("aria-live", "polite");
  overlay.append(hole, pop);
  document.body.append(overlay);
  function syncOverlayHost(element) {
    const dialog = element.closest("dialog[open]");
    const host = dialog ?? document.body;
    if (overlay.parentElement !== host) host.append(overlay);
  }
  function removeListenerRegistrations() {
    for (const registration of listeners.splice(0)) {
      registration.element.removeEventListener(registration.type, registration.listener, true);
    }
  }
  function clearStepArtifacts() {
    if (waitTimer !== void 0) clearTimeout(waitTimer);
    waitTimer = void 0;
    const wake = resolveWait;
    resolveWait = void 0;
    wake?.();
    if (poller !== void 0) clearInterval(poller);
    poller = void 0;
    if (performTimer !== void 0) clearTimeout(performTimer);
    performTimer = void 0;
    resizeObserver?.disconnect();
    resizeObserver = null;
    removeListenerRegistrations();
    currentElement?.classList.remove(ACTIVE_CLASSES);
    currentElement = null;
    currentStep = null;
    overlay.style.visibility = "hidden";
    overlay.style.pointerEvents = "none";
    pop.replaceChildren();
    pop.removeAttribute("aria-modal");
    interactionAdvanced = false;
  }
  function live(version) {
    return phase !== "closed" && token === version;
  }
  function waitDelay() {
    return new Promise((resolve) => {
      resolveWait = resolve;
      waitTimer = setTimeout(() => {
        waitTimer = void 0;
        resolveWait = void 0;
        resolve();
      }, 40);
    });
  }
  async function applyNavigate(step, context) {
    if (typeof step.navigate === "function") {
      await step.navigate(context);
      return;
    }
    if (typeof step.navigate !== "string") return;
    if (step.navigate.startsWith("#")) {
      if (window.location.hash !== step.navigate) window.location.hash = step.navigate;
      return;
    }
    window.location.assign(step.navigate);
  }
  function additionalWaitReady(step) {
    if (step.waitFor === void 0) return true;
    if (typeof step.waitFor === "string") return document.querySelector(step.waitFor) !== null;
    return step.waitFor();
  }
  async function waitForTarget(step, version) {
    const timeout = step.timeoutMs ?? options.defaultTimeoutMs ?? 2e3;
    const started = Date.now();
    while (live(version)) {
      const element = resolveTarget(step.selector);
      if (!live(version)) return null;
      const ready = element && visibleTarget(element) && additionalWaitReady(step);
      if (!live(version)) return null;
      if (ready) return element;
      if (Date.now() - started >= timeout) return null;
      await waitDelay();
    }
    return null;
  }
  function missingStepDirection(direction) {
    index += direction === "backward" ? -1 : 1;
  }
  async function showStep(direction, version) {
    try {
      while (live(version)) {
        const step = steps[index];
        if (!step) {
          close(true);
          return;
        }
        const context = { direction, index, step };
        await applyNavigate(step, context);
        if (!live(version)) return;
        await step.prepare?.(context);
        if (!live(version)) return;
        const element = await waitForTarget(step, version);
        if (!live(version)) return;
        if (element) {
          render(element, step, version);
          return;
        }
        const recovery = options.onTargetMissing?.(step, index);
        if (!live(version)) return;
        if (recovery === false) {
          phase = "recovery";
          return;
        }
        if (step.onMissing === "stop") {
          close(false);
          return;
        }
        missingStepDirection(direction);
        if (index < 0) {
          close(false);
          return;
        }
      }
    } catch (error) {
      if (live(version)) fail(error);
    }
  }
  function listen(element, type, listener) {
    element.addEventListener(type, listener, true);
    listeners.push({ element, type, listener });
  }
  function forwardFromInteraction() {
    if (interactionAdvanced || phase !== "rendered") return;
    interactionAdvanced = true;
    if (options.controlled) forward();
    else go(1);
  }
  function setupCompletion(element, step) {
    const completion = effectiveCompletion(step);
    if (completion) {
      const listener = (event) => {
        const target = event.target instanceof Element ? event.target : element;
        if (!overlay.contains(target) && completionMatches(target, completion)) forwardFromInteraction();
      };
      for (const type of completionEvents(completion)) listen(element, type, listener);
    }
    if (step.advanceWhen !== void 0) {
      poller = setInterval(() => {
        try {
          if (step.advanceWhen?.() === true) {
            if (poller !== void 0) clearInterval(poller);
            poller = void 0;
            forwardFromInteraction();
          }
        } catch (error) {
          if (phase === "rendered") fail(error);
        }
      }, 100);
    }
  }
  function focusTarget(element, step) {
    const mode = step.focus ?? (effectiveCompletion(step) ? "target" : "popover");
    if (mode === "none") return;
    if (mode === "target" && element instanceof HTMLElement) {
      const completion = effectiveCompletion(step);
      const selector = 'button, a[href], input, select, textarea, [tabindex], [contenteditable="true"]';
      const eligible = (candidate) => {
        if (overlay.contains(candidate) || !focusableControl(candidate)) return false;
        if (candidate.tabIndex < 0 && !candidate.hasAttribute("tabindex") && !candidate.isContentEditable) return false;
        if (completion?.type === "input") return isTextControl(candidate);
        if (completion?.type === "select") return candidate instanceof HTMLSelectElement;
        if (completion?.type === "check") return candidate instanceof HTMLInputElement && ["checkbox", "radio"].includes(candidate.type);
        return true;
      };
      const target = [element, ...Array.from(element.querySelectorAll(selector))].find(eligible);
      target?.focus({ preventScroll: true });
      return;
    }
    if (mode === "popover") {
      pop.tabIndex = -1;
      pop.focus({ preventScroll: true });
    }
  }
  function render(element, step, version) {
    if (!live(version)) return;
    currentElement?.classList.remove(ACTIVE_CLASSES);
    currentElement = element;
    currentStep = step;
    element.classList.add(ACTIVE_CLASSES);
    syncOverlayHost(element);
    if (!live(version)) return;
    overlay.style.visibility = "visible";
    const smooth = options.smoothScroll ?? !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    element.scrollIntoView({ block: "nearest", behavior: smooth ? "smooth" : "instant" });
    if (!live(version)) return;
    pop.innerHTML = "";
    const titleId = `tiktools-tour-title-${tourId}-${index}`;
    if (options.showClose === true) {
      const closeButton = document.createElement("button");
      closeButton.type = "button";
      closeButton.className = "ui-tour-close";
      closeButton.textContent = "\xD7";
      closeButton.setAttribute("aria-label", options.closeText ?? labels.skip);
      closeButton.title = options.closeText ?? labels.skip;
      closeButton.onclick = () => {
        if (live(version) && phase === "rendered") requestClose();
      };
      pop.append(closeButton);
    }
    const progressText = step.progressText ?? options.formatProgress?.(index, steps.length) ?? `${index + 1} / ${steps.length}`;
    if (!live(version)) return;
    if (options.progress !== false && progressText) {
      const progress = document.createElement("span");
      progress.className = PROGRESS_CLASSES;
      progress.textContent = progressText;
      pop.append(progress);
    }
    const title = document.createElement("strong");
    title.id = titleId;
    title.className = TITLE_CLASSES;
    if (step.titleHtml !== void 0) title.innerHTML = step.titleHtml;
    else title.textContent = step.title;
    if (!live(version)) return;
    const body = document.createElement("div");
    body.id = `${titleId}-body`;
    body.className = BODY_CLASSES;
    if (step.bodyHtml !== void 0) body.innerHTML = step.bodyHtml;
    else body.textContent = step.body;
    if (!live(version)) return;
    pop.setAttribute("aria-labelledby", titleId);
    pop.setAttribute("aria-describedby", body.id);
    const row = document.createElement("div");
    row.className = ROW_CLASSES;
    const skip = document.createElement("button");
    skip.type = "button";
    skip.className = BUTTON_CLASSES;
    skip.textContent = labels.skip;
    skip.onclick = () => {
      if (live(version) && phase === "rendered") stop();
    };
    const back = document.createElement("button");
    back.type = "button";
    back.className = `${BUTTON_CLASSES} ui-tour-back`;
    back.textContent = labels.back;
    back.disabled = index === 0;
    back.onclick = () => {
      if (live(version) && phase === "rendered") backward();
    };
    if (!options.controlled) row.append(skip);
    if (options.showBack !== false) row.append(back);
    const handsOff = blocksManualAdvance(step);
    const focus = step.focus ?? (effectiveCompletion(step) ? "target" : "popover");
    const modal = !handsOff && focus === "popover" && step.perform?.type !== "focus";
    if (modal) pop.setAttribute("aria-modal", "true");
    else pop.removeAttribute("aria-modal");
    overlay.style.pointerEvents = modal ? "auto" : "none";
    pop.style.pointerEvents = "auto";
    if (!handsOff && options.showNext !== false) {
      const next = document.createElement("button");
      next.type = "button";
      next.className = `${PRIMARY_BUTTON_CLASSES} ui-tour-next`;
      next.textContent = index === steps.length - 1 ? labels.done : labels.next;
      next.onclick = () => {
        if (live(version) && phase === "rendered") forward();
      };
      row.append(next);
    }
    pop.append(title, body, row);
    if (!live(version)) return;
    pop.scrollTop = 0;
    body.scrollTop = 0;
    phase = "rendered";
    setupCompletion(element, step);
    if (step.perform) {
      performTimer = setTimeout(() => {
        try {
          if (live(version) && phase === "rendered" && currentElement === element && step.perform) performAction(element, step.perform);
        } catch (error) {
          if (live(version)) fail(error);
        }
      }, step.performDelayMs ?? options.performDelayMs ?? 150);
    }
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(() => {
        try {
          layout();
        } catch (error) {
          if (live(version)) fail(error);
        }
      });
      resizeObserver.observe(element);
      resizeObserver.observe(pop);
    }
    layout();
    if (!live(version)) return;
    focusTarget(element, step);
    if (!live(version)) return;
    invoke(() => options.onStep?.(index, step));
  }
  function popoverCoordinates(placement, rect, width, height, align) {
    const horizontal = align === "start" ? rect.left : align === "end" ? rect.right - width : rect.left + rect.width / 2 - width / 2;
    const vertical = align === "start" ? rect.top : align === "end" ? rect.bottom - height : rect.top + rect.height / 2 - height / 2;
    if (placement === "top") return { left: horizontal, top: rect.top - height - 10 };
    if (placement === "left") return { left: rect.left - width - 10, top: vertical };
    if (placement === "right") return { left: rect.right + 10, top: vertical };
    return { left: horizontal, top: rect.bottom + 10 };
  }
  function clampPopoverPosition(left, top, width, height) {
    const maxLeft = Math.max(8, window.innerWidth - width - 8);
    const maxTop = Math.max(8, window.innerHeight - height - 8);
    return {
      left: Math.min(Math.max(8, left), maxLeft),
      top: Math.min(Math.max(8, top), maxTop)
    };
  }
  function targetOverlapArea(position, rect, width, height) {
    const horizontal = Math.max(
      0,
      Math.min(position.left + width, rect.right) - Math.max(position.left, rect.left)
    );
    const vertical = Math.max(
      0,
      Math.min(position.top + height, rect.bottom) - Math.max(position.top, rect.top)
    );
    return horizontal * vertical;
  }
  function layout() {
    if (phase !== "rendered" || !currentElement || !currentStep) return;
    const rect = currentElement.getBoundingClientRect();
    const pad = 6;
    hole.style.top = `${rect.top - pad}px`;
    hole.style.left = `${rect.left - pad}px`;
    hole.style.width = `${rect.width + pad * 2}px`;
    hole.style.height = `${rect.height + pad * 2}px`;
    const width = Math.min(304, Math.max(120, window.innerWidth - 16));
    pop.style.width = `${width}px`;
    const measured = pop.getBoundingClientRect();
    const height = measured.height || 140;
    const preferred = currentStep.placement ?? "auto";
    const placements = preferred === "auto" ? ["bottom", "top", "right", "left"] : [preferred];
    let best = null;
    for (const placement of placements) {
      const raw = popoverCoordinates(placement, rect, width, height, currentStep.align ?? "center");
      const coordinates2 = clampPopoverPosition(raw.left, raw.top, width, height);
      const overlap = targetOverlapArea(coordinates2, rect, width, height);
      if (overlap === 0) {
        best = { ...coordinates2, overlap };
        break;
      }
      if (!best || overlap < best.overlap) best = { ...coordinates2, overlap };
    }
    const coordinates = best ?? clampPopoverPosition(0, rect.bottom + 10, width, height);
    pop.style.left = `${coordinates.left}px`;
    pop.style.top = `${coordinates.top}px`;
  }
  function forward() {
    if (phase !== "rendered") return;
    if (!options.controlled) {
      go(1);
      return;
    }
    invoke(index === steps.length - 1 ? options.onDoneClick ?? options.onNextClick : options.onNextClick);
  }
  function backward() {
    if (phase !== "rendered" || index === 0) return;
    if (!options.controlled) {
      go(-1);
      return;
    }
    invoke(options.onBackClick);
  }
  function requestClose() {
    if (phase !== "rendered") return;
    if (!options.controlled) {
      stop();
      return;
    }
    if (options.onCloseClick) invoke(options.onCloseClick);
    else stop();
  }
  function invoke(callback) {
    if (!callback || phase !== "rendered") return;
    const version = token;
    try {
      Promise.resolve(callback()).catch((error) => {
        if (live(version)) fail(error);
      });
    } catch (error) {
      if (live(version)) fail(error);
    }
  }
  function begin(nextIndex, direction) {
    const version = ++token;
    phase = "moving";
    clearStepArtifacts();
    if (!live(version)) return;
    index = nextIndex;
    void showStep(direction, version);
  }
  function moveTo(nextIndex) {
    if (phase === "closed" || !Number.isInteger(nextIndex) || nextIndex < 0 || nextIndex >= steps.length) return;
    const direction = nextIndex < index ? "backward" : "forward";
    begin(nextIndex, direction);
  }
  function go(delta) {
    if (phase !== "rendered") return;
    if (delta < 0 && index === 0) return;
    begin(index + delta, delta < 0 ? "backward" : "forward");
  }
  function trapTab(event) {
    if (event.key !== "Tab" || pop.getAttribute("aria-modal") !== "true") return;
    const focusable = Array.from(pop.querySelectorAll(
      'a[href], button, input, select, textarea, [tabindex], [contenteditable="true"]'
    )).filter((element) => element.tabIndex >= 0 && focusableControl(element)).sort((left, right) => (left.tabIndex || Number.MAX_SAFE_INTEGER) - (right.tabIndex || Number.MAX_SAFE_INTEGER));
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!first || !last) {
      event.preventDefault();
      pop.focus();
    } else if (event.shiftKey && (document.activeElement === first || !pop.contains(document.activeElement) || document.activeElement === pop)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (document.activeElement === last || !pop.contains(document.activeElement) || document.activeElement === pop)) {
      event.preventDefault();
      first.focus();
    }
  }
  function keyboard(event) {
    if (phase !== "rendered") return;
    trapTab(event);
    if (options.keyboard === false) return;
    if (event.key === "Escape") {
      event.preventDefault();
      requestClose();
      return;
    }
    if (editableTarget(event.target)) return;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      backward();
    }
    if (event.key === "ArrowRight" && (!currentStep || !blocksManualAdvance(currentStep))) {
      event.preventDefault();
      forward();
    }
  }
  let settleFinished = () => {
  };
  let settled = false;
  const finished = new Promise((resolve) => {
    settleFinished = resolve;
  });
  function settle(completed) {
    if (settled) return;
    settled = true;
    settleFinished(completed);
    try {
      void Promise.resolve(options.onFinish?.(completed)).catch(() => {
      });
    } catch {
    }
  }
  function cleanup() {
    clearStepArtifacts();
    token += 1;
    window.removeEventListener("resize", layout);
    window.removeEventListener("scroll", layout, true);
    window.removeEventListener("keydown", keyboard, true);
    overlay.remove();
  }
  function close(completed) {
    if (phase === "closed") return;
    phase = "closed";
    cleanup();
    if (activeTours.get(document)?.handle === handle) activeTours.delete(document);
    const blocked = invoker?.isConnected && hasBlockingModal(document, invoker);
    if (!blocked && invoker?.isConnected && !invoker.matches(":disabled") && !invoker.closest("[hidden], [inert], dialog:not([open])")) {
      try {
        invoker.focus({ preventScroll: true });
      } catch {
      }
    }
    settle(completed);
  }
  function fail(error) {
    if (phase === "closed") return;
    try {
      if (options.onError) void Promise.resolve(options.onError(error)).catch(() => {
      });
      else console.error(error);
    } catch {
    } finally {
      close(false);
    }
  }
  function stop() {
    close(false);
  }
  overlay.addEventListener("click", (event) => {
    if (options.closeOnOverlayClick !== false && event.target === overlay) requestClose();
  });
  window.addEventListener("resize", layout);
  window.addEventListener("scroll", layout, true);
  window.addEventListener("keydown", keyboard, true);
  const handle = {
    stop,
    active: () => phase !== "closed",
    current: () => index,
    next: forward,
    back: backward,
    finished,
    moveTo,
    refresh: layout,
    element: () => currentElement
  };
  activeTours.set(document, { handle, invoker });
  previous?.handle.stop();
  if (activeTours.get(document)?.handle === handle) {
    if (steps.length === 0) close(true);
    else if (options.autoStart !== false) begin(0, "forward");
  }
  return handle;
}
export {
  startTour
};
