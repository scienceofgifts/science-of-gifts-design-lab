/* ==========================================================================
 * Science of Gifts — Editorial Discovery Page Generator
 * Generates /preview/discovery/men/index.html, /preview/discovery/women/index.html,
 * and verified-image JSON catalogs for progressive interactive filtering.
 * ========================================================================== */

import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import {
  INTEREST_LABELS,
  LOCAL_GUIDE_ROUTES,
  normalizeDiscoveryItem,
} from '../../preview/assets/unified/discovery-utils.mjs';

const ICONS = {
  search: '<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>',
  heart: '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"/></svg>',
  bookmark: '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21l-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>',
  menu: '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h16M4 12h16M4 18h16"/></svg>',
  close: '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="m18 6-12 12M6 6l12 12"/></svg>',
  external: '<svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7"/><path d="M7 7h10v10"/></svg>',
  arrowRight: '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>',
  bag: '<svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4ZM3 6h18M16 10a4 4 0 0 1-8 0"/></svg>',
  eye: '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/></svg>',
};

const SHARED_NAV_ROOT = [
  { key: 'home', label: 'Editions', href: '/index.html' },
  { key: 'discovery-men', label: 'For Men', href: '/discovery/men' },
  { key: 'discovery-women', label: 'For Women', href: '/discovery/women' },
  { key: 'paris', label: 'Paris Guide', href: '/paris-themed-gifts.html' },
  { key: 'mechanics', label: 'Mechanics', href: '/gifts-for-mechanics.html' },
  { key: 'dinosaurs', label: 'Dinosaurs', href: '/dinosaur-gifts.html' },
  { key: 'stories', label: 'Stories', href: '/the-spotlight-effect.html' },
];

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeAttr(str) {
  return escapeHtml(str).replace(/"/g, '&quot;');
}

function formatIndex(num) {
  return String(num).padStart(2, '0');
}

function loadVerifiedCatalog() {
  const assetsDir = resolve('preview/assets');
  const assetFiles = new Set(
    readdirSync(assetsDir).filter((file) => {
      const full = resolve(assetsDir, file);
      return statSync(full).isFile() && statSync(full).size > 500;
    }),
  );

  const rawCatalog = JSON.parse(
    readFileSync(resolve('discovery-design-package/catalog/full-catalog.json'), 'utf8'),
  );

  const verified = [];
  const seenKeys = new Set();

  for (const raw of rawCatalog) {
    const imgUrl = raw.image?.url || '';
    const file = imgUrl ? basename(imgUrl.split('?')[0]) : '';
    if (!file || !assetFiles.has(file)) continue;
    const key = raw.canonicalKey || raw.title;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    verified.push(raw);
  }

  return verified;
}

function createProductLookup(items) {
  const byTitle = new Map();
  const byRecId = new Map();
  for (const item of items) {
    byTitle.set(item.title.toLowerCase(), item);
    if (item.id) byRecId.set(item.id.toLowerCase(), item);
  }
  return function pick(titleOrId) {
    const k = String(titleOrId || '').toLowerCase().trim();
    const match = byTitle.get(k) || byRecId.get(k);
    if (!match) {
      throw new Error(`Curated discovery pick not found in verified local-image catalog: "${titleOrId}"`);
    }
    return match;
  };
}

function toQuickViewEntry(item, editionLabel, pageSlug) {
  const offers = (item.offers || []).map((o) => ({
    name: o.name,
    url: o.url,
    rel: o.rel,
    formattedPrice: o.formattedPrice,
    singleCtaLabel: o.ctaLabel,
    rowCtaLabel: o.isAmazon ? 'Check Price' : (o.formattedPrice ? `View · ${o.formattedPrice}` : 'View'),
    isOriginal: o.isOriginal,
    isUnavailable: false,
    isPlaceholder: false,
  }));
  const primaryOffer = offers[0] || null;

  return {
    anchorId: item.id,
    title: item.title,
    category: item.sourceGuideTitle || editionLabel,
    rank: '',
    imageSrc: item.imageSrc,
    imageAlt: item.imageAlt,
    imageWidth: 0,
    imageHeight: 0,
    imageAspect: 'square',
    paragraphs: item.fullParagraphs || (item.editorialNote ? [item.editorialNote] : []),
    curatorNotes: (item.consideration || item.bestFor)
      ? { why: item.consideration || '', idealFor: item.bestFor || '' }
      : null,
    specifications: item.specifications || [],
    variations: [],
    buyingConsiderations: item.buyingConsiderations || [],
    isMerchandise: item.isOriginal,
    merchandise: item.isOriginal && primaryOffer
      ? {
          originLabel: 'Science of Gifts Original',
          formattedPrice: item.verifiedPriceLabel || '',
          productUrl: primaryOffer.url,
        }
      : null,
    offers: item.isOriginal ? [] : offers,
    saveUrl: item.reviewHref,
    savePrice: item.verifiedPriceLabel || '',
    pageSlug,
    reviewUrl: item.reviewHref,
    reviewIsExternal: item.reviewIsExternal,
    reviewLabel: item.sourceGuideTitle ? `Read full review · ${item.sourceGuideTitle}` : 'Read full review in guide',
  };
}

function renderMetaLine(item, indexLabel = '') {
  const parts = [];
  if (indexLabel) {
    parts.push(`<span class="disc-meta-index">${escapeHtml(indexLabel)}</span>`);
  }
  const originClass = item.isOriginal ? ' class="disc-meta-origin"' : '';
  const displaySource = item.verifiedPriceLabel && item.verifiedPriceSource
    ? item.verifiedPriceSource
    : item.retailerLabel;
  parts.push(`<span${originClass}>${escapeHtml(displaySource)}</span>`);
  if (item.verifiedPriceLabel) {
    parts.push(`<span class="disc-meta-price">${escapeHtml(item.verifiedPriceLabel)}</span>`);
  }
  if (item.interests?.length && INTEREST_LABELS[item.interests[0]]) {
    parts.push(`<span>${escapeHtml(INTEREST_LABELS[item.interests[0]])}</span>`);
  }
  return `<div class="disc-meta-line">${parts.join('<span class="disc-meta-sep" aria-hidden="true">·</span>')}</div>`;
}

function renderCardActions(item, pageSlug, { compact = false } = {}) {
  const primaryOffer = item.primaryOffer;
  const primaryNameLower = String(primaryOffer?.name || '').toLowerCase();
  const altVerified = !compact
    ? (item.offers || []).find(
        (o) =>
          !o.isAmazon &&
          o.formattedPrice &&
          o !== primaryOffer &&
          String(o.name || '').toLowerCase() !== primaryNameLower,
      )
    : null;

  const primaryCta = primaryOffer?.url
    ? `<a class="disc-cta-primary" href="${escapeAttr(primaryOffer.url)}" target="_blank" rel="${escapeAttr(primaryOffer.rel)}"><span>${escapeHtml(primaryOffer.ctaLabel)}</span>${ICONS.external}</a>`
    : '';

  const secondaryCta = altVerified?.url
    ? `<a class="disc-cta-secondary" href="${escapeAttr(altVerified.url)}" target="_blank" rel="${escapeAttr(altVerified.rel)}">${escapeHtml(`${altVerified.name} · ${altVerified.formattedPrice}`)}</a>`
    : '';

  const reviewExternalAttrs = item.reviewIsExternal ? ' target="_blank" rel="noopener"' : '';

  return `<div class="disc-card-footer">
    <div class="disc-card-primary-row">
      ${primaryCta}
      ${secondaryCta}
    </div>
    <div class="disc-card-utility-row">
      <a class="disc-review-link" href="${escapeAttr(item.reviewHref)}"${reviewExternalAttrs}>
        <span>Read Review</span>${ICONS.arrowRight}
      </a>
      <div class="disc-utility-actions">
        <button type="button" class="disc-icon-action" data-quickview="${escapeAttr(item.id)}" aria-label="Quick view: ${escapeAttr(item.title)}">
          ${ICONS.eye}<span>Quick View</span>
        </button>
        <button type="button" class="disc-icon-action" data-save data-url="${escapeAttr(item.reviewHref)}" data-title="${escapeAttr(item.title)}" data-image="${escapeAttr(item.imageSrc)}" data-kind="${item.isOriginal ? 'Original Gift' : 'Gift Pick'}" data-price="${escapeAttr(item.verifiedPriceLabel || '')}" data-page-slug="${escapeAttr(pageSlug)}">
          ${ICONS.bookmark}<span data-save-label>Save</span>
        </button>
      </div>
    </div>
  </div>`;
}

function renderVerticalCard(item, pageSlug, { indexLabel = '', borderless = false, largeTitle = false, mediaClass = '', showBestFor = true, compact = false } = {}) {
  const cardCls = borderless ? 'disc-card disc-card--borderless' : 'disc-card';
  const titleCls = largeTitle ? 'disc-card-title disc-card-title--lg' : 'disc-card-title';
  return `<article class="${cardCls}">
    <div class="disc-media ${mediaClass}">
      <img src="${escapeAttr(item.imageSrc)}" alt="${escapeAttr(item.imageAlt)}" loading="lazy" decoding="async" />
    </div>
    <div class="disc-card-body">
      ${renderMetaLine(item, indexLabel)}
      <h3 class="${titleCls}">${escapeHtml(item.title)}</h3>
      ${item.editorialNote ? `<p class="disc-card-note">${escapeHtml(item.editorialNote)}</p>` : ''}
      ${showBestFor && item.bestFor ? `<p class="disc-card-bestfor"><strong>Best for:</strong> ${escapeHtml(item.bestFor)}</p>` : ''}
      ${renderCardActions(item, pageSlug, { compact })}
    </div>
  </article>`;
}

function renderHorizontalCard(item, pageSlug, { indexLabel = '', showBestFor = false } = {}) {
  return `<article class="disc-horizontal-card">
    <div class="disc-horizontal-media">
      <img src="${escapeAttr(item.imageSrc)}" alt="${escapeAttr(item.imageAlt)}" loading="lazy" decoding="async" />
    </div>
    <div class="disc-horizontal-body">
      ${renderMetaLine(item, indexLabel)}
      <h3 class="disc-card-title">${escapeHtml(item.title)}</h3>
      ${item.editorialNote ? `<p class="disc-card-note">${escapeHtml(item.editorialNote)}</p>` : ''}
      ${showBestFor && item.bestFor ? `<p class="disc-card-bestfor"><strong>Best for:</strong> ${escapeHtml(item.bestFor)}</p>` : ''}
      ${renderCardActions(item, pageSlug, { compact: true })}
    </div>
  </article>`;
}

function renderSplitFeatureChapter(chapter, pageSlug, { reverse = false, startNum = 1 } = {}) {
  const [lead, ...companions] = chapter.items;
  const leadPlate = `<article class="disc-feature-lead">
    <div class="disc-feature-media">
      <img src="${escapeAttr(lead.imageSrc)}" alt="${escapeAttr(lead.imageAlt)}" loading="lazy" decoding="async" />
    </div>
    <div class="disc-feature-body">
      ${renderMetaLine(lead, formatIndex(startNum))}
      <h3 class="disc-card-title disc-card-title--lg">${escapeHtml(lead.title)}</h3>
      ${lead.editorialNote ? `<p class="disc-card-note">${escapeHtml(lead.editorialNote)}</p>` : ''}
      ${lead.bestFor ? `<p class="disc-card-bestfor"><strong>Best for:</strong> ${escapeHtml(lead.bestFor)}</p>` : ''}
      ${renderCardActions(lead, pageSlug)}
    </div>
  </article>`;

  const stack = `<div class="disc-companion-stack">
    ${companions.map((item, idx) => renderHorizontalCard(item, pageSlug, { indexLabel: formatIndex(startNum + idx + 1) })).join('\n')}
  </div>`;

  return `<div class="disc-chapter-split${reverse ? ' disc-chapter-split--reverse' : ''}">
    ${reverse ? `${stack}\n${leadPlate}` : `${leadPlate}\n${stack}`}
  </div>`;
}

function renderHead({ title, description, ogImage }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeAttr(title)} — Science of Gifts</title>
  <meta name="description" content="${escapeAttr(description)}" />
  <meta property="og:title" content="${escapeAttr(title)} — Science of Gifts" />
  <meta property="og:description" content="${escapeAttr(description)}" />
  <meta property="og:site_name" content="Science of Gifts" />
  ${ogImage ? `<meta property="og:image" content="${escapeAttr(ogImage)}" />` : ''}
  <link rel="icon" href="/favicon.ico" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,SOFT,wght@0,9..144,0..100,400..600;1,9..144,0..100,400..500&family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="/assets/unified/tokens.css" />
  <link rel="stylesheet" href="/assets/unified/editorial.css" />
  <link rel="stylesheet" href="/assets/unified/discovery.css" />
  <script type="module" src="/assets/unified/editorial.js"></script>
  <script type="module" src="/assets/unified/discovery.js"></script>
</head>`;
}

function renderSharedHeader(activeKey) {
  const navLinks = SHARED_NAV_ROOT.map((item) => {
    const current = item.key === activeKey ? ' aria-current="page"' : '';
    return `<a href="${item.href}"${current}>${item.label}</a>`;
  }).join('\n          ');

  return `<a class="skip-link" href="#main-content">Skip to content</a>
<header class="site-header" id="site-header" data-scrolled="false">
  <div class="site-header-inner">
    <a class="site-brand" href="/index.html" aria-label="Science of Gifts home">
      <img class="site-brand-logo" src="/assets/unified/logo.png" alt="Science of Gifts" loading="eager" />
    </a>
    <nav class="site-nav" aria-label="Primary navigation">
      ${navLinks}
    </nav>
    <div class="site-tools">
      <button type="button" class="icon-btn" data-open="search" aria-label="Search guides and stories">
        ${ICONS.search}
      </button>
      <button type="button" class="icon-btn" data-open="saved" aria-label="Saved gifts (0)">
        ${ICONS.heart}
        <span class="saved-label">Saved</span>
        <span class="saved-count" data-saved-count data-empty="true">(0)</span>
      </button>
      <a class="header-cta" href="/index.html#guides">Browse Guides</a>
      <button type="button" class="icon-btn mobile-only" data-open="menu" aria-label="Open menu">
        ${ICONS.menu}
      </button>
    </div>
  </div>
</header>`;
}

function renderSharedFooter() {
  return `<footer class="site-footer">
  <div class="footer-grid">
    <div>
      <h3>Editorial Gift Discovery</h3>
      <a class="footer-brand" href="/index.html">Science of Gifts</a>
      <p class="footer-description">An editorial gift publication and discovery platform combining behavioral research, recipient suitability analysis, and curated gift guides.</p>
      <button type="button" class="footer-saved-btn" data-open="saved">
        ${ICONS.bookmark}
        <span>Saved gifts</span>
      </button>
    </div>
    <div>
      <h3>Explore</h3>
      <ul class="footer-links">
        <li><a href="/discovery/men">Gifts for Men</a></li>
        <li><a href="/discovery/women">Gifts for Women</a></li>
        <li><a href="/index.html#guides">Gift Guides</a></li>
        <li><a href="/paris-themed-gifts.html">Paris Lovers Guide</a></li>
        <li><a href="/gifts-for-mechanics.html">Mechanics Guide</a></li>
        <li><a href="/dinosaur-gifts.html">Dinosaur Lovers Guide</a></li>
        <li><a href="/the-spotlight-effect.html">Stories</a></li>
        <li><a href="https://shop.scienceofgifts.com/" rel="noopener">${ICONS.bag} Shop</a></li>
      </ul>
    </div>
    <div>
      <h3>Official Shop</h3>
      <ul class="footer-links">
        <li><a href="https://shop.scienceofgifts.com/pages/history-gifts" rel="noopener">Gifts for History Buffs</a></li>
        <li><a href="https://shop.scienceofgifts.com/pages/greek-mythology-gifts" rel="noopener">Greek Mythology Gifts</a></li>
        <li><a href="https://shop.scienceofgifts.com/pages/civil-war-gifts" rel="noopener">American Civil War Gifts</a></li>
        <li><a href="https://shop.scienceofgifts.com/pages/ww2-gifts" rel="noopener">WWII History Gifts</a></li>
        <li><a href="https://shop.scienceofgifts.com/pages/abraham-lincoln-gifts" rel="noopener">Abraham Lincoln Gifts</a></li>
        <li><a href="https://shop.scienceofgifts.com/pages/dinosaur-gifts" rel="noopener">Dinosaur Gifts</a></li>
      </ul>
    </div>
    <div>
      <h3>Publication</h3>
      <ul class="footer-links">
        <li><a href="https://www.scienceofgifts.com/about/" rel="noopener">About</a></li>
        <li><a href="https://www.scienceofgifts.com/contact/" rel="noopener">Contact</a></li>
        <li><a href="https://www.scienceofgifts.com/sitemap/" rel="noopener">Site Map</a></li>
        <li><a href="https://www.scienceofgifts.com/privacy-policy/" rel="noopener">Privacy Policy</a></li>
        <li><a href="https://www.scienceofgifts.com/affiliate-disclosure/" rel="noopener">Affiliate Disclosure</a></li>
      </ul>
    </div>
  </div>
  <div class="footer-band">
    <div class="footer-band-inner">
      <span>Some links may be affiliate links. <a href="https://www.scienceofgifts.com/affiliate-disclosure/" rel="noopener">Read the Affiliate Disclosure</a>.</span>
      <span>© 2026 Science of Gifts. All rights reserved.</span>
    </div>
  </div>
</footer>`;
}

function renderSharedDialogs(activeKey) {
  const mobileLinks = SHARED_NAV_ROOT.map((item) => {
    const current = item.key === activeKey ? ' aria-current="page"' : '';
    return `<a href="${item.href}"${current}><span>${item.label}</span>${ICONS.arrowRight}</a>`;
  }).join('\n        ');

  return `<dialog class="modal" id="search" aria-labelledby="search-title">
  <div class="modal-header">
    <h2 id="search-title">Search Science of Gifts</h2>
    <button type="button" class="icon-btn" data-close aria-label="Close search">${ICONS.close}</button>
  </div>
  <input type="search" class="search-input" id="search-query" aria-label="Search guides, stories, and gifts" placeholder="Search gifts, guides, recipients, or essays…" />
  <p class="search-status" data-search-status role="status"></p>
  <div class="search-results" data-search-results></div>
</dialog>

<dialog class="modal drawer" id="saved" aria-labelledby="saved-title">
  <div class="drawer-shell">
    <header class="drawer-header">
      <div>
        <span class="drawer-kicker" data-saved-summary>Saved in your browser · 0 items</span>
        <h2 id="saved-title">Your Saved Gifts</h2>
      </div>
      <button type="button" class="icon-btn" data-close aria-label="Close saved gifts">${ICONS.close}</button>
    </header>
    <div class="drawer-body" data-saved-list></div>
    <footer class="drawer-footer">
      <div class="drawer-footer-meta"><span data-saved-footer-count>0 saved items</span></div>
      <div class="drawer-footer-actions">
        <button type="button" class="drawer-clear-btn" data-saved-clear hidden>Clear all</button>
        <button type="button" class="btn-editorial-primary" data-close>Keep exploring</button>
      </div>
    </footer>
  </div>
</dialog>

<dialog class="modal drawer" id="menu" aria-labelledby="menu-title">
  <div class="drawer-shell">
    <header class="drawer-header">
      <div>
        <span class="drawer-kicker">Science of Gifts</span>
        <h2 id="menu-title">Browse Publication</h2>
      </div>
      <button type="button" class="icon-btn" data-close aria-label="Close menu">${ICONS.close}</button>
    </header>
    <div class="drawer-body">
      <nav class="mobile-nav" aria-label="Mobile navigation">
        ${mobileLinks}
        <a href="/dinosaur-collection.html"><span>Original Dinosaur Collection</span>${ICONS.arrowRight}</a>
        <a href="https://shop.scienceofgifts.com/" rel="noopener"><span>Official Shop</span>${ICONS.external}</a>
      </nav>
    </div>
  </div>
</dialog>

<dialog class="modal quickview-modal" id="quickview" aria-labelledby="quickview-title">
  <div class="quickview-shell">
    <header class="quickview-header">
      <div>
        <span class="drawer-kicker" data-qv-kicker>Curated Pick</span>
        <h2 id="quickview-title" data-qv-title></h2>
      </div>
      <button type="button" class="icon-btn" data-close aria-label="Close quick view">${ICONS.close}</button>
    </header>
    <div class="quickview-body" data-qv-body></div>
  </div>
</dialog>`;
}

function renderExplorerSection({ idPrefix, catalogUrl, editionLabel, totalCount, deck }) {
  return `<section class="disc-section" id="explorer" aria-labelledby="explorer-heading">
    <div class="disc-container" data-discovery-explorer data-catalog-url="${escapeAttr(catalogUrl)}" data-edition-label="${escapeAttr(editionLabel)}">
      <div class="disc-section-head">
        <div>
          <span class="disc-kicker">Interactive Archive · ${totalCount} Verified Picks</span>
          <h2 class="disc-section-title" id="explorer-heading">Explore the Full Curated Index</h2>
        </div>
        <p class="disc-section-deck">${escapeHtml(deck)}</p>
      </div>

      <div class="disc-explorer-panel" role="region" aria-label="Filter curated gifts">
        <div class="disc-lens-row" role="group" aria-label="Quick discovery lenses">
          <button type="button" class="disc-lens-btn" data-lens="all" aria-pressed="true">All Curated</button>
          <button type="button" class="disc-lens-btn" data-lens="practical" aria-pressed="false">Practical</button>
          <button type="button" class="disc-lens-btn" data-lens="unusual" aria-pressed="false">Unusual &amp; Creative</button>
          <button type="button" class="disc-lens-btn" data-lens="under-45" aria-pressed="false">Under $45</button>
          <button type="button" class="disc-lens-btn" data-lens="premium" aria-pressed="false">Premium &amp; Craft</button>
          <button type="button" class="disc-lens-btn" data-lens="original" aria-pressed="false">Original Studio</button>
        </div>

        <div class="disc-filter-grid">
          <div class="disc-field">
            <label for="${idPrefix}-interest">Interest &amp; Hobby</label>
            <select class="disc-select" id="${idPrefix}-interest" data-filter-interest>
              <option value="all">All interests</option>
            </select>
          </div>
          <div class="disc-field">
            <label for="${idPrefix}-appeal">Personality</label>
            <select class="disc-select" id="${idPrefix}-appeal" data-filter-appeal>
              <option value="all">All personalities</option>
            </select>
          </div>
          <div class="disc-field">
            <label for="${idPrefix}-gifttype">Gift Format</label>
            <select class="disc-select" id="${idPrefix}-gifttype" data-filter-gifttype>
              <option value="all">All gift formats</option>
            </select>
          </div>
          <div class="disc-field">
            <label for="${idPrefix}-budget">Budget</label>
            <select class="disc-select" id="${idPrefix}-budget" data-filter-budget>
              <option value="all">Any budget</option>
              <option value="under-25">Under $25 (Verified)</option>
              <option value="under-45">Under $45 (Verified)</option>
              <option value="25-50">$25 – $50 (Verified)</option>
              <option value="50-100">$50 – $100 (Verified)</option>
              <option value="over-100">$100+ (Verified)</option>
              <option value="live-amazon">Live Amazon Price</option>
            </select>
          </div>
          <div class="disc-field">
            <label for="${idPrefix}-query">Keyword</label>
            <input type="search" class="disc-input" id="${idPrefix}-query" data-filter-query placeholder="e.g. leather, coffee, Paris…" />
          </div>
        </div>

        <div class="disc-explorer-status">
          <span class="disc-explorer-count" data-explorer-count role="status" aria-live="polite">Loading curated catalog…</span>
          <div class="disc-sort-controls">
            <label for="${idPrefix}-sort" class="disc-kicker disc-sort-label">Sort</label>
            <select class="disc-select disc-select--compact" id="${idPrefix}-sort" data-filter-sort>
              <option value="curated">Editorial Selection</option>
              <option value="price-asc">Verified Price: Low to High</option>
              <option value="price-desc">Verified Price: High to Low</option>
            </select>
            <button type="button" class="disc-reset-btn" data-explorer-reset hidden>Reset filters</button>
          </div>
        </div>
      </div>

      <div class="disc-explorer-grid" data-explorer-grid></div>

      <div class="disc-load-more-wrap" data-explorer-load-wrap hidden>
        <button type="button" class="disc-load-more-btn" data-explorer-load-more>Show more discoveries</button>
        <span class="disc-load-more-note" data-explorer-load-note></span>
      </div>
    </div>
  </section>`;
}

function renderRelatedGuidesSection(guides, switchEdition) {
  const cards = guides.map((g) => {
    const normalized = g.url.endsWith('/') ? g.url : `${g.url}/`;
    const isLocal = Boolean(LOCAL_GUIDE_ROUTES[normalized]);
    const href = isLocal ? LOCAL_GUIDE_ROUTES[normalized] : `https://www.scienceofgifts.com${g.url}`;
    const extAttrs = isLocal ? '' : ' target="_blank" rel="noopener"';
    return `<li>
      <a class="disc-guide-card" href="${escapeAttr(href)}"${extAttrs}>
        <div>
          <span class="disc-kicker">${escapeHtml(g.kicker)}</span>
          <h3 class="disc-guide-title">${escapeHtml(g.title)}</h3>
          <p class="disc-guide-desc">${escapeHtml(g.description)}</p>
        </div>
        <span class="disc-guide-cta">${isLocal ? 'Read Guide' : 'Explore Guide'} ${isLocal ? ICONS.arrowRight : ICONS.external}</span>
      </a>
    </li>`;
  }).join('\n');

  return `<section class="disc-section" id="guides" aria-labelledby="related-guides-heading">
    <div class="disc-container">
      <div class="disc-section-head disc-section-head--compact">
        <div>
          <span class="disc-kicker">Deep-Dive Specialist Guides</span>
          <h2 class="disc-section-title" id="related-guides-heading">Continue by Interest &amp; Craft</h2>
        </div>
        <p class="disc-section-deck">Each discovery above links back to its full editorial review inside a dedicated specialist guide.</p>
      </div>
      <ul class="disc-guides-grid">
        ${cards}
      </ul>
      <aside class="disc-edition-switch" aria-label="Switch discovery edition">
        <div>
          <span class="disc-kicker">${escapeHtml(switchEdition.kicker)}</span>
          <h3>${escapeHtml(switchEdition.title)}</h3>
          <p>${escapeHtml(switchEdition.description)}</p>
        </div>
        <a class="btn-editorial-primary" href="${escapeAttr(switchEdition.href)}">${escapeHtml(switchEdition.cta)} ${ICONS.arrowRight}</a>
      </aside>
    </div>
  </section>`;
}

function buildMenEdition(allItems) {
  const menCatalog = allItems.filter((item) => item.audience === 'men' || item.audience === 'both');
  const pick = createProductLookup(menCatalog);
  const pageSlug = 'discovery-men';
  const editionLabel = 'Gifts for Men';

  const heroSpotlight = pick('Pink Floyd: All The Songs');
  const heroLedger = [
    { label: 'Everyday Carry', item: pick('Bellroy Hide & Seek Wallet') },
    { label: 'Listening Room', item: pick('Marshall Portable Speaker') },
    { label: 'Sim & Flight', item: pick('Logitech G Saitek Pro Flight Yoke System') },
  ];

  const editorsLead = pick('Bellroy Hide & Seek Wallet');
  const editorsDossier = [
    pick("Abe Lincoln 'Good Books Build Character' WPA Poster"),
    pick('Logitech G Saitek Pro Flight Yoke System'),
    pick('New Orleans Cocktails by Sarah Baird'),
    pick('Marshall Portable Speaker'),
    pick('A History of Hawaii'),
  ];

  const chapters = [
    {
      id: 'chapter-sound',
      num: 'Chapter I',
      title: 'Sound, Vinyl & Listening Rooms',
      deck: 'Monograph box sets, tactile leather studio carry, and warm analog-minded objects built for serious listeners.',
      layout: 'split',
      items: [
        pick('Bob Dylan: The Original Mono Recordings (9-CD Box Set)'),
        pick('Leather Drum Stick Case'),
        pick('Amazon Echo Pop Smart Speaker'),
        pick('Personalized Sheet Music Leather Print'),
      ],
    },
    {
      id: 'chapter-workshop',
      num: 'Chapter II',
      title: 'Workshop, Carry & Everyday Craft',
      deck: 'Durable, no-nonsense tools and shop essentials chosen for ergonomics, longevity, and daily utility.',
      layout: 'broadsheet',
      items: [
        pick('3M WorkTunes Connect Wireless Hearing Protector'),
        pick('101 Piece Magnetic Screwdriver Set'),
        pick('Mechanic Stool'),
        pick('Personalized Spanner Keychain'),
      ],
    },
    {
      id: 'chapter-spirits',
      num: 'Chapter III',
      title: 'Spirits, Table & Late-Night Rituals',
      deck: 'Cocktail literature, quiet tea rituals, and handsome vessels meant to anchor a home bar or study.',
      layout: 'salon-asymmetric',
      items: [
        pick('Paris Cocktails, Second Edition'),
        pick('Police Officer Globe Decanter'),
        pick('Jerry Can Shaped Flask'),
        pick('Japanese Design Tea Pot And Cups'),
      ],
    },
    {
      id: 'chapter-study',
      num: 'Chapter IV',
      title: 'Cinema, Strategy & The Collector’s Study',
      deck: 'Archival film correspondence, tactile heirloom chess sets, and deep-dive nonfiction for unhurried weekends.',
      layout: 'atelier',
      items: [
        pick('The Real Charlie Chaplin [DVD]'),
        pick('Letters from Hollywood'),
        pick('HPL American Civil War Generals Chess Set'),
        pick('The Crime Book'),
      ],
    },
  ];

  const unusual = [
    pick('9-in-1 Wooden Brain Teaser Puzzle Set'),
    pick('Catch Co Mystery Tackle Box (Bass Fishing Kit)'),
    pick('Motorcycle Chain Ashtray'),
    pick('Metallica: Master of Puppets Tankard Mug'),
  ];

  const affordable = [
    pick('Wrench Key Rack'),
    pick('High Five Heavy Duty Backpack'),
    pick('Wolf Geometric Wall Art'),
    pick('Super Mechanic Cotton T-Shirt'),
  ];

  const premium = [
    pick('Wild Elephants Photobook'),
    pick('Attack on Titan: The Last Stand Board Game'),
    pick('Car Themed Wrist Watch'),
    pick('Racing Seats'),
  ];

  const originals = [
    pick('Greek Mythology Trident Emblem Luxury Throw'),
    pick('Lone Star Focus Premium Hoodie'),
    pick('Soccer Crest Hoodie'),
    pick('I Make Stuff Up T-shirt'),
  ];

  const relatedGuides = [
    {
      kicker: 'Hands-On Craft',
      title: 'Gifts for Mechanics',
      description: 'Shop-tested tools, clever garage accessories, and durable gear built for grease and daily work.',
      url: '/gifts-for-mechanics/',
    },
    {
      kicker: 'Travel & Culture',
      title: 'The Best Gifts for Paris Lovers',
      description: 'Books, cocktail editions, and original design pieces rooted in Parisian craft and architecture.',
      url: '/paris-themed-gifts/',
    },
    {
      kicker: 'Collector Edition',
      title: 'Dinosaur Lover Gift Guide',
      description: 'Original studio apparel, illustrated books, and fossil-inspired picks across every age.',
      url: '/dinosaur-gifts/',
    },
    {
      kicker: 'Motorsport',
      title: 'Racing & Motorsport Gifts',
      description: 'Cockpit hardware, track-inspired timepieces, and enthusiast collectibles.',
      url: '/racing-gifts/',
    },
    {
      kicker: 'Outdoors',
      title: 'Fisherman Gift Guide',
      description: 'Field-ready tackle kits, lake essentials, and practical weekend gear.',
      url: '/fisherman-gifts/',
    },
    {
      kicker: 'Music & Audio',
      title: 'Gifts for Guitar Players & Musicians',
      description: 'Studio companions, music history volumes, and personalized performance pieces.',
      url: '/gifts-for-guitar-players/',
    },
  ];

  // Collect all featured items for instant Quick View JSON hydration
  const featuredAll = [
    heroSpotlight,
    ...heroLedger.map((h) => h.item),
    editorsLead,
    ...editorsDossier,
    ...chapters.flatMap((c) => c.items),
    ...unusual,
    ...affordable,
    ...premium,
    ...originals,
  ];
  const quickViewMap = {};
  for (const item of featuredAll) {
    quickViewMap[item.id] = toQuickViewEntry(item, editionLabel, pageSlug);
  }

  const html = `${renderHead({
    title: 'Gifts for Men — Editorial Discovery Edition',
    description: 'Thoughtfully curated gifts for men across craft, sound, workshop utility, spirits, literature, and independent studio design.',
    ogImage: heroSpotlight.imageSrc,
  })}
<body class="discovery-page" data-page-slug="${pageSlug}" data-search-index="/assets/unified/preview-search-index.json" data-home-href="/index.html#guides" data-root-prefix="/">
${renderSharedHeader('discovery-men')}
<main id="main-content">
  <div class="disc-container">
    <div class="disc-edition-strip" aria-label="Edition navigation">
      <div class="disc-edition-meta">
        <span>EDITION 01</span>
        <span aria-hidden="true">·</span>
        <span>MEN’S CURATED INDEX</span>
        <span aria-hidden="true">·</span>
        <span>${menCatalog.length} VERIFIED ITEMS</span>
      </div>
      <nav class="disc-jump-links" aria-label="Jump to section">
        <a href="#editors-selections">Editor’s Selections</a>
        <a href="#chapter-sound">Collections</a>
        <a href="#unusual-discoveries">Unusual</a>
        <a href="#budget-spectrum">By Budget</a>
        <a href="#studio-originals">Originals</a>
        <a href="#explorer">Filter Archive</a>
      </nav>
    </div>

    <!-- HERO: Architectural Monograph Asymmetric Split + Companion Ledger -->
    <section class="disc-hero-men" aria-labelledby="hero-title">
      <div class="disc-hero-men-copy">
        <span class="disc-kicker">Science of Gifts · Men’s Editorial Discovery</span>
        <h1 class="disc-hero-title" id="hero-title">Gifts for Men,<br />Chosen for Permanence</h1>
        <p class="disc-hero-deck">An editorial index of objects worth keeping—spanning listening rooms, honest workshop tools, cocktail craft, archival books, and independent studio pieces. Every recommendation links back to a candid full review.</p>
        <div class="disc-hero-actions">
          <a class="btn-editorial-primary" href="#explorer">Filter All ${menCatalog.length} Picks ${ICONS.arrowRight}</a>
          <a class="text-link-arrow" href="#editors-selections">Start with Editor’s Selections</a>
        </div>

        <div class="disc-hero-ledger" aria-label="Featured edition highlights">
          <p class="disc-hero-ledger-title">Inside This Edition</p>
          <ul class="disc-hero-ledger-list">
            ${heroLedger.map((entry, idx) => `<li class="disc-hero-ledger-item">
              <div class="disc-hero-ledger-thumb">
                <img src="${escapeAttr(entry.item.imageSrc)}" alt="${escapeAttr(entry.item.imageAlt)}" loading="eager" />
              </div>
              <div>
                <span class="disc-hero-ledger-meta">${formatIndex(idx + 1)} · ${escapeHtml(entry.label)}${entry.item.verifiedPriceLabel ? ` · ${escapeHtml(entry.item.verifiedPriceLabel)}` : ''}</span>
                <p class="disc-hero-ledger-name">${escapeHtml(entry.item.title)}</p>
              </div>
              <button type="button" class="disc-hero-ledger-btn" data-quickview="${escapeAttr(entry.item.id)}">Inspect</button>
            </li>`).join('\n')}
          </ul>
        </div>
      </div>

      <article class="disc-hero-spotlight" aria-label="Hero editorial spotlight">
        <div class="disc-hero-spotlight-top">
          <span class="disc-kicker">Cover Feature · Editor’s Pick</span>
          <span>${escapeHtml(heroSpotlight.verifiedPriceLabel ? `Hachette · ${heroSpotlight.verifiedPriceLabel}` : heroSpotlight.retailerLabel)}</span>
        </div>
        <div class="disc-hero-spotlight-media">
          <img src="${escapeAttr(heroSpotlight.imageSrc)}" alt="${escapeAttr(heroSpotlight.imageAlt)}" fetchpriority="high" loading="eager" />
        </div>
        <div>
          <h2 class="disc-hero-spotlight-title">${escapeHtml(heroSpotlight.title)}</h2>
          <p class="disc-hero-spotlight-note disc-hero-spotlight-note--spaced">${escapeHtml(heroSpotlight.editorialNote)}</p>
        </div>
        ${renderCardActions(heroSpotlight, pageSlug)}
      </article>
    </section>
  </div>

  <!-- SECTION 1: EDITOR'S SELECTIONS (Lead Split + 2-Col Magazine Dossier) -->
  <section class="disc-section" id="editors-selections" aria-labelledby="editors-heading">
    <div class="disc-container">
      <div class="disc-section-head">
        <div>
          <span class="disc-kicker">01 · Editorial Shortlist</span>
          <h2 class="disc-section-title" id="editors-heading">Editor’s Selections</h2>
        </div>
        <p class="disc-section-deck">Six standout gifts selected for craft, staying power, and the quiet clarity of knowing exactly who they fit.</p>
      </div>

      <article class="disc-lead-split">
        <div class="disc-lead-split-media">
          <img src="${escapeAttr(editorsLead.imageSrc)}" alt="${escapeAttr(editorsLead.imageAlt)}" loading="lazy" />
        </div>
        <div class="disc-lead-split-body">
          ${renderMetaLine(editorsLead, '01')}
          <h3 class="disc-card-title disc-card-title--lg">${escapeHtml(editorsLead.title)}</h3>
          <p class="disc-card-note disc-card-note--full">${escapeHtml(editorsLead.editorialNote)}</p>
          ${editorsLead.bestFor ? `<p class="disc-card-bestfor"><strong>Best for:</strong> ${escapeHtml(editorsLead.bestFor)}</p>` : ''}
          ${renderCardActions(editorsLead, pageSlug)}
        </div>
      </article>

      <div class="disc-dossier-grid">
        ${editorsDossier.map((item, idx) => renderHorizontalCard(item, pageSlug, { indexLabel: formatIndex(idx + 2), showBestFor: true })).join('\n')}
      </div>
    </div>
  </section>

  <!-- SECTION 2: FOUR DISTINCT EDITORIAL CHAPTERS -->
  ${chapters.map((chapter, cIdx) => {
    let bodyHtml = '';
    if (chapter.layout === 'split') {
      bodyHtml = renderSplitFeatureChapter(chapter, pageSlug, { reverse: false, startNum: 1 });
    } else if (chapter.layout === 'broadsheet') {
      bodyHtml = `<div class="disc-broadsheet">
        ${chapter.items.map((item, idx) => renderHorizontalCard(item, pageSlug, { indexLabel: formatIndex(idx + 1), showBestFor: true })).join('\n')}
      </div>`;
    } else if (chapter.layout === 'salon-asymmetric') {
      bodyHtml = `<div class="disc-salon-asymmetric">
        ${chapter.items.map((item, idx) => renderVerticalCard(item, pageSlug, {
          indexLabel: formatIndex(idx + 1),
          largeTitle: idx === 0,
          mediaClass: idx === 0 ? 'disc-media--tall' : 'disc-media--square',
          compact: idx !== 0,
        })).join('\n')}
      </div>`;
    } else {
      bodyHtml = `<div class="disc-atelier-strip">
        ${chapter.items.map((item, idx) => renderVerticalCard(item, pageSlug, {
          indexLabel: formatIndex(idx + 1),
          borderless: true,
          mediaClass: 'disc-media--square',
          showBestFor: false,
          compact: true,
        })).join('\n')}
      </div>`;
    }

    const warmClass = cIdx % 2 === 1 ? ' disc-section--warm' : '';
    return `<section class="disc-section${warmClass}" id="${chapter.id}" aria-labelledby="${chapter.id}-heading">
      <div class="disc-container">
        <div class="disc-section-head">
          <div>
            <span class="disc-kicker"><span class="disc-chapter-index">${chapter.num}</span><span aria-hidden="true">· </span>Curated Collection</span>
            <h2 class="disc-section-title" id="${chapter.id}-heading">${escapeHtml(chapter.title)}</h2>
          </div>
          <p class="disc-section-deck">${escapeHtml(chapter.deck)}</p>
        </div>
        ${bodyHtml}
      </div>
    </section>`;
  }).join('\n')}

  <!-- SECTION 3: UNUSUAL DISCOVERIES (Deep Ink Archival Showcase Band) -->
  <section class="disc-section disc-band--ink" id="unusual-discoveries" aria-labelledby="unusual-heading">
    <div class="disc-container">
      <div class="disc-section-head">
        <div>
          <span class="disc-kicker">Off the Obvious Path</span>
          <h2 class="disc-section-title" id="unusual-heading">Unusual &amp; Unexpected Discoveries</h2>
        </div>
        <p class="disc-section-deck">Conversation-starting objects with genuine craft behind the novelty—made for the hard-to-shop-for recipient.</p>
      </div>
      <div class="disc-broadsheet">
        ${unusual.map((item, idx) => renderHorizontalCard(item, pageSlug, { indexLabel: formatIndex(idx + 1), showBestFor: true })).join('\n')}
      </div>
    </div>
  </section>

  <!-- SECTION 4: BUDGET SPECTRUM DIPTYCH (Side-by-Side Ledger) -->
  <section class="disc-section" id="budget-spectrum" aria-labelledby="budget-heading">
    <div class="disc-container">
      <div class="disc-section-head">
        <div>
          <span class="disc-kicker">By Budget &amp; Occasion</span>
          <h2 class="disc-section-title" id="budget-heading">Everyday Finds &amp; Investment Pieces</h2>
        </div>
        <p class="disc-section-deck">Verified under-$45 staples paired side by side with milestone editions and enthusiast upgrades.</p>
      </div>
      <div class="disc-diptych">
        <div class="disc-diptych-col">
          <div class="disc-subhead">
            <span class="disc-kicker">Verified Under $45</span>
            <h3>Thoughtful &amp; Accessible</h3>
            <p>Sharp, well-priced picks that punch well above their tag.</p>
          </div>
          ${affordable.map((item, idx) => renderHorizontalCard(item, pageSlug, { indexLabel: formatIndex(idx + 1) })).join('\n')}
        </div>
        <div class="disc-diptych-col">
          <div class="disc-subhead">
            <span class="disc-kicker">Milestone &amp; Collector Grade</span>
            <h3>Premium &amp; Heirloom Craft</h3>
            <p>Substantial editions and hobby upgrades built for milestone moments.</p>
          </div>
          ${premium.map((item, idx) => renderHorizontalCard(item, pageSlug, { indexLabel: formatIndex(idx + 1) })).join('\n')}
        </div>
      </div>
    </div>
  </section>

  <!-- SECTION 5: SCIENCE OF GIFTS ORIGINAL MERCHANDISE -->
  <section class="disc-section disc-section--warm" id="studio-originals" aria-labelledby="originals-heading">
    <div class="disc-container">
      <div class="disc-originals-banner">
        <div>
          <span class="disc-kicker">Designed In-House · Official Shop</span>
          <h2 class="disc-section-title" id="originals-heading">Science of Gifts Studio Originals</h2>
          <p>Small-run textiles and graphic apparel conceived by our own design studio—available exclusively through the Science of Gifts shop.</p>
        </div>
        <a class="disc-cta-secondary" href="https://shop.scienceofgifts.com/" target="_blank" rel="noopener">Visit Official Shop ${ICONS.external}</a>
      </div>
      <div class="disc-atelier-strip">
        ${originals.map((item, idx) => renderVerticalCard(item, pageSlug, {
          indexLabel: formatIndex(idx + 1),
          mediaClass: 'disc-media--square',
          showBestFor: false,
          compact: true,
        })).join('\n')}
      </div>
    </div>
  </section>

  <!-- SECTION 6: INTERACTIVE PROGRESSIVE EXPLORER -->
  ${renderExplorerSection({
    idPrefix: 'men-exp',
    catalogUrl: '/assets/unified/discovery-catalog-men.json',
    editionLabel,
    totalCount: menCatalog.length,
    deck: 'Narrow the full verified archive by hobby, personality, gift format, or budget—revealed progressively without endless clutter.',
  })}

  <!-- SECTION 7: SPECIALIST GUIDES & EDITION SWITCH -->
  ${renderRelatedGuidesSection(relatedGuides, {
    kicker: 'Companion Edition',
    title: 'Explore Gifts for Women',
    description: 'Browse our Salon & Atelier edition spanning travel keepsakes, literary desks, studio ceramics, and culinary craft.',
    href: '/discovery/women',
    cta: 'Open Women’s Edition',
  })}
</main>
${renderSharedFooter()}
${renderSharedDialogs('discovery-men')}
<script type="application/json" id="quickview-catalog">${JSON.stringify(quickViewMap).replace(/</g, '\\u003c')}</script>
</body>
</html>`;

  return { html, catalog: menCatalog };
}

function buildWomenEdition(allItems) {
  const womenCatalog = allItems.filter((item) => item.audience === 'women' || item.audience === 'both');
  const pick = createProductLookup(womenCatalog);
  const pageSlug = 'discovery-women';
  const editionLabel = 'Gifts for Women';

  const heroLead = pick('Paris Themed Watercolor Style Backpack');
  const heroVignettes = [
    { label: 'Artisan Keepsake', item: pick('Custom Name Stethoscope Necklace') },
    { label: 'Culinary Salon', item: pick('My Paris Kitchen') },
  ];

  const editorsTopPair = [
    pick('Custom Name Stethoscope Necklace'),
    pick('My Paris Kitchen'),
  ];
  const editorsFolio = [
    pick('Eiffel Tower Personalized Jewelry Dish'),
    pick('Dog Lover Keepsake Box'),
    pick('The Little Museums of Paris'),
    pick('Eiffel Tower Themed Necklace'),
  ];

  const chapters = [
    {
      id: 'chapter-travel',
      num: 'Chapter I',
      title: 'Travel, Architecture & City Keepsakes',
      deck: 'Illustrated monographs, architectural essays, and etched glassware celebrating places that stay with you.',
      layout: 'split-reverse',
      items: [
        pick('Paris in Color by Nichole Robertson'),
        pick('Paris by Design'),
        pick('Streets of Paris'),
        pick('Paris Skyline Glass'),
      ],
    },
    {
      id: 'chapter-literary',
      num: 'Chapter II',
      title: 'Literary Salon & The Writing Desk',
      deck: 'Tactile notebooks, sculptural bookends, and compelling narrative nonfiction for dedicated readers and writers.',
      layout: 'salon-asymmetric',
      items: [
        pick('Eiffel Tower Notebook'),
        pick('Eiffel Tower Bookends'),
        pick('Elephant Company'),
        pick('Learn French with Short Stories'),
      ],
    },
    {
      id: 'chapter-atelier',
      num: 'Chapter III',
      title: 'Artisan Objects, Textiles & Studio Decor',
      deck: 'Woven throws, carved candle holders, and personalized leather prints chosen for warmth and visual calm.',
      layout: 'broadsheet',
      items: [
        pick('Shigen Art Reversible Woven Throw Blanket with Tassels'),
        pick('Elephants Love Candle Holder Statue'),
        pick('Personalized Sheet Music Leather Print'),
        pick('Ed Sheeran: A Visual Journey Paperback'),
      ],
    },
    {
      id: 'chapter-rituals',
      num: 'Chapter IV',
      title: 'Kitchen, Tea & Mindful Rituals',
      deck: 'Japanese tea service, recipe companions, and unhurried evening rituals built around hospitality and rest.',
      layout: 'atelier',
      items: [
        pick('Japanese Design Tea Pot And Cups'),
        pick('Tasting Paris - Recipe Book'),
        pick('Yoga Dice'),
        pick('New Orleans Cocktails by Sarah Baird'),
      ],
    },
  ];

  const unusual = [
    pick('Eiffel Tower Themed Music Box'),
    pick('Paris Model Puzzle'),
    pick('Mudpuppy Dinosaurs Illuminated 500-Piece Puzzle'),
    pick('Beach Themed Wall Clock'),
  ];

  const affordable = [
    pick('Paris Art Themed Candle'),
    pick('Personalized Sea Turtle Monogram Keychain'),
    pick('Eiffel Tower Laptop Sleeve'),
    pick('French Flash Cards'),
  ];

  const keepsakes = [
    pick('Wild Elephants Photobook'),
    pick('Traveler Themed Crossbody Bag'),
    pick('Paris is Always a Good Idea Hoodie'),
    pick('Letters from Hollywood'),
  ];

  const originals = [
    pick('Van Gogh Style Paris Water Bottle'),
    pick('Paris Themed Tumbler'),
    pick('Dinosaur Themed Knitted Cardigan'),
    pick('Panda Feelings Sweatshirt'),
  ];

  const relatedGuides = [
    {
      kicker: 'City & Culture',
      title: 'The Best Gifts for Paris Lovers',
      description: 'Our signature hybrid guide pairing Parisian design books, Etsy keepsakes, and original Science of Gifts pieces.',
      url: '/paris-themed-gifts/',
    },
    {
      kicker: 'Original Studio',
      title: 'Dinosaur Lover Gift Guide',
      description: 'Thoughtful books, puzzles, and studio-designed pieces for curious minds.',
      url: '/dinosaur-gifts/',
    },
    {
      kicker: 'Craft & Tea',
      title: 'Japanese Gifts & Objects',
      description: 'Ceramics, tea rituals, and design-forward everyday essentials inspired by Japanese craft.',
      url: '/japanese-gifts/',
    },
    {
      kicker: 'Literary Salon',
      title: 'Gifts for Aspiring Writers',
      description: 'Notebooks, desk companions, and reference volumes that honor a daily writing practice.',
      url: '/gifts-for-aspiring-writers/',
    },
    {
      kicker: 'Bookish Picks',
      title: 'Gifts for Dedicated Readers',
      description: 'Bookends, literary candles, and editions made for long reading weekends.',
      url: '/gifts-for-readers/',
    },
    {
      kicker: 'Mindful Living',
      title: 'Yoga Teacher & Wellness Gifts',
      description: 'Grounded, restorative objects designed for studio practice and quiet routines.',
      url: '/yoga-teacher-gifts/',
    },
  ];

  const featuredAll = [
    heroLead,
    ...heroVignettes.map((v) => v.item),
    ...editorsTopPair,
    ...editorsFolio,
    ...chapters.flatMap((c) => c.items),
    ...unusual,
    ...affordable,
    ...keepsakes,
    ...originals,
  ];
  const quickViewMap = {};
  for (const item of featuredAll) {
    quickViewMap[item.id] = toQuickViewEntry(item, editionLabel, pageSlug);
  }

  const html = `${renderHead({
    title: 'Gifts for Women — Editorial Discovery Edition',
    description: 'An editorial collection of thoughtful gifts for women across travel, literature, artisan jewelry, ceramics, culinary craft, and studio design.',
    ogImage: heroLead.imageSrc,
  })}
<body class="discovery-page" data-page-slug="${pageSlug}" data-search-index="/assets/unified/preview-search-index.json" data-home-href="/index.html#guides" data-root-prefix="/">
${renderSharedHeader('discovery-women')}
<main id="main-content">
  <div class="disc-container">
    <div class="disc-edition-strip" aria-label="Edition navigation">
      <div class="disc-edition-meta">
        <span>EDITION 02</span>
        <span aria-hidden="true">·</span>
        <span>WOMEN’S SALON &amp; ATELIER</span>
        <span aria-hidden="true">·</span>
        <span>${womenCatalog.length} VERIFIED ITEMS</span>
      </div>
      <nav class="disc-jump-links" aria-label="Jump to section">
        <a href="#editors-selections">Editor’s Selections</a>
        <a href="#chapter-travel">Collections</a>
        <a href="#unusual-discoveries">Unexpected</a>
        <a href="#budget-spectrum">By Budget</a>
        <a href="#studio-originals">Studio Originals</a>
        <a href="#explorer">Filter Archive</a>
      </nav>
    </div>

    <!-- HERO: Editorial Masthead Banner + Asymmetric Gallery Triptych -->
    <section class="disc-hero-women" aria-labelledby="hero-title">
      <div class="disc-hero-women-header">
        <div>
          <span class="disc-kicker">Science of Gifts · Women’s Editorial Discovery</span>
          <h1 class="disc-hero-title disc-hero-title--offset" id="hero-title">Gifts for Women,<br />Curated Like a Gallery</h1>
        </div>
        <div class="disc-hero-women-aside">
          <p class="disc-hero-deck">Thoughtful objects across city monographs, artisan jewelry, literary desks, tea rituals, and independent studio originals—selected for beauty, utility, and personal resonance.</p>
          <div class="disc-hero-actions">
            <a class="btn-editorial-primary" href="#explorer">Filter All ${womenCatalog.length} Picks ${ICONS.arrowRight}</a>
            <a class="text-link-arrow" href="#editors-selections">Browse Editor’s Selections</a>
          </div>
        </div>
      </div>

      <div class="disc-hero-triptych">
        <article class="disc-triptych-lead" aria-label="Cover feature gift">
          <div class="disc-triptych-lead-media">
            <img src="${escapeAttr(heroLead.imageSrc)}" alt="${escapeAttr(heroLead.imageAlt)}" fetchpriority="high" loading="eager" />
          </div>
          <div class="disc-triptych-lead-copy">
            <span class="disc-kicker">Cover Feature · Science of Gifts Original</span>
            ${renderMetaLine(heroLead)}
            <h2 class="disc-hero-spotlight-title">${escapeHtml(heroLead.title)}</h2>
            <p class="disc-hero-spotlight-note">${escapeHtml(heroLead.editorialNote)}</p>
            ${renderCardActions(heroLead, pageSlug, { compact: true })}
          </div>
        </article>

        <div class="disc-triptych-stack">
          ${heroVignettes.map((v, idx) => `<article class="disc-vignette-card">
            <div class="disc-vignette-media">
              <img src="${escapeAttr(v.item.imageSrc)}" alt="${escapeAttr(v.item.imageAlt)}" loading="eager" />
            </div>
            <div class="disc-vignette-body">
              <span class="disc-kicker">${formatIndex(idx + 2)} · ${escapeHtml(v.label)}</span>
              ${renderMetaLine(v.item)}
              <h3 class="disc-card-title disc-card-title--vignette">${escapeHtml(v.item.title)}</h3>
              <div class="disc-card-utility-row disc-vignette-utils">
                <button type="button" class="disc-icon-action disc-icon-action--flush" data-quickview="${escapeAttr(v.item.id)}">${ICONS.eye}<span>Quick View</span></button>
                <a class="disc-review-link" href="${escapeAttr(v.item.reviewHref)}"${v.item.reviewIsExternal ? ' target="_blank" rel="noopener"' : ''}>Read Review ${ICONS.arrowRight}</a>
              </div>
            </div>
          </article>`).join('\n')}
        </div>
      </div>
    </section>
  </div>

  <!-- SECTION 1: EDITOR'S SELECTIONS (2 Large Salon Feature Plates + 4 Folio Cards) -->
  <section class="disc-section" id="editors-selections" aria-labelledby="editors-heading">
    <div class="disc-container">
      <div class="disc-section-head">
        <div>
          <span class="disc-kicker">01 · Curatorial Shortlist</span>
          <h2 class="disc-section-title" id="editors-heading">Editor’s Selections</h2>
        </div>
        <p class="disc-section-deck">Six expressive gifts balancing sentiment, visual craft, and everyday pleasure—each backed by an independent review.</p>
      </div>

      <div class="disc-salon-pair">
        ${editorsTopPair.map((item, idx) => renderVerticalCard(item, pageSlug, {
          indexLabel: formatIndex(idx + 1),
          largeTitle: true,
          mediaClass: 'disc-media--tall',
        })).join('\n')}
      </div>

      <div class="disc-folio-quad">
        ${editorsFolio.map((item, idx) => renderHorizontalCard(item, pageSlug, { indexLabel: formatIndex(idx + 3), showBestFor: true })).join('\n')}
      </div>
    </div>
  </section>

  <!-- SECTION 2: FOUR DISTINCT EDITORIAL CHAPTERS -->
  ${chapters.map((chapter, cIdx) => {
    let bodyHtml = '';
    if (chapter.layout === 'split-reverse') {
      bodyHtml = renderSplitFeatureChapter(chapter, pageSlug, { reverse: true, startNum: 1 });
    } else if (chapter.layout === 'salon-asymmetric') {
      bodyHtml = `<div class="disc-salon-asymmetric">
        ${chapter.items.map((item, idx) => renderVerticalCard(item, pageSlug, {
          indexLabel: formatIndex(idx + 1),
          largeTitle: idx === 0,
          mediaClass: idx === 0 ? 'disc-media--tall' : 'disc-media--square',
          compact: idx !== 0,
        })).join('\n')}
      </div>`;
    } else if (chapter.layout === 'broadsheet') {
      bodyHtml = `<div class="disc-broadsheet">
        ${chapter.items.map((item, idx) => renderHorizontalCard(item, pageSlug, { indexLabel: formatIndex(idx + 1), showBestFor: true })).join('\n')}
      </div>`;
    } else {
      bodyHtml = `<div class="disc-atelier-strip">
        ${chapter.items.map((item, idx) => renderVerticalCard(item, pageSlug, {
          indexLabel: formatIndex(idx + 1),
          borderless: true,
          mediaClass: 'disc-media--square',
          showBestFor: false,
          compact: true,
        })).join('\n')}
      </div>`;
    }

    const warmClass = cIdx % 2 === 1 ? ' disc-section--warm' : '';
    return `<section class="disc-section${warmClass}" id="${chapter.id}" aria-labelledby="${chapter.id}-heading">
      <div class="disc-container">
        <div class="disc-section-head">
          <div>
            <span class="disc-kicker"><span class="disc-chapter-index">${chapter.num}</span><span aria-hidden="true">· </span>Curated Collection</span>
            <h2 class="disc-section-title" id="${chapter.id}-heading">${escapeHtml(chapter.title)}</h2>
          </div>
          <p class="disc-section-deck">${escapeHtml(chapter.deck)}</p>
        </div>
        ${bodyHtml}
      </div>
    </section>`;
  }).join('\n')}

  <!-- SECTION 3: UNUSUAL DISCOVERIES (Warm Archival Parchment Salon Band) -->
  <section class="disc-section disc-band--parchment" id="unusual-discoveries" aria-labelledby="unusual-heading">
    <div class="disc-container">
      <div class="disc-section-head">
        <div>
          <span class="disc-kicker">Curiosities &amp; Playful Craft</span>
          <h2 class="disc-section-title" id="unusual-heading">Unexpected &amp; Creative Finds</h2>
        </div>
        <p class="disc-section-deck">Delightful detours—wind-up music boxes, architectural puzzles, and illustrated art pieces with unmistakable charm.</p>
      </div>
      <div class="disc-atelier-strip">
        ${unusual.map((item, idx) => renderVerticalCard(item, pageSlug, {
          indexLabel: formatIndex(idx + 1),
          mediaClass: 'disc-media--square',
          showBestFor: false,
          compact: true,
        })).join('\n')}
      </div>
    </div>
  </section>

  <!-- SECTION 4: BUDGET SPECTRUM (Stacked Dual-Band Showcase) -->
  <section class="disc-section" id="budget-spectrum" aria-labelledby="budget-heading">
    <div class="disc-container">
      <div class="disc-section-head">
        <div>
          <span class="disc-kicker">By Budget &amp; Occasion</span>
          <h2 class="disc-section-title" id="budget-heading">Under-$45 Gems &amp; Considered Keepsakes</h2>
        </div>
        <p class="disc-section-deck">Whether you are bringing a small dinner-host token or marking a milestone birthday, every tier carries the same editorial standard.</p>
      </div>

      <div class="disc-budget-stack-group">
        <div class="disc-subhead">
          <span class="disc-kicker">Verified Under $45</span>
          <h3>Small Luxuries &amp; Accessible Finds</h3>
          <p>Refined candles, custom keychains, and daily studio pieces under $45.</p>
        </div>
        <div class="disc-broadsheet">
          ${affordable.map((item, idx) => renderHorizontalCard(item, pageSlug, { indexLabel: formatIndex(idx + 1) })).join('\n')}
        </div>
      </div>

      <div class="disc-budget-stack-group">
        <div class="disc-subhead">
          <span class="disc-kicker">Collector &amp; Milestone Pieces</span>
          <h3>Considered Keepsakes ($40–$60+)</h3>
          <p>Large-format photography books, crossbody travel bags, and lasting apparel.</p>
        </div>
        <div class="disc-atelier-strip">
          ${keepsakes.map((item, idx) => renderVerticalCard(item, pageSlug, {
            indexLabel: formatIndex(idx + 1),
            borderless: true,
            mediaClass: 'disc-media--square',
            showBestFor: false,
            compact: true,
          })).join('\n')}
        </div>
      </div>
    </div>
  </section>

  <!-- SECTION 5: SCIENCE OF GIFTS STUDIO ORIGINALS -->
  <section class="disc-section disc-section--warm" id="studio-originals" aria-labelledby="originals-heading">
    <div class="disc-container">
      <div class="disc-originals-banner">
        <div>
          <span class="disc-kicker">Designed In-House · Official Shop</span>
          <h2 class="disc-section-title" id="originals-heading">Science of Gifts Studio Originals</h2>
          <p>Painterly drinkware, knitwear, and everyday pieces illustrated and produced exclusively for the Science of Gifts shop.</p>
        </div>
        <a class="disc-cta-secondary" href="https://shop.scienceofgifts.com/" target="_blank" rel="noopener">Visit Official Shop ${ICONS.external}</a>
      </div>
      <div class="disc-atelier-strip">
        ${originals.map((item, idx) => renderVerticalCard(item, pageSlug, {
          indexLabel: formatIndex(idx + 1),
          mediaClass: 'disc-media--square',
          showBestFor: false,
          compact: true,
        })).join('\n')}
      </div>
    </div>
  </section>

  <!-- SECTION 6: INTERACTIVE PROGRESSIVE EXPLORER -->
  ${renderExplorerSection({
    idPrefix: 'women-exp',
    catalogUrl: '/assets/unified/discovery-catalog-women.json',
    editionLabel,
    totalCount: womenCatalog.length,
    deck: 'Filter the verified women’s archive by interest, personality, format, or price—revealed progressively at your own pace.',
  })}

  <!-- SECTION 7: SPECIALIST GUIDES & EDITION SWITCH -->
  ${renderRelatedGuidesSection(relatedGuides, {
    kicker: 'Companion Edition',
    title: 'Explore Gifts for Men',
    description: 'Browse our Monograph edition spanning listening rooms, workshop craft, spirits, cinema, and studio originals.',
    href: '/discovery/men',
    cta: 'Open Men’s Edition',
  })}
</main>
${renderSharedFooter()}
${renderSharedDialogs('discovery-women')}
<script type="application/json" id="quickview-catalog">${JSON.stringify(quickViewMap).replace(/</g, '\\u003c')}</script>
</body>
</html>`;

  return { html, catalog: womenCatalog };
}

export function buildDiscoveryPages() {
  const verifiedRaw = loadVerifiedCatalog();
  const normalizedAll = verifiedRaw.map((raw) => normalizeDiscoveryItem(raw, 'disc'));

  const men = buildMenEdition(normalizedAll);
  const women = buildWomenEdition(normalizedAll);

  const menDir = resolve('preview/discovery/men');
  const womenDir = resolve('preview/discovery/women');
  mkdirSync(menDir, { recursive: true });
  mkdirSync(womenDir, { recursive: true });

  writeFileSync(resolve(menDir, 'index.html'), men.html, 'utf8');
  writeFileSync(resolve(womenDir, 'index.html'), women.html, 'utf8');
  writeFileSync(
    resolve('preview/assets/unified/discovery-catalog-men.json'),
    JSON.stringify(men.catalog),
    'utf8',
  );
  writeFileSync(
    resolve('preview/assets/unified/discovery-catalog-women.json'),
    JSON.stringify(women.catalog),
    'utf8',
  );

  return {
    menCount: men.catalog.length,
    womenCount: women.catalog.length,
  };
}
