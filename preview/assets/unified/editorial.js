import {
  scoreSearchEntries,
  validateNewsletterEmail,
  computeReadingProgress,
  calculateCartSubtotal,
} from './editorial-utils.mjs';

const STORAGE_KEY = 'sog-editorial-saved-v2';
const CART_STORAGE_KEY = 'sog-editorial-cart-v1';
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const header = document.getElementById('site-header');
const progressFill = document.querySelector('[data-reading-progress]');
const railProgressLabel = document.querySelector('[data-rail-progress]');

/* ==========================================================================
 * 1. Header Scroll Elevation, Reading Progress & Margin Rail Scroll Spy
 * ========================================================================== */

function createSpyGroup(selector) {
  const anchors = [...document.querySelectorAll(selector)];
  const targets = [...new Set(anchors.map((a) => a.hash))]
    .map((hash) => document.getElementById(hash.slice(1)))
    .filter(Boolean);
  return { anchors, targets };
}

const spyGroups = [
  createSpyGroup('.rail-links a[href^="#"]'),
  createSpyGroup('.rail-picks-list a[href^="#"]'),
];

let scrollTicking = false;

function syncScrollState() {
  scrollTicking = false;
  if (header) {
    header.dataset.scrolled = String(window.scrollY > 24);
  }

  const ratio = computeReadingProgress(
    window.scrollY,
    document.documentElement.scrollHeight,
    window.innerHeight,
  );

  if (progressFill) {
    progressFill.style.transform = `scaleX(${ratio})`;
  }
  if (railProgressLabel) {
    railProgressLabel.textContent = `${Math.round(ratio * 100)}%`;
  }

  for (const group of spyGroups) {
    if (!group.targets.length) continue;
    const active = group.targets
      .filter((el) => el.getBoundingClientRect().top <= 160)
      .at(-1);
    for (const anchor of group.anchors) {
      if (active && anchor.hash === `#${active.id}`) {
        anchor.setAttribute('aria-current', 'location');
      } else {
        anchor.removeAttribute('aria-current');
      }
    }
  }
}

function requestScrollSync() {
  if (!scrollTicking) {
    scrollTicking = true;
    requestAnimationFrame(syncScrollState);
  }
}

window.addEventListener('scroll', requestScrollSync, { passive: true });
window.addEventListener('resize', requestScrollSync, { passive: true });
syncScrollState();

/* ==========================================================================
 * 2. Dialogs & Drawers Management (Search, Saved Gifts, Mobile Menu)
 * ========================================================================== */

const dialogOpeners = new WeakMap();

function openDialog(dialog, opener, focusEl) {
  if (!dialog || dialog.open) return;
  if (opener) dialogOpeners.set(dialog, opener);
  dialog.showModal();
  (focusEl || dialog.querySelector('[data-close]') || dialog)?.focus({ preventScroll: true });
}

function closeDialog(dialog) {
  if (!dialog || !dialog.open) return;
  dialog.close();
}

for (const dialog of document.querySelectorAll('dialog.modal')) {
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) closeDialog(dialog);
  });
  dialog.addEventListener('close', () => {
    const opener = dialogOpeners.get(dialog);
    if (opener && opener.isConnected) opener.focus({ preventScroll: true });
  });
  for (const closeBtn of dialog.querySelectorAll('[data-close]')) {
    closeBtn.addEventListener('click', () => closeDialog(dialog));
  }
}

/* ==========================================================================
 * 3. Saved Gifts & Guides (Persistent localStorage)
 * ========================================================================== */

const savedDialog = document.getElementById('saved');
let confirmingClearAll = false;

function getSaved() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(parsed)
      ? parsed.filter((item) => item && typeof item.title === 'string' && typeof item.url === 'string')
      : [];
  } catch {
    return [];
  }
}

function putSaved(items) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    return true;
  } catch {
    return false;
  }
}

function createEl(tag, text = '', className = '') {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (className) el.className = className;
  return el;
}

function createTrashSvg() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '16');
  svg.setAttribute('height', '16');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.75');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of [
    'M3 6h18',
    'M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6',
    'M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2',
  ]) {
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', d);
    svg.append(p);
  }
  return svg;
}

function syncSaveUi() {
  const entries = getSaved();
  const count = entries.length;

  for (const el of document.querySelectorAll('[data-saved-count]')) {
    el.textContent = `(${count})`;
    el.dataset.empty = count === 0 ? 'true' : 'false';
  }

  for (const btn of document.querySelectorAll('[data-open="saved"]')) {
    btn.setAttribute('aria-label', `Saved gifts (${count})`);
  }

  const pageSlug = document.body.dataset.pageSlug || '';
  const inThisGuideCount = pageSlug
    ? entries.filter((item) => item.pageSlug === pageSlug).length
    : 0;
  for (const el of document.querySelectorAll('[data-guide-saved-count]')) {
    el.textContent = `${inThisGuideCount} saved`;
  }

  for (const button of document.querySelectorAll('[data-save]')) {
    const url = button.dataset.url;
    const isSaved = entries.some((item) => item.url === url);
    const labelSpan = button.querySelector('[data-save-label]');
    if (labelSpan && !button.dataset.originalLabel) {
      button.dataset.originalLabel = labelSpan.textContent;
    }
    const baseLabel = button.dataset.originalLabel || 'Save';
    if (labelSpan) labelSpan.textContent = isSaved ? 'Saved' : baseLabel;
    button.setAttribute('aria-pressed', String(isSaved));
    const title = button.dataset.title || '';
    if (title) {
      button.setAttribute(
        'aria-label',
        isSaved ? `Saved: ${title} (click to remove)` : `${baseLabel}: ${title}`,
      );
    }
  }
}

function renderSavedDrawer() {
  if (!savedDialog) return;
  const entries = getSaved();
  const count = entries.length;
  const noun = count === 1 ? 'item' : 'items';

  const summary = savedDialog.querySelector('[data-saved-summary]');
  const footerCount = savedDialog.querySelector('[data-saved-footer-count]');
  const clearBtn = savedDialog.querySelector('[data-saved-clear]');
  const listWrap = savedDialog.querySelector('[data-saved-list]');

  if (summary) summary.textContent = `Saved in your browser · ${count} ${noun}`;
  if (footerCount) footerCount.textContent = `${count} saved ${noun}`;
  if (clearBtn) clearBtn.hidden = count === 0;
  if (!listWrap) return;

  listWrap.replaceChildren();

  if (confirmingClearAll && count > 0) {
    const banner = createEl('div', '', 'saved-confirm-banner');
    banner.setAttribute('role', 'alert');
    banner.append(createEl('p', `Clear all ${count} saved ${noun} from this browser?`));
    const row = createEl('div', '', 'saved-confirm-actions');
    const keep = createEl('button', 'Keep items', 'share-btn');
    keep.type = 'button';
    keep.addEventListener('click', () => {
      confirmingClearAll = false;
      renderSavedDrawer();
    });
    const confirmYes = createEl('button', 'Yes, clear all', 'btn-editorial-primary');
    confirmYes.type = 'button';
    confirmYes.addEventListener('click', () => {
      confirmingClearAll = false;
      if (putSaved([])) {
        syncSaveUi();
        renderSavedDrawer();
      }
    });
    row.append(keep, confirmYes);
    banner.append(row);
    listWrap.append(banner);
  }

  if (count === 0) {
    const empty = createEl('div', '', 'saved-empty');
    empty.append(
      createEl('h3', 'No saved gifts yet'),
      createEl('p', 'Save guides, individual gift picks, or research stories as you browse. Your shortlist stays in this browser.'),
    );
    const browse = createEl('a', 'Explore Gift Guides', 'btn-editorial-primary');
    browse.href = './index.html#guides';
    browse.addEventListener('click', () => closeDialog(savedDialog));
    empty.append(browse);
    listWrap.append(empty);
    return;
  }

  const ul = createEl('ul', '', 'saved-cards');
  for (const entry of entries) {
    const li = createEl('li', '', 'saved-card');

    const thumb = createEl('a', '', 'saved-card-thumb');
    thumb.href = entry.url;
    thumb.setAttribute('tabindex', '-1');
    thumb.setAttribute('aria-hidden', 'true');
    thumb.addEventListener('click', () => closeDialog(savedDialog));
    if (entry.image) {
      const img = document.createElement('img');
      img.src = entry.image;
      img.alt = '';
      img.loading = 'lazy';
      thumb.append(img);
    }

    const info = createEl('div', '', 'saved-card-info');
    const metaParts = [entry.kind || 'Saved item'];
    if (entry.price) metaParts.push(entry.price);
    info.append(createEl('div', metaParts.join(' · '), 'saved-card-meta'));

    const link = createEl('a', entry.title, 'saved-card-title');
    link.href = entry.url;
    link.addEventListener('click', () => closeDialog(savedDialog));
    info.append(link);

    const removeBtn = createEl('button', '', 'saved-card-remove');
    removeBtn.type = 'button';
    removeBtn.setAttribute('aria-label', `Remove ${entry.title}`);
    removeBtn.append(createTrashSvg());
    removeBtn.addEventListener('click', () => {
      const next = getSaved().filter((item) => item.url !== entry.url);
      if (putSaved(next)) {
        confirmingClearAll = false;
        syncSaveUi();
        renderSavedDrawer();
      }
    });

    li.append(thumb, info, removeBtn);
    ul.append(li);
  }
  listWrap.append(ul);
}

for (const btn of document.querySelectorAll('[data-save]')) {
  btn.addEventListener('click', () => {
    const url = btn.dataset.url;
    const title = btn.dataset.title;
    if (!url || !title) return;
    const entries = getSaved();
    const exists = entries.some((item) => item.url === url);
    const next = exists
      ? entries.filter((item) => item.url !== url)
      : [
          {
            url,
            title,
            image: btn.dataset.image || '',
            kind: btn.dataset.kind || 'Saved item',
            price: btn.dataset.price || '',
            pageSlug: btn.dataset.pageSlug || document.body.dataset.pageSlug || '',
          },
          ...entries,
        ];
    if (putSaved(next)) {
      syncSaveUi();
      if (savedDialog?.open) renderSavedDrawer();
    }
  });
}

savedDialog?.querySelector('[data-saved-clear]')?.addEventListener('click', () => {
  confirmingClearAll = !confirmingClearAll;
  renderSavedDrawer();
});

window.addEventListener('storage', (event) => {
  if (event.key === STORAGE_KEY) {
    syncSaveUi();
    if (savedDialog?.open) renderSavedDrawer();
  }
});

syncSaveUi();

/* ==========================================================================
 * 4. Client-Side Publication Search (Real Index of Guides, Story & 55 Picks)
 * ========================================================================== */

const searchDialog = document.getElementById('search');
const searchInput = searchDialog?.querySelector('input[type="search"]');
const searchStatus = searchDialog?.querySelector('[data-search-status]');
const searchResults = searchDialog?.querySelector('[data-search-results]');
let searchIndexPromise = null;

function loadSearchIndex() {
  if (!searchIndexPromise) {
    const indexUrl = document.body.dataset.searchIndex || './assets/unified/preview-search-index.json';
    searchIndexPromise = fetch(indexUrl)
      .then((res) => {
        if (!res.ok) throw new Error('Unable to load search index');
        return res.json();
      })
      .catch((err) => {
        searchIndexPromise = null;
        throw err;
      });
  }
  return searchIndexPromise;
}

async function runSearch() {
  if (!searchInput || !searchResults || !searchStatus) return;
  const raw = searchInput.value.trim();
  searchResults.replaceChildren();

  if (!raw) {
    searchStatus.textContent = 'Search across gift guides, essays, and all 55 curated picks.';
    return;
  }

  searchStatus.textContent = 'Searching…';
  try {
    const entries = await loadSearchIndex();
    const matches = scoreSearchEntries(entries, raw);
    searchStatus.textContent = matches.length
      ? `${matches.length} ${matches.length === 1 ? 'result' : 'results'}`
      : `No matches found for "${raw}".`;

    for (const item of matches.slice(0, 20)) {
      const a = createEl('a', '', 'search-result-item');
      a.href = item.url;
      a.addEventListener('click', () => closeDialog(searchDialog));
      const metaLabel = [item.kind, item.guideTitle, item.price].filter(Boolean).join(' · ');
      a.append(
        createEl('span', metaLabel, 'search-result-meta'),
        createEl('strong', item.title),
        createEl('small', item.description),
      );
      searchResults.append(a);
    }
  } catch {
    searchStatus.textContent = 'Search index is currently unavailable.';
  }
}

searchInput?.addEventListener('input', () => {
  void runSearch();
});

for (const trigger of document.querySelectorAll('[data-open]')) {
  trigger.addEventListener('click', () => {
    const targetId = trigger.dataset.open;
    const dialog = document.getElementById(targetId);
    if (!dialog) return;
    if (dialog === savedDialog) {
      confirmingClearAll = false;
      renderSavedDrawer();
    }
    if (dialog === cartDialog) {
      renderCartDrawer();
    }
    if (dialog === searchDialog) {
      void runSearch();
    }
    const focusEl = dialog === searchDialog ? searchInput : dialog.querySelector('[data-close]');
    openDialog(dialog, trigger, focusEl);
  });
}

/* ==========================================================================
 * 5. Citations, Bi-Directional Return Links & Smooth Anchor Scrolling
 * ========================================================================== */

const articleRoot = document.querySelector('[data-editorial]');
if (articleRoot) {
  const inlineCitations = [...articleRoot.querySelectorAll('sup a[href^="#S"]')];
  inlineCitations.forEach((link, idx) => {
    const sourceEl = document.getElementById(link.hash.slice(1));
    const returnsWrap = sourceEl?.querySelector('[data-source-returns]');
    if (!returnsWrap) return;
    if (!link.id) link.id = `citation-return-${idx + 1}`;
    const backLink = createEl('a', `↩ Return to citation ${idx + 1}`, 'source-return-link');
    backLink.href = `#${link.id}`;
    returnsWrap.append(backLink);
  });
}

let highlightTimer = null;
function pulseCitationTarget(el) {
  for (const prev of document.querySelectorAll('.is-citation-target')) {
    prev.classList.remove('is-citation-target');
  }
  clearTimeout(highlightTimer);
  el.classList.add('is-citation-target');
  highlightTimer = setTimeout(() => el.classList.remove('is-citation-target'), 2400);
}

document.addEventListener('click', (event) => {
  if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
    return;
  }
  const anchor = event.target instanceof Element ? event.target.closest('a[href*="#"]') : null;
  if (!anchor) return;

  let parsedUrl;
  try {
    parsedUrl = new URL(anchor.getAttribute('href'), location.href);
  } catch {
    return;
  }
  if (parsedUrl.origin !== location.origin || parsedUrl.pathname !== location.pathname || !parsedUrl.hash || parsedUrl.hash === '#') {
    return;
  }

  const targetId = decodeURIComponent(parsedUrl.hash.slice(1));
  const target = document.getElementById(targetId);
  if (!target) return;

  event.preventDefault();
  if (target.hidden && typeof applyRecipientFilter === 'function') {
    applyRecipientFilter('all');
  }
  const openDrawer = anchor.closest('dialog[open]');
  if (openDrawer) closeDialog(openDrawer);

  const headerHeight = header ? header.getBoundingClientRect().height : 68;
  const top = Math.max(0, window.scrollY + target.getBoundingClientRect().top - headerHeight - 24);
  window.scrollTo({ top, behavior: reducedMotion.matches ? 'auto' : 'smooth' });

  if (location.hash !== parsedUrl.hash) {
    history.pushState(null, '', parsedUrl.hash);
  }
  if (!target.hasAttribute('tabindex')) {
    target.setAttribute('tabindex', '-1');
  }
  target.focus({ preventScroll: true });

  if (target.id.startsWith('S') || target.id.startsWith('citation-')) {
    pulseCitationTarget(target);
  }
});

/* ==========================================================================
 * 6. Newsletter Form Validation & Copy Link Action
 * ========================================================================== */

for (const form of document.querySelectorAll('[data-newsletter-form]')) {
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const input = form.querySelector('input[type="email"]');
    const status = form.querySelector('[data-newsletter-status]');
    if (!input || !status) return;
    const result = validateNewsletterEmail(input.value);
    status.textContent = result.message;
    status.dataset.tone = result.valid ? 'success' : 'error';
    if (result.valid) {
      input.value = '';
    } else {
      input.focus();
    }
  });
}

for (const btn of document.querySelectorAll('[data-copy-link]')) {
  btn.addEventListener('click', async () => {
    const label = btn.querySelector('span');
    const url = btn.dataset.copyUrl || location.href;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      }
      if (label) {
        const orig = label.textContent;
        label.textContent = 'Link copied';
        setTimeout(() => {
          label.textContent = orig;
        }, 2000);
      }
    } catch {
      if (label) label.textContent = 'Copy unavailable';
    }
  });
}

/* ==========================================================================
 * 7. Optional Product Quick View Modal & Specimen Link Feedback
 * ========================================================================== */

function createExternalSvg() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '14');
  svg.setAttribute('height', '14');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.8');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of ['M7 17 17 7', 'M7 7h10v10']) {
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', d);
    svg.append(p);
  }
  return svg;
}

function createBookmarkSvg() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '15');
  svg.setAttribute('height', '15');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.8');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', 'm19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z');
  svg.append(p);
  return svg;
}

function buildAvailabilityEl(availability) {
  if (!availability) return null;
  const text = availability.note ? `${availability.label} · ${availability.note}` : availability.label;
  return createEl('span', text, `availability-text availability-text--${availability.tone || 'neutral'}`);
}

const quickviewDialog = document.getElementById('quickview');
const quickviewCatalogEl = document.getElementById('quickview-catalog');
let quickviewCatalog = {};
if (quickviewCatalogEl) {
  try {
    quickviewCatalog = JSON.parse(quickviewCatalogEl.textContent || '{}');
  } catch {
    quickviewCatalog = {};
  }
}

function renderQuickViewModal(item) {
  if (!quickviewDialog || !item) return;
  const kickerEl = quickviewDialog.querySelector('[data-qv-kicker]');
  const titleEl = quickviewDialog.querySelector('[data-qv-title]');
  const bodyEl = quickviewDialog.querySelector('[data-qv-body]');
  if (!bodyEl) return;

  if (kickerEl) {
    kickerEl.textContent = [item.category, item.rank ? `Pick ${item.rank}` : ''].filter(Boolean).join(' · ');
  }
  if (titleEl) {
    titleEl.textContent = item.title;
  }

  bodyEl.replaceChildren();

  const layout = createEl('div', '', 'quickview-layout');

  // Unframed 4px-radius adaptive product photograph (preserving natural aspect ratio & dimensions)
  if (item.imageSrc) {
    const photoWrap = createEl('div', '', 'quickview-photo');
    const img = document.createElement('img');
    img.src = item.imageSrc;
    img.alt = item.imageAlt || item.title;
    if (item.imageWidth > 0 && item.imageHeight > 0) {
      img.width = item.imageWidth;
      img.height = item.imageHeight;
    }
    if (item.imageOrientation) {
      img.dataset.aspect = item.imageOrientation;
    }
    photoWrap.append(img);
    layout.append(photoWrap);
  }

  const content = createEl('div', '', 'quickview-content');

  if (item.listingTitle) {
    content.append(createEl('div', item.listingTitle, 'quickview-listing'));
  }

  if (item.summary) {
    content.append(createEl('p', item.summary, 'quickview-summary'));
  }

  // Purchase region (Merchandise Add to Cart + View Product OR Affiliate single/multi-retailer)
  const merch = item.merchandise;
  const offers = Array.isArray(item.offers) ? item.offers : [];
  if (merch && merch.isMerchandise) {
    const box = createEl('div', '', 'merch-purchase-bar');
    box.dataset.merchBox = '';

    const top = createEl('div', '', 'merch-purchase-top');
    const stack = createEl('div', '', 'gift-listing-stack');
    const origin = createEl('div', '', 'merch-origin-line');
    origin.append(createEl('span', merch.collectionLabel || 'Science of Gifts Original', 'merch-origin-label'));
    if (merch.formattedPrice) {
      const sep = createEl('span', '·', 'meta-sep');
      sep.setAttribute('aria-hidden', 'true');
      origin.append(sep, createEl('span', merch.formattedPrice, 'merch-price'));
    }
    stack.append(origin);
    const availEl = buildAvailabilityEl(merch.availability || item.availability);
    if (availEl) {
      const availLine = createEl('div', '', 'gift-availability-line');
      availLine.append(availEl);
      stack.append(availLine);
    }
    top.append(stack);

    if (merch.variantSelector && Array.isArray(merch.variantSelector.options) && merch.variantSelector.options.length) {
      const field = createEl('div', '', 'merch-variant-field');
      const selectId = `qv-variant-${item.anchorId}`;
      const label = createEl('label', merch.variantSelector.label);
      label.setAttribute('for', selectId);
      const select = createEl('select', '', 'merch-variant-select');
      select.id = selectId;
      select.dataset.variantSelect = '';
      select.dataset.variantLabel = merch.variantSelector.label;
      for (const opt of merch.variantSelector.options) {
        const optionEl = document.createElement('option');
        optionEl.value = opt;
        optionEl.textContent = opt;
        select.append(optionEl);
      }
      field.append(label, select);
      top.append(field);
    }
    box.append(top);

    const actions = createEl('div', '', 'merch-actions');
    const addBtn = createEl('button', '', 'merch-add-btn');
    addBtn.type = 'button';
    addBtn.dataset.addToCart = '';
    addBtn.dataset.sku = merch.sku || item.anchorId;
    addBtn.dataset.title = item.title;
    addBtn.dataset.price = String(merch.unitPrice || 0);
    addBtn.dataset.priceFormatted = merch.formattedPrice || '';
    addBtn.dataset.image = item.imageSrc || '';
    addBtn.dataset.url = merch.productUrl || '';
    if (merch.isUnavailable) addBtn.disabled = true;
    const labelSpan = createEl(
      'span',
      merch.isUnavailable ? 'Out of Stock' : `Add to Cart${merch.formattedPrice ? ` · ${merch.formattedPrice}` : ''}`,
    );
    labelSpan.dataset.cartBtnLabel = '';
    addBtn.append(createBagSvg(), labelSpan);
    actions.append(addBtn);

    if (merch.productUrl) {
      const viewLink = createEl('a', '', 'merch-view-btn');
      viewLink.href = merch.productUrl;
      viewLink.rel = 'noopener';
      viewLink.target = '_blank';
      viewLink.append(createEl('span', 'View Product'), createExternalSvg());
      actions.append(viewLink);
    }
    box.append(actions);
    content.append(box);
  } else if (offers.length === 1) {
    const offer = offers[0];
    const bar = createEl('div', '', 'gift-purchase-bar');
    const stack = createEl('div', '', 'gift-listing-stack');
    stack.append(createEl('div', offer.name, 'gift-listing-ref'));
    const availEl = buildAvailabilityEl(offer.availability || item.availability);
    if (availEl) {
      const availLine = createEl('div', '', 'gift-availability-line');
      availLine.append(availEl);
      stack.append(availLine);
    }
    bar.append(stack);

    const ctaClass = offer.isUnavailable ? 'gift-buy-cta gift-buy-cta--muted' : 'gift-buy-cta';
    if (offer.url) {
      const a = createEl('a', '', ctaClass);
      a.href = offer.url;
      if (offer.rel) a.rel = offer.rel;
      if (!offer.isPlaceholder) a.target = '_blank';
      if (offer.isPlaceholder) a.dataset.specimenOffer = offer.name;
      a.append(createEl('span', offer.singleCtaLabel), createExternalSvg());
      bar.append(a);
    } else {
      const span = createEl('span', offer.singleCtaLabel, 'gift-buy-cta gift-buy-cta--muted');
      span.setAttribute('aria-disabled', 'true');
      bar.append(span);
    }
    content.append(bar);
  } else if (offers.length > 1) {
    const wtb = createEl('div', '', 'where-to-buy');
    const head = createEl('div', '', 'where-to-buy-head');
    head.append(
      createEl('span', 'Where to Buy', 'where-to-buy-title'),
      createEl('span', `Same product · ${offers.length} retailers`, 'where-to-buy-sub'),
    );
    wtb.append(head);

    const ul = createEl('ul', '', 'retailer-rows');
    const firstAvailIdx = offers.findIndex((o) => !o.isUnavailable);
    offers.forEach((offer, idx) => {
      const isPrimary = idx === (firstAvailIdx >= 0 ? firstAvailIdx : 0) && !offer.isUnavailable;
      const li = createEl('li', '', `retailer-row${offer.isUnavailable ? ' retailer-row--unavailable' : ''}`);

      const idCol = createEl('div', '', 'retailer-identity');
      const nameLine = createEl('div', '', 'retailer-name-line');
      nameLine.append(createEl('span', offer.name, 'retailer-name'));
      if (offer.note) {
        const sep = createEl('span', '·', 'meta-sep');
        sep.setAttribute('aria-hidden', 'true');
        nameLine.append(sep, createEl('span', offer.note, 'retailer-note'));
      }
      idCol.append(nameLine);
      const availEl = buildAvailabilityEl(offer.availability);
      if (availEl) {
        const availRow = createEl('div', '', 'retailer-availability');
        availRow.append(availEl);
        idCol.append(availRow);
      }

      const actCol = createEl('div', '', 'retailer-offer-actions');
      if (offer.formattedPrice) {
        actCol.append(createEl('span', offer.formattedPrice, 'retailer-price'));
      }
      const ctaClass = offer.isUnavailable
        ? 'retailer-cta retailer-cta--muted'
        : isPrimary
          ? 'retailer-cta retailer-cta--primary'
          : 'retailer-cta retailer-cta--secondary';

      if (offer.url) {
        const a = createEl('a', '', ctaClass);
        a.href = offer.url;
        if (offer.rel) a.rel = offer.rel;
        if (!offer.isPlaceholder) a.target = '_blank';
        if (offer.isPlaceholder) a.dataset.specimenOffer = offer.name;
        a.append(createEl('span', offer.rowCtaLabel), createExternalSvg());
        actCol.append(a);
      } else {
        const span = createEl('span', offer.rowCtaLabel, ctaClass);
        span.setAttribute('aria-disabled', 'true');
        actCol.append(span);
      }

      li.append(idCol, actCol);
      ul.append(li);
    });
    wtb.append(ul);

    const fb = createEl('p', '', 'specimen-feedback');
    fb.dataset.specimenFeedback = '';
    fb.setAttribute('role', 'status');
    fb.setAttribute('aria-live', 'polite');
    fb.hidden = true;
    wtb.append(fb);

    content.append(wtb);
  }

  // Optional Product Dossier inside Quick View
  const specs = Array.isArray(item.specifications) ? item.specifications : [];
  const variations = Array.isArray(item.variations) ? item.variations : [];
  const considerations = Array.isArray(item.buyingConsiderations) ? item.buyingConsiderations : [];

  if (specs.length || variations.length || considerations.length) {
    const dossier = createEl('div', '', 'product-dossier');
    if (specs.length) {
      const block = createEl('div', '', 'dossier-block');
      block.append(createEl('h3', 'Specifications', 'dossier-heading'));
      const dl = createEl('dl', '', 'product-specs');
      for (const s of specs) {
        const row = createEl('div', '', 'product-spec-row');
        row.append(createEl('dt', s.label), createEl('dd', s.value));
        dl.append(row);
      }
      block.append(dl);
      dossier.append(block);
    }
    if (variations.length) {
      const block = createEl('div', '', 'dossier-block');
      block.append(createEl('h3', 'Available Variations', 'dossier-heading'));
      const dl = createEl('dl', '', 'product-variations');
      for (const v of variations) {
        const row = createEl('div', '', 'product-variation-row');
        row.append(createEl('dt', v.label), createEl('dd', v.options.join(' · ')));
        dl.append(row);
      }
      block.append(dl);
      dossier.append(block);
    }
    if (considerations.length) {
      const block = createEl('div', '', 'dossier-block');
      block.append(createEl('h3', 'Buying Considerations', 'dossier-heading'));
      const ul = createEl('ul', '', 'buying-considerations');
      for (const note of considerations) {
        ul.append(createEl('li', note));
      }
      block.append(ul);
      dossier.append(block);
    }
    content.append(dossier);
  }

  // Curator's Notes summary when available
  if (item.curatorNotes) {
    const curator = createEl('div', '', 'quickview-curator');
    if (item.curatorNotes.why) {
      const why = createEl('div', '', 'quickview-curator-item');
      why.append(createEl('strong', 'Why it Makes a Great Gift'), createEl('p', item.curatorNotes.why));
      curator.append(why);
    }
    if (item.curatorNotes.idealFor) {
      const ideal = createEl('div', '', 'quickview-curator-item');
      ideal.append(createEl('strong', 'Ideal For'), createEl('p', item.curatorNotes.idealFor));
      curator.append(ideal);
    }
    content.append(curator);
  }

  // Footer bar with live synced Save button + jump-to-entry link
  const footerBar = createEl('div', '', 'quickview-footer-bar');
  const saveBtn = createEl('button', '', 'pick-save-btn');
  saveBtn.type = 'button';
  saveBtn.dataset.save = '';
  saveBtn.dataset.url = item.saveUrl || `#${item.anchorId}`;
  saveBtn.dataset.title = item.title;
  saveBtn.dataset.image = item.imageSrc || '';
  saveBtn.dataset.kind = 'Gift Pick';
  saveBtn.dataset.price = item.savePrice || '';
  saveBtn.dataset.pageSlug = item.pageSlug || document.body.dataset.pageSlug || '';
  const saveLabel = createEl('span', 'Save to shortlist');
  saveLabel.dataset.saveLabel = '';
  saveBtn.append(createBookmarkSvg(), saveLabel);
  saveBtn.addEventListener('click', () => {
    const url = saveBtn.dataset.url;
    const entries = getSaved();
    const exists = entries.some((entry) => entry.url === url);
    const next = exists
      ? entries.filter((entry) => entry.url !== url)
      : [
          {
            url,
            title: item.title,
            image: item.imageSrc || '',
            kind: 'Gift Pick',
            price: item.savePrice || '',
            pageSlug: item.pageSlug || document.body.dataset.pageSlug || '',
          },
          ...entries,
        ];
    if (putSaved(next)) {
      syncSaveUi();
      if (savedDialog?.open) renderSavedDrawer();
    }
  });

  const jumpLink = createEl('a', 'Read full entry in guide', 'text-link-arrow');
  jumpLink.href = `#${item.anchorId}`;

  footerBar.append(saveBtn, jumpLink);
  content.append(footerBar);

  layout.append(content);
  bodyEl.append(layout);
  syncSaveUi();
}

for (const trigger of document.querySelectorAll('[data-quickview]')) {
  trigger.addEventListener('click', () => {
    const key = trigger.dataset.quickview;
    const item = quickviewCatalog[key];
    if (!item || !quickviewDialog) return;
    renderQuickViewModal(item);
    openDialog(quickviewDialog, trigger, quickviewDialog.querySelector('[data-close]'));
  });
}

// Polite non-navigating feedback for clearly labeled placeholder schema links on product-components.html
document.addEventListener('click', (event) => {
  const link = event.target instanceof Element ? event.target.closest('a[data-specimen-offer]') : null;
  if (!link) return;
  event.preventDefault();
  const retailer = link.dataset.specimenOffer || 'Sample Retailer';
  const container = link.closest('.where-to-buy, .gift-editorial-body, .quickview-content, .gift-entry');
  let feedback = container?.querySelector('[data-specimen-feedback]');
  if (!feedback && container) {
    feedback = createEl('p', '', 'specimen-feedback');
    feedback.dataset.specimenFeedback = '';
    feedback.setAttribute('role', 'status');
    feedback.setAttribute('aria-live', 'polite');
    container.append(feedback);
  }
  if (feedback) {
    feedback.hidden = false;
    feedback.textContent = `Sample schema link (${retailer}) — placeholder retailer destination for component preview only.`;
  }
});

/* ==========================================================================
 * 8. Browse by Recipient Filtering & Original Merchandise Bag (Prototype UI)
 * ========================================================================== */

function createBagSvg() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '15');
  svg.setAttribute('height', '15');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.75');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', 'M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4ZM3 6h18M16 10a4 4 0 0 1-8 0');
  svg.append(p);
  return svg;
}

const recipientNav = document.querySelector('[data-recipient-nav]');
const recipientStatus = recipientNav?.querySelector('[data-recipient-status]');
const picksCollection = document.querySelector('[data-picks-collection]');

function applyRecipientFilter(filterKey) {
  if (!recipientNav || !picksCollection) return;
  const entries = [...picksCollection.querySelectorAll('.gift-entry')];
  const buttons = [...recipientNav.querySelectorAll('[data-recipient-filter]')];
  let activeLabel = '';
  let shownCount = 0;

  for (const btn of buttons) {
    const isMatch = btn.dataset.recipientFilter === filterKey;
    btn.classList.toggle('is-active', isMatch);
    btn.setAttribute('aria-pressed', String(isMatch));
    if (isMatch) {
      activeLabel = btn.querySelector('span')?.textContent?.trim() || '';
    }
  }

  for (const entry of entries) {
    if (filterKey === 'all') {
      entry.hidden = false;
      shownCount += 1;
    } else {
      const tags = (entry.dataset.recipients || '').split(',').map((s) => s.trim()).filter(Boolean);
      const visible = tags.includes(filterKey);
      entry.hidden = !visible;
      if (visible) shownCount += 1;
    }
  }

  if (recipientStatus) {
    recipientStatus.replaceChildren();
    if (filterKey === 'all') {
      recipientStatus.hidden = true;
    } else {
      recipientStatus.hidden = false;
      const noun = shownCount === 1 ? 'pick' : 'picks';
      recipientStatus.append(createEl('span', `Showing ${shownCount} ${noun} for ${activeLabel}.`));
      const resetBtn = createEl('button', `Show all ${entries.length} picks`, 'recipient-reset-btn');
      resetBtn.type = 'button';
      resetBtn.addEventListener('click', () => applyRecipientFilter('all'));
      recipientStatus.append(resetBtn);
    }
  }
}

if (recipientNav) {
  for (const btn of recipientNav.querySelectorAll('[data-recipient-filter]')) {
    btn.addEventListener('click', () => {
      applyRecipientFilter(btn.dataset.recipientFilter || 'all');
    });
  }
}

const cartDialog = document.getElementById('cart');

function getCart() {
  try {
    const parsed = JSON.parse(localStorage.getItem(CART_STORAGE_KEY) || '[]');
    return Array.isArray(parsed)
      ? parsed.filter((item) => item && typeof item.key === 'string' && typeof item.title === 'string')
      : [];
  } catch {
    return [];
  }
}

function putCart(items) {
  try {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    return true;
  } catch {
    return false;
  }
}

function syncCartUi() {
  const entries = getCart();
  const { itemCount } = calculateCartSubtotal(entries);

  for (const el of document.querySelectorAll('[data-cart-count]')) {
    el.textContent = `(${itemCount})`;
    el.dataset.empty = itemCount === 0 ? 'true' : 'false';
  }
  for (const btn of document.querySelectorAll('[data-open="cart"]')) {
    btn.setAttribute('aria-label', `Shopping bag (${itemCount})`);
  }
}

function renderCartDrawer() {
  if (!cartDialog) return;
  const entries = getCart();
  const { itemCount, formattedSubtotal } = calculateCartSubtotal(entries);
  const noun = itemCount === 1 ? 'item' : 'items';

  const summaryEl = cartDialog.querySelector('[data-cart-summary]');
  const subtotalEl = cartDialog.querySelector('[data-cart-subtotal]');
  const clearBtn = cartDialog.querySelector('[data-cart-clear]');
  const listWrap = cartDialog.querySelector('[data-cart-list]');

  if (summaryEl) summaryEl.textContent = `Science of Gifts Original Merchandise · ${itemCount} ${noun}`;
  if (subtotalEl) subtotalEl.textContent = `Subtotal: ${formattedSubtotal}`;
  if (clearBtn) clearBtn.hidden = entries.length === 0;
  if (!listWrap) return;

  listWrap.replaceChildren();

  const note = createEl(
    'p',
    'Frontend bag preview — no checkout backend is connected. Use View Product on any item to complete purchases on the official Science of Gifts Shop.',
    'cart-preview-note',
  );
  listWrap.append(note);

  if (entries.length === 0) {
    const empty = createEl('div', '', 'saved-empty');
    empty.append(
      createEl('h3', 'Your bag is empty'),
      createEl('p', 'Add original Science of Gifts merchandise from our hybrid or merchandise-only guides to preview cart controls and variant selection.'),
    );
    const browse = createEl('a', 'View Original Dinosaur Collection', 'btn-editorial-primary');
    browse.href = './dinosaur-collection.html';
    browse.addEventListener('click', () => closeDialog(cartDialog));
    empty.append(browse);
    listWrap.append(empty);
    return;
  }

  const ul = createEl('ul', '', 'saved-cards');
  for (const entry of entries) {
    const li = createEl('li', '', 'saved-card');

    const thumb = createEl('a', '', 'saved-card-thumb');
    thumb.href = entry.url || '#';
    thumb.rel = 'noopener';
    thumb.target = '_blank';
    thumb.setAttribute('tabindex', '-1');
    thumb.setAttribute('aria-hidden', 'true');
    if (entry.image) {
      const img = document.createElement('img');
      img.src = entry.image;
      img.alt = '';
      img.loading = 'lazy';
      thumb.append(img);
    }

    const info = createEl('div', '', 'saved-card-info');
    const metaParts = [entry.formattedPrice || ''];
    if (entry.variantValue) {
      metaParts.push(`${entry.variantLabel || 'Option'}: ${entry.variantValue}`);
    }
    info.append(createEl('div', metaParts.filter(Boolean).join(' · '), 'saved-card-meta'));

    const link = createEl('a', entry.title, 'saved-card-title');
    link.href = entry.url || '#';
    link.rel = 'noopener';
    link.target = '_blank';
    info.append(link);

    const qtyRow = createEl('div', '', 'cart-qty-row');
    const minus = createEl('button', '−', 'cart-qty-btn');
    minus.type = 'button';
    minus.setAttribute('aria-label', `Decrease quantity of ${entry.title}`);
    minus.addEventListener('click', () => {
      const next = getCart()
        .map((it) => (it.key === entry.key ? { ...it, quantity: (it.quantity || 1) - 1 } : it))
        .filter((it) => it.quantity > 0);
      if (putCart(next)) {
        syncCartUi();
        renderCartDrawer();
      }
    });

    const qtyVal = createEl('span', String(entry.quantity || 1), 'cart-qty-val');

    const plus = createEl('button', '+', 'cart-qty-btn');
    plus.type = 'button';
    plus.setAttribute('aria-label', `Increase quantity of ${entry.title}`);
    plus.addEventListener('click', () => {
      const next = getCart().map((it) => (it.key === entry.key ? { ...it, quantity: (it.quantity || 1) + 1 } : it));
      if (putCart(next)) {
        syncCartUi();
        renderCartDrawer();
      }
    });

    qtyRow.append(minus, qtyVal, plus);
    info.append(qtyRow);

    const removeBtn = createEl('button', '', 'saved-card-remove');
    removeBtn.type = 'button';
    removeBtn.setAttribute('aria-label', `Remove ${entry.title} from bag`);
    removeBtn.append(createTrashSvg());
    removeBtn.addEventListener('click', () => {
      const next = getCart().filter((it) => it.key !== entry.key);
      if (putCart(next)) {
        syncCartUi();
        renderCartDrawer();
      }
    });

    li.append(thumb, info, removeBtn);
    ul.append(li);
  }
  listWrap.append(ul);
}

cartDialog?.querySelector('[data-cart-clear]')?.addEventListener('click', () => {
  if (putCart([])) {
    syncCartUi();
    renderCartDrawer();
  }
});

document.addEventListener('click', (event) => {
  const btn = event.target instanceof Element ? event.target.closest('[data-add-to-cart]') : null;
  if (!btn || btn.disabled) return;
  const merchBox = btn.closest('[data-merch-box]');
  const select = merchBox?.querySelector('[data-variant-select]');
  const variantValue = select ? select.value : '';
  const variantLabel = select ? (select.dataset.variantLabel || 'Option') : '';
  const sku = btn.dataset.sku || btn.dataset.title || '';
  const key = variantValue ? `${sku}::${variantValue}` : sku;
  const unitPrice = Number(btn.dataset.price) || 0;

  const current = getCart();
  const existing = current.find((it) => it.key === key);
  const next = existing
    ? current.map((it) => (it.key === key ? { ...it, quantity: (it.quantity || 1) + 1 } : it))
    : [
        {
          key,
          sku,
          title: btn.dataset.title || 'Science of Gifts Original',
          unitPrice,
          formattedPrice: btn.dataset.priceFormatted || '',
          image: btn.dataset.image || '',
          url: btn.dataset.url || '',
          variantLabel,
          variantValue,
          quantity: 1,
        },
        ...current,
      ];

  if (putCart(next)) {
    syncCartUi();
    if (cartDialog?.open) renderCartDrawer();
    const labelSpan = btn.querySelector('[data-cart-btn-label]');
    if (labelSpan) {
      if (!btn.dataset.originalCartLabel) {
        btn.dataset.originalCartLabel = labelSpan.textContent;
      }
      labelSpan.textContent = variantValue ? `Added (${variantValue}) to bag` : 'Added to bag';
      btn.dataset.added = 'true';
      clearTimeout(btn._cartResetTimer);
      btn._cartResetTimer = setTimeout(() => {
        labelSpan.textContent = btn.dataset.originalCartLabel;
        delete btn.dataset.added;
      }, 1700);
    }
  }
});

window.addEventListener('storage', (event) => {
  if (event.key === CART_STORAGE_KEY) {
    syncCartUi();
    if (cartDialog?.open) renderCartDrawer();
  }
});

syncCartUi();
