/**
 * Pure editorial utility functions shared by build templates and browser enhancements.
 * Designed to stay dependency-free and directly portable to Jekyll + vanilla JS.
 */

export function normalizeText(text) {
  return String(text ?? '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase();
}

export function tokenizeWords(text) {
  return normalizeText(text).match(/[a-z0-9]+/g) || [];
}

export function stripHtmlTags(html) {
  return String(html ?? '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function estimateReadingMinutes(text, wordsPerMinute = 225) {
  const plain = stripHtmlTags(text);
  const wordCount = plain ? plain.split(/\s+/).filter(Boolean).length : 0;
  if (wordCount === 0) return 1;
  return Math.max(1, Math.round(wordCount / Math.max(100, wordsPerMinute)));
}

export function formatEditorialIndex(num) {
  const n = Number(num);
  if (!Number.isFinite(n) || n < 0) return '00';
  return String(Math.floor(n)).padStart(2, '0');
}

/**
 * Separates a legacy product listing string like
 * "Paris Themed Tumbler - Scienceofgifts.com" into { listingTitle, retailer }.
 */
export function parseProductListing(rawListing, rawButtonText = '') {
  const cleaned = String(rawListing ?? '').replace(/\s+/g, ' ').trim();
  const domainMatch = cleaned.match(/\s*[-–—]\s*(Amazon\.com|Etsy\.com|Scienceofgifts\.com|Teespring\.com)\s*$/i);
  let listingTitle = cleaned;
  let retailerFromListing = '';
  if (domainMatch) {
    listingTitle = cleaned.slice(0, domainMatch.index).trim();
    const host = domainMatch[1].toLowerCase();
    if (host.includes('amazon')) retailerFromListing = 'Amazon';
    else if (host.includes('etsy')) retailerFromListing = 'Etsy';
    else if (host.includes('scienceofgifts')) retailerFromListing = 'Science of Gifts Shop';
    else if (host.includes('teespring')) retailerFromListing = 'Teespring';
  }

  const buttonClean = String(rawButtonText ?? '').replace(/\s+/g, ' ').trim();
  let price = '';
  let actionLabel = buttonClean || 'View item';
  const pipeParts = buttonClean.split('|').map((part) => part.trim()).filter(Boolean);
  if (pipeParts.length >= 2) {
    actionLabel = pipeParts[0];
    price = pipeParts[1];
  }

  let retailer = retailerFromListing;
  if (!retailer) {
    if (/amazon/i.test(actionLabel)) retailer = 'Amazon';
    else if (/etsy/i.test(actionLabel)) retailer = 'Etsy';
    else if (/teespring/i.test(actionLabel)) retailer = 'Teespring';
    else if (/shop/i.test(actionLabel)) retailer = 'Science of Gifts Shop';
    else retailer = 'Retailer';
  }

  return {
    listingTitle,
    retailer,
    price,
    actionLabel,
  };
}

/**
 * Deterministic relevance scorer for client-side publication search.
 */
export function scoreSearchEntries(entries, rawQuery) {
  const terms = [...new Set(tokenizeWords(rawQuery))].slice(0, 10);
  if (!terms.length || !Array.isArray(entries)) return [];

  return entries
    .map((entry) => {
      const titleWords = tokenizeWords(entry.title);
      const allWords = tokenizeWords([
        entry.title,
        entry.description,
        entry.kind,
        entry.guideTitle,
        entry.retailer,
        ...(entry.tags || []),
      ].join(' '));

      const termScores = terms.map((term) => {
        if (titleWords.includes(term)) return 5;
        if (titleWords.some((w) => w.startsWith(term))) return 4;
        if (allWords.includes(term)) return 2;
        if (allWords.some((w) => w.startsWith(term))) return 1;
        return 0;
      });

      const score = termScores.every(Boolean)
        ? termScores.reduce((sum, n) => sum + n, 0)
        : 0;

      return { entry, score };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || String(a.entry.title).localeCompare(String(b.entry.title)))
    .map(({ entry }) => entry);
}

export function validateNewsletterEmail(value) {
  const trimmed = String(value ?? '').trim();
  if (!trimmed) {
    return { valid: false, message: 'Please enter your email address.' };
  }
  const pattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  if (!pattern.test(trimmed)) {
    return { valid: false, message: 'Please enter a valid email address.' };
  }
  return { valid: true, message: 'Thank you for subscribing. Weekly dispatches will arrive in your inbox.' };
}

export function computeReadingProgress(scrollY, docHeight, viewportHeight) {
  const scrollable = Math.max(1, Number(docHeight) - Number(viewportHeight));
  const ratio = Math.min(1, Math.max(0, Number(scrollY) / scrollable));
  return Math.round(ratio * 1000) / 1000;
}

const CURRENCY_SYMBOLS = {
  USD: '$',
  GBP: '£',
  EUR: '€',
  CAD: 'CA$',
  AUD: 'A$',
  JPY: '¥',
  INR: '₹',
};

/**
 * Formats a verified price with an optional ISO currency code.
 * Preserves explicit decimal precision (e.g., "28.00" -> "$28.00") while
 * formatting whole integer numbers cleanly (e.g., 44 -> "$44").
 * Returns an empty string when no verified price is available (never fabricates a price).
 */
export function formatOfferPrice(price, currency = 'USD', options = {}) {
  if (price === null || price === undefined) return '';
  const code = String(currency || 'USD').toUpperCase();
  const symbol = CURRENCY_SYMBOLS[code] || `${code} `;

  if (typeof price === 'string') {
    const trimmed = price.trim();
    if (!trimmed) return '';
    if (/^[£$€¥₹]|^[A-Z]{2}\$/i.test(trimmed)) return trimmed;
    const hasExplicitCents = /\.\d{2}$/.test(trimmed);
    const numeric = Number(trimmed.replace(/,/g, ''));
    if (!Number.isFinite(numeric)) return trimmed;
    return formatOfferPrice(numeric, code, { ...options, alwaysCents: options.alwaysCents || hasExplicitCents });
  }

  if (typeof price !== 'number' || !Number.isFinite(price) || price < 0) return '';
  const hasCents = options.alwaysCents || Math.round(price * 100) % 100 !== 0;
  const formattedNumber = hasCents
    ? price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : price.toLocaleString('en-US', { maximumFractionDigits: 0 });
  return `${symbol}${formattedNumber}`;
}

/**
 * Formats an ISO pricing timestamp cleanly for display (never leaks raw ISO strings).
 */
export function formatPriceTimestamp(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  const ms = Date.parse(raw);
  if (!Number.isFinite(ms)) return '';
  const date = new Date(ms);
  const formatted = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'UTC',
  }).format(date);
  return `${formatted} UTC`;
}

/**
 * Resolves all five supported pricing states (fixed, from, range, unknown, expired)
 * from product or retailer offer data without leaving empty space or placeholders.
 */
export function resolveOfferPricing(source, referenceNow = null) {
  const currency = String(source?.currency || 'USD').toUpperCase();
  const explicitState = String(source?.price_state || source?.price_type || '').trim().toLowerCase();
  const nowMs = referenceNow !== null && referenceNow !== undefined ? Date.parse(referenceNow) : Date.now();
  const expiresMs = source?.price_expires_at ? Date.parse(source.price_expires_at) : NaN;
  const isExpired = explicitState === 'expired'
    || (Number.isFinite(expiresMs) && Number.isFinite(nowMs) && expiresMs <= nowMs);

  if (explicitState === 'unknown' || isExpired) {
    return {
      state: isExpired ? 'expired' : 'unknown',
      displayPrice: '',
      hasPrice: false,
      updatedLabel: '',
      isDemoPrice: false,
    };
  }

  let state = explicitState || 'fixed';
  let displayPrice = '';

  const hasRangeBounds = source?.price_min !== undefined && source?.price_min !== null
    && source?.price_max !== undefined && source?.price_max !== null;

  if (state === 'range' || hasRangeBounds) {
    const minStr = formatOfferPrice(source?.price_min, currency);
    const maxStr = formatOfferPrice(source?.price_max, currency);
    if (minStr && maxStr) {
      state = 'range';
      displayPrice = `${minStr}–${maxStr}`;
    }
  } else if (state === 'from') {
    const fromStr = formatOfferPrice(source?.price, currency);
    if (fromStr) {
      displayPrice = `From ${fromStr}`;
    }
  } else {
    state = 'fixed';
    displayPrice = formatOfferPrice(source?.price, currency);
  }

  if (!displayPrice) {
    return {
      state: 'unknown',
      displayPrice: '',
      hasPrice: false,
      updatedLabel: '',
      isDemoPrice: false,
    };
  }

  return {
    state,
    displayPrice,
    hasPrice: true,
    updatedLabel: formatPriceTimestamp(source?.price_updated_at || source?.price_timestamp || ''),
    isDemoPrice: Boolean(source?.is_demo_price || source?.price_demo),
  };
}

/**
 * Builds Amazon pricing timestamp + accessible Price Details disclaimer data
 * strictly when an Amazon offer shows a verified price.
 */
export function buildAmazonPriceMeta(retailerName, pricing, customDisclaimer = '') {
  if (!pricing?.hasPrice || !/amazon/i.test(String(retailerName || ''))) {
    return null;
  }

  const baseDisclaimer = String(customDisclaimer || '').trim()
    || 'Product prices and availability are accurate as of the date and time indicated and are subject to change. Any price and availability information displayed on Amazon at the time of purchase will apply to the purchase of this product.';

  const timestampText = pricing.updatedLabel
    ? `${pricing.isDemoPrice ? 'Demo price' : 'Price'} as of ${pricing.updatedLabel}`
    : (pricing.isDemoPrice ? 'Demo price indicator' : 'Price subject to change');

  const detailsText = pricing.isDemoPrice
    ? `${baseDisclaimer} Prices displayed in this preview are clearly marked demonstration values.`
    : baseDisclaimer;

  return {
    requiresTimestamp: true,
    timestampText,
    detailsLabel: 'Price details',
    detailsText,
  };
}

const AVAILABILITY_MAP = {
  in_stock: { status: 'in_stock', label: 'In stock', tone: 'positive' },
  limited: { status: 'limited', label: 'Limited availability', tone: 'caution' },
  check_availability: { status: 'check_availability', label: 'Check availability', tone: 'neutral' },
  unavailable: { status: 'unavailable', label: 'Currently unavailable', tone: 'muted' },
};

/**
 * Normalizes optional availability metadata. Returns null when absent so empty UI is hidden.
 */
export function formatAvailabilityMeta(availability) {
  if (!availability) return null;
  if (typeof availability === 'string') {
    const key = availability.trim().toLowerCase();
    const mapped = AVAILABILITY_MAP[key];
    return mapped ? { ...mapped, note: '' } : null;
  }
  if (typeof availability === 'object') {
    const key = String(availability.status || '').trim().toLowerCase();
    const mapped = AVAILABILITY_MAP[key];
    const note = String(availability.note || '').trim();
    if (!mapped && !note) return null;
    if (!mapped) return { status: 'check_availability', label: note, tone: 'neutral', note: '' };
    return { ...mapped, note };
  }
  return null;
}

/**
 * Preserves affiliate rel attributes (nofollow, sponsored) while ensuring noopener on external links.
 */
export function normalizeRelAttribute(rel, isInternal = false) {
  if (isInternal) return '';
  const tokens = new Set(
    String(rel ?? '')
      .split(/\s+/)
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean),
  );
  tokens.add('noopener');
  return [...tokens].join(' ');
}

function buildRetailerCtaLabels(name, pricing, isUnavailable, isMerchandise = false) {
  const isShop = isMerchandise || /^science of gifts/i.test(name);
  const isEtsy = /^etsy$/i.test(name);

  if (isShop) {
    return {
      singleCtaLabel: isUnavailable
        ? 'Check availability on Shop'
        : pricing.hasPrice
          ? `Shop · ${pricing.displayPrice}`
          : 'Shop',
      rowCtaLabel: isUnavailable ? 'Check stock' : pricing.hasPrice ? 'Shop' : 'Check Price',
    };
  }

  if (isEtsy) {
    return {
      singleCtaLabel: isUnavailable
        ? 'Check availability on Etsy'
        : pricing.hasPrice
          ? `Shop on Etsy · ${pricing.displayPrice}`
          : 'Check Price on Etsy',
      rowCtaLabel: isUnavailable ? 'Check stock' : pricing.hasPrice ? 'Shop on Etsy' : 'Check Price',
    };
  }

  return {
    singleCtaLabel: isUnavailable
      ? `Check availability on ${name}`
      : pricing.hasPrice
        ? `View on ${name} · ${pricing.displayPrice}`
        : `Check Price on ${name}`,
    rowCtaLabel: isUnavailable ? 'Check stock' : pricing.hasPrice ? 'View offer' : 'Check Price',
  };
}

/**
 * Normalizes retailer offers from either the structured `retailers` array (Jekyll/Sanity ready)
 * or legacy single-retailer item fields (`productUrl`, `listingTitleRaw`, `buyButtonRaw`, `rel`).
 */
export function normalizeRetailerOffers(item, referenceNow = null) {
  const parsed = parseProductListing(item?.listingTitleRaw || '', item?.buyButtonRaw || '');

  if (Array.isArray(item?.retailers) && item.retailers.length > 0) {
    return item.retailers
      .filter((r) => r && typeof r.name === 'string' && r.name.trim())
      .map((r) => {
        const name = r.name.trim();
        const url = String(r.url || '').trim();
        const currency = String(r.currency || 'USD').toUpperCase();
        const pricing = resolveOfferPricing({ ...r, currency }, referenceNow);
        const availability = formatAvailabilityMeta(
          r.availability
            ? (typeof r.availability === 'string'
                ? { status: r.availability, note: r.availability_note || '' }
                : r.availability)
            : null,
        );
        const isUnavailable = availability?.status === 'unavailable';
        const isPlaceholder = Boolean(r.is_placeholder);
        const rel = normalizeRelAttribute(r.rel ?? (r.affiliate ? 'nofollow sponsored' : ''), false);
        const note = String(r.note || '').trim();
        const defaultLabels = buildRetailerCtaLabels(name, pricing, isUnavailable, false);
        const singleCtaLabel = r.cta_label ? String(r.cta_label).trim() : defaultLabels.singleCtaLabel;
        const rowCtaLabel = r.cta_label
          ? String(r.cta_label).trim()
          : (isUnavailable && !url ? 'Unavailable' : defaultLabels.rowCtaLabel);
        const amazonMeta = buildAmazonPriceMeta(name, pricing, r.price_disclaimer || '');

        return {
          name,
          url,
          currency,
          formattedPrice: pricing.displayPrice,
          priceState: pricing.state,
          hasPrice: pricing.hasPrice,
          isDemoPrice: pricing.isDemoPrice,
          amazonMeta,
          note,
          availability,
          isUnavailable,
          isPlaceholder,
          rel,
          singleCtaLabel,
          rowCtaLabel,
        };
      });
  }

  const currency = String(item?.currency || 'USD').toUpperCase();
  const itemPriceInput = item?.price !== undefined ? item.price : parsed.price;
  const pricing = resolveOfferPricing({ ...item, price: itemPriceInput, currency }, referenceNow);
  const availability = formatAvailabilityMeta(item?.availability);
  const isUnavailable = availability?.status === 'unavailable';
  const rel = normalizeRelAttribute(item?.rel, false);
  const name = parsed.retailer || 'Retailer';
  const labels = buildRetailerCtaLabels(name, pricing, isUnavailable, false);
  const amazonMeta = buildAmazonPriceMeta(name, pricing, item?.price_disclaimer || '');

  return [
    {
      name,
      url: String(item?.productUrl || '').trim(),
      currency,
      formattedPrice: pricing.displayPrice,
      priceState: pricing.state,
      hasPrice: pricing.hasPrice,
      isDemoPrice: pricing.isDemoPrice,
      amazonMeta,
      note: '',
      availability,
      isUnavailable,
      isPlaceholder: false,
      rel,
      singleCtaLabel: labels.singleCtaLabel,
      rowCtaLabel: labels.rowCtaLabel,
    },
  ];
}

/**
 * Normalizes all optional product detail arrays/flags so empty sections are cleanly omitted.
 */
export function normalizeProductExtensions(item) {
  const specifications = Array.isArray(item?.specifications)
    ? item.specifications
        .filter((s) => s && String(s.label || '').trim() && String(s.value || '').trim())
        .map((s) => ({ label: String(s.label).trim(), value: String(s.value).trim() }))
    : [];

  const variations = Array.isArray(item?.variations)
    ? item.variations
        .map((v) => {
          if (typeof v === 'string' && v.trim()) {
            return { label: 'Option', options: [v.trim()] };
          }
          if (v && String(v.label || '').trim() && Array.isArray(v.options)) {
            const options = v.options.map((o) => String(o || '').trim()).filter(Boolean);
            if (options.length) return { label: String(v.label).trim(), options };
          }
          return null;
        })
        .filter(Boolean)
    : [];

  const buyingConsiderations = Array.isArray(item?.buying_considerations)
    ? item.buying_considerations.map((c) => String(c || '').trim()).filter(Boolean)
    : [];

  const similarProducts = Array.isArray(item?.similar_products)
    ? item.similar_products
        .filter((p) => p && String(p.title || '').trim() && String(p.url || '').trim())
        .map((p) => {
          const isInternal = Boolean(p.is_internal) || String(p.url).startsWith('#') || String(p.url).startsWith('./');
          const formattedPrice = formatOfferPrice(p.price, p.currency || 'USD');
          const retailer = String(p.retailer || '').trim();
          const rel = normalizeRelAttribute(p.rel ?? (p.affiliate ? 'nofollow sponsored' : ''), isInternal);
          const actionLabel = p.action_label
            ? String(p.action_label).trim()
            : isInternal
              ? 'Jump to pick'
              : formattedPrice
                ? `View${retailer ? ` on ${retailer}` : ''} · ${formattedPrice}`
                : `Check Price${retailer ? ` on ${retailer}` : ''}`;

          return {
            title: String(p.title).trim(),
            note: String(p.note || '').trim(),
            image: String(p.image || '').trim(),
            imageAlt: String(p.image_alt || p.title).trim(),
            url: String(p.url).trim(),
            retailer,
            formattedPrice,
            isInternal,
            isPlaceholder: Boolean(p.is_placeholder),
            rel,
            actionLabel,
          };
        })
    : [];

  const availability = formatAvailabilityMeta(item?.availability);
  const quickView = Boolean(item?.quick_view);

  return {
    specifications,
    variations,
    buyingConsiderations,
    similarProducts,
    availability,
    quickView,
    hasDossier: specifications.length > 0 || variations.length > 0 || buyingConsiderations.length > 0,
  };
}

/**
 * Classifies an image's natural dimensions into portrait / square / landscape
 * so adaptive product media slots preserve exact proportions without cropping.
 */
export function classifyImageAspect(width, height) {
  const w = Number(width);
  const h = Number(height);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
    return { width: 0, height: 0, ratio: 1, orientation: 'square' };
  }
  const ratio = Math.round((w / h) * 1000) / 1000;
  let orientation = 'square';
  if (ratio < 0.9) orientation = 'portrait';
  else if (ratio > 1.12) orientation = 'landscape';
  return { width: Math.round(w), height: Math.round(h), ratio, orientation };
}

/**
 * Normalizes optional original Science of Gifts merchandise metadata (using the
 * unified "Shop · $Price" link control). Returns null for affiliate items.
 */
export function normalizeMerchandiseMeta(item, referenceNow = null) {
  const explicitType = String(item?.product_type || '').trim().toLowerCase();
  const isMerch = explicitType === 'merchandise' || Boolean(item?.is_original_merchandise);
  if (!isMerch) return null;

  const parsed = parseProductListing(item?.listingTitleRaw || '', item?.buyButtonRaw || '');
  const currency = String(item?.currency || 'USD').toUpperCase();
  const rawPrice = item?.price !== undefined && item?.price !== null ? item.price : parsed.price;
  const pricing = resolveOfferPricing({ ...item, price: rawPrice, currency }, referenceNow);
  const availability = formatAvailabilityMeta(item?.availability);
  const isUnavailable = availability?.status === 'unavailable';
  const productUrl = String(item?.view_product_url || item?.productUrl || '').trim();
  const collectionLabel = String(item?.collection_label || 'Science of Gifts Original').trim();
  const labels = buildRetailerCtaLabels(collectionLabel, pricing, isUnavailable, true);

  return {
    isMerchandise: true,
    productUrl,
    currency,
    formattedPrice: pricing.displayPrice,
    priceState: pricing.state,
    hasPrice: pricing.hasPrice,
    isDemoPrice: pricing.isDemoPrice,
    ctaLabel: labels.singleCtaLabel,
    availability,
    isUnavailable,
    collectionLabel,
  };
}
