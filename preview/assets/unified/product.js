/* ==========================================================================
 * Science of Gifts — Interactive Editorial Product Page Controller
 * Handles 3:4 gallery navigation & lightbox enlargement, Color × Size variant
 * pricing, Size Guide (in/cm), Quantity stepper, and simulated Studio Cart.
 * ========================================================================== */

import {
  formatProductPrice,
  clampQuantity,
  resolveProductVariant,
  stepGalleryIndex,
  convertInchesToCm,
  addCartItem,
  updateCartItemQuantity,
  removeCartItem,
  computeCartSummary,
} from './product-utils.mjs';

const CART_STORAGE_KEY = 'sog-studio-cart-v1';

function el(tag, text = '', className = '') {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function readCart() {
  try {
    const parsed = JSON.parse(localStorage.getItem(CART_STORAGE_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeCart(items) {
  try {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors in private browsing
  }
}

function initProductPage() {
  const dataEl = document.getElementById('product-data');
  if (!dataEl) return;

  let product;
  try {
    product = JSON.parse(dataEl.textContent || '{}');
  } catch {
    return;
  }

  const gallery = Array.isArray(product.gallery) ? product.gallery : [];
  const state = {
    imageIndex: 0,
    colorId: product.defaultColorId || product.colors?.[0]?.id || '',
    sizeCode: product.defaultSizeCode || product.sizes?.[0]?.code || '',
    quantity: 1,
    unit: 'in',
    checkoutConfirmed: false,
  };

  // DOM References
  const stageImg = document.querySelector('[data-pdp-stage-img]');
  const stageCaption = document.querySelector('[data-pdp-caption]');
  const stageCounter = document.querySelector('[data-pdp-counter]');
  const thumbBtns = [...document.querySelectorAll('[data-pdp-thumb]')];
  const prevBtn = document.querySelector('[data-pdp-prev]');
  const nextBtn = document.querySelector('[data-pdp-next]');
  const enlargeTriggers = [...document.querySelectorAll('[data-pdp-enlarge]')];

  const priceEl = document.querySelector('[data-pdp-price]');
  const priceNoteEl = document.querySelector('[data-pdp-price-note]');
  const skuEl = document.querySelector('[data-pdp-sku]');
  const colorLabelEl = document.querySelector('[data-pdp-color-label]');
  const colorNoteEl = document.querySelector('[data-pdp-color-note]');
  const sizeLabelEl = document.querySelector('[data-pdp-size-label]');
  const colorBtns = [...document.querySelectorAll('[data-pdp-color]')];
  const sizeBtns = [...document.querySelectorAll('[data-pdp-size]')];

  const qtyDecBtn = document.querySelector('[data-pdp-qty-dec]');
  const qtyIncBtn = document.querySelector('[data-pdp-qty-inc]');
  const qtyValueEl = document.querySelector('[data-pdp-qty-value]');
  const addBtn = document.querySelector('[data-pdp-add]');
  const addBtnLabel = document.querySelector('[data-pdp-add-label]');
  const feedbackEl = document.querySelector('[data-pdp-feedback]');
  const saveBtn = document.querySelector('[data-pdp-save]');

  // Lightbox Dialog
  const lightboxDialog = document.getElementById('product-lightbox');
  const lightboxImg = lightboxDialog?.querySelector('[data-lightbox-img]');
  const lightboxCaption = lightboxDialog?.querySelector('[data-lightbox-caption]');
  const lightboxCounter = lightboxDialog?.querySelector('[data-lightbox-counter]');
  const lightboxPrev = lightboxDialog?.querySelector('[data-lightbox-prev]');
  const lightboxNext = lightboxDialog?.querySelector('[data-lightbox-next]');

  // Size Guide Dialog & Unit Toggles
  const sizeGuideDialog = document.getElementById('size-guide-modal');
  const sizeGuideOpeners = [...document.querySelectorAll('[data-open-size-guide]')];
  const unitBtns = [...document.querySelectorAll('[data-size-unit]')];
  const measureCells = [...document.querySelectorAll('[data-inch-val]')];

  // Studio Cart Drawer
  const cartDialog = document.getElementById('studio-cart');
  const cartOpeners = [...document.querySelectorAll('[data-open-cart]')];
  const cartBadgeEls = [...document.querySelectorAll('[data-cart-count]')];
  const cartSummaryEl = cartDialog?.querySelector('[data-cart-summary]');
  const cartListWrap = cartDialog?.querySelector('[data-cart-list]');
  const cartSubtotalEl = cartDialog?.querySelector('[data-cart-subtotal]');
  const cartCheckoutBtn = cartDialog?.querySelector('[data-cart-checkout]');

  function renderGallery() {
    if (!gallery.length) return;
    const item = gallery[state.imageIndex] || gallery[0];
    const counterText = `${String(state.imageIndex + 1).padStart(2, '0')} / ${String(gallery.length).padStart(2, '0')}`;

    if (stageImg) {
      stageImg.src = item.src;
      stageImg.alt = item.alt;
    }
    if (stageCaption) stageCaption.textContent = item.caption || item.viewLabel || '';
    if (stageCounter) stageCounter.textContent = counterText;

    for (const btn of thumbBtns) {
      const idx = Number(btn.dataset.pdpThumb);
      btn.setAttribute('aria-pressed', String(idx === state.imageIndex));
    }

    if (lightboxImg) {
      lightboxImg.src = item.src;
      lightboxImg.alt = item.alt;
    }
    if (lightboxCaption) lightboxCaption.textContent = item.caption || item.viewLabel || '';
    if (lightboxCounter) lightboxCounter.textContent = counterText;
  }

  function renderVariant() {
    const variant = resolveProductVariant(product, state.colorId, state.sizeCode);
    const activeColor = (product.colors || []).find((c) => c.id === variant.colorId);
    const lineTotal = variant.unitPrice * state.quantity;

    if (priceEl) priceEl.textContent = variant.formattedUnitPrice;
    if (priceNoteEl) {
      priceNoteEl.textContent = variant.unitPrice > product.basePrice
        ? `Extended size (${variant.sizeCode})`
        : 'Standard studio edition';
    }
    if (skuEl) skuEl.textContent = `SKU ${variant.sku}`;
    if (colorLabelEl) colorLabelEl.textContent = variant.colorName;
    if (colorNoteEl && activeColor?.note) colorNoteEl.textContent = activeColor.note;
    if (sizeLabelEl) sizeLabelEl.textContent = `${variant.sizeLabel} (${variant.sizeCode})`;

    for (const btn of colorBtns) {
      btn.setAttribute('aria-pressed', String(btn.dataset.pdpColor === variant.colorId));
    }
    for (const btn of sizeBtns) {
      btn.setAttribute('aria-pressed', String(btn.dataset.pdpSize === variant.sizeCode));
    }

    if (qtyValueEl) qtyValueEl.textContent = String(state.quantity);
    if (addBtnLabel) {
      addBtnLabel.textContent = `Add to Cart · ${formatProductPrice(lineTotal)}`;
    }
    if (saveBtn) {
      saveBtn.dataset.price = variant.formattedUnitPrice;
    }
  }

  function renderSizeUnits() {
    for (const btn of unitBtns) {
      btn.setAttribute('aria-pressed', String(btn.dataset.sizeUnit === state.unit));
    }
    for (const cell of measureCells) {
      const inchVal = cell.dataset.inchVal || '';
      cell.textContent = state.unit === 'cm' ? `${convertInchesToCm(inchVal)} cm` : `${inchVal}"`;
    }
  }

  function syncCartBadges() {
    const cart = readCart();
    const summary = computeCartSummary(cart);
    for (const badge of cartBadgeEls) {
      badge.textContent = `(${summary.itemCount})`;
      badge.dataset.empty = summary.itemCount === 0 ? 'true' : 'false';
    }
    for (const opener of cartOpeners) {
      opener.setAttribute('aria-label', `Shopping bag (${summary.itemCount})`);
    }
    return { cart, summary };
  }

  function renderCartDrawer() {
    const { cart, summary } = syncCartBadges();
    if (!cartDialog || !cartListWrap) return;

    const noun = summary.itemCount === 1 ? 'item' : 'items';
    if (cartSummaryEl) {
      cartSummaryEl.textContent = `Science of Gifts Studio Bag · ${summary.itemCount} ${noun}`;
    }
    if (cartSubtotalEl) {
      cartSubtotalEl.textContent = summary.formattedSubtotal;
    }
    if (cartCheckoutBtn) {
      cartCheckoutBtn.disabled = summary.itemCount === 0;
    }

    cartListWrap.replaceChildren();

    if (summary.itemCount === 0) {
      const empty = el('div', '', 'saved-empty');
      empty.append(
        el('h3', 'Your studio bag is empty'),
        el('p', 'Select a colorway and size on any Science of Gifts original piece to add it to your bag.'),
      );
      cartListWrap.append(empty);
      return;
    }

    const shipNote = el(
      'p',
      summary.qualifiesForFreeShipping
        ? 'Your order qualifies for complimentary tracked US shipping.'
        : `Add ${summary.formattedRemainingForFreeShipping} more for complimentary tracked US shipping.`,
      `cart-shipping-note${summary.qualifiesForFreeShipping ? ' cart-shipping-note--free' : ''}`,
    );
    cartListWrap.append(shipNote);

    const ul = el('ul', '', 'cart-item-list');
    for (const item of cart) {
      const li = el('li', '', 'cart-item');
      const img = document.createElement('img');
      img.className = 'cart-item-thumb';
      img.src = item.imageSrc;
      img.alt = item.title;

      const info = el('div', '', 'cart-item-info');
      const top = el('div', '', 'cart-item-top');
      top.append(
        el('h3', item.title, 'cart-item-title'),
        el('span', formatProductPrice(item.unitPrice * item.quantity), 'cart-item-price'),
      );
      info.append(top);
      info.append(el('div', `${item.colorName} · Size ${item.sizeCode}`, 'cart-item-variant'));

      const controls = el('div', '', 'cart-item-controls');
      const stepper = el('div', '', 'cart-mini-qty');

      const dec = el('button', '−');
      dec.type = 'button';
      dec.setAttribute('aria-label', `Decrease quantity of ${item.title} ${item.sizeCode}`);
      dec.addEventListener('click', () => {
        state.checkoutConfirmed = false;
        writeCart(updateCartItemQuantity(readCart(), item.variantKey, item.quantity - 1));
        renderCartDrawer();
      });

      const qtySpan = el('span', String(item.quantity));

      const inc = el('button', '+');
      inc.type = 'button';
      inc.setAttribute('aria-label', `Increase quantity of ${item.title} ${item.sizeCode}`);
      inc.addEventListener('click', () => {
        state.checkoutConfirmed = false;
        writeCart(updateCartItemQuantity(readCart(), item.variantKey, item.quantity + 1));
        renderCartDrawer();
      });

      stepper.append(dec, qtySpan, inc);

      const removeBtn = el('button', 'Remove', 'cart-remove-btn');
      removeBtn.type = 'button';
      removeBtn.setAttribute('aria-label', `Remove ${item.title} ${item.colorName} ${item.sizeCode}`);
      removeBtn.addEventListener('click', () => {
        state.checkoutConfirmed = false;
        writeCart(removeCartItem(readCart(), item.variantKey));
        renderCartDrawer();
      });

      controls.append(stepper, removeBtn);
      info.append(controls);
      li.append(img, info);
      ul.append(li);
    }
    cartListWrap.append(ul);

    if (state.checkoutConfirmed) {
      const box = el('div', '', 'cart-checkout-preview');
      box.setAttribute('role', 'status');
      box.append(
        el('strong', 'Prototype Checkout Ready'),
        el(
          'span',
          `Your ${summary.itemCount} ${noun} (${summary.formattedSubtotal}) are staged for Fourthwall checkout handoff in production.`,
        ),
      );
      cartListWrap.append(box);
    }
  }

  function openModal(dialog) {
    if (!dialog || dialog.open) return;
    dialog.showModal();
  }

  // Wire Gallery Events
  for (const btn of thumbBtns) {
    btn.addEventListener('click', () => {
      state.imageIndex = Number(btn.dataset.pdpThumb) || 0;
      renderGallery();
    });
  }

  prevBtn?.addEventListener('click', () => {
    state.imageIndex = stepGalleryIndex(state.imageIndex, -1, gallery.length);
    renderGallery();
  });

  nextBtn?.addEventListener('click', () => {
    state.imageIndex = stepGalleryIndex(state.imageIndex, 1, gallery.length);
    renderGallery();
  });

  for (const trigger of enlargeTriggers) {
    trigger.addEventListener('click', () => {
      renderGallery();
      openModal(lightboxDialog);
    });
  }

  lightboxPrev?.addEventListener('click', () => {
    state.imageIndex = stepGalleryIndex(state.imageIndex, -1, gallery.length);
    renderGallery();
  });

  lightboxNext?.addEventListener('click', () => {
    state.imageIndex = stepGalleryIndex(state.imageIndex, 1, gallery.length);
    renderGallery();
  });

  lightboxDialog?.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      state.imageIndex = stepGalleryIndex(state.imageIndex, -1, gallery.length);
      renderGallery();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      state.imageIndex = stepGalleryIndex(state.imageIndex, 1, gallery.length);
      renderGallery();
    }
  });

  // Wire Color & Size Selectors
  for (const btn of colorBtns) {
    btn.addEventListener('click', () => {
      state.colorId = btn.dataset.pdpColor || state.colorId;
      const variant = resolveProductVariant(product, state.colorId, state.sizeCode);
      state.imageIndex = variant.galleryIndex;
      renderGallery();
      renderVariant();
    });
  }

  for (const btn of sizeBtns) {
    btn.addEventListener('click', () => {
      state.sizeCode = btn.dataset.pdpSize || state.sizeCode;
      renderVariant();
    });
  }

  // Wire Quantity Stepper
  qtyDecBtn?.addEventListener('click', () => {
    state.quantity = clampQuantity(state.quantity - 1);
    renderVariant();
  });

  qtyIncBtn?.addEventListener('click', () => {
    state.quantity = clampQuantity(state.quantity + 1);
    renderVariant();
  });

  // Wire Size Guide Modal & In/Cm Unit Toggles
  for (const opener of sizeGuideOpeners) {
    opener.addEventListener('click', () => {
      renderSizeUnits();
      openModal(sizeGuideDialog);
    });
  }

  for (const btn of unitBtns) {
    btn.addEventListener('click', () => {
      state.unit = btn.dataset.sizeUnit === 'cm' ? 'cm' : 'in';
      renderSizeUnits();
    });
  }

  // Wire Add to Cart & Cart Drawer
  addBtn?.addEventListener('click', () => {
    const variant = resolveProductVariant(product, state.colorId, state.sizeCode);
    const activePhoto = gallery[variant.galleryIndex] || gallery[0];
    const nextCart = addCartItem(readCart(), {
      variantKey: variant.variantKey,
      sku: variant.sku,
      slug: product.slug,
      title: product.title,
      colorName: variant.colorName,
      sizeCode: variant.sizeCode,
      unitPrice: variant.unitPrice,
      quantity: state.quantity,
      imageSrc: activePhoto?.src || '',
      url: product.route || `/products/${product.slug}`,
    });
    state.checkoutConfirmed = false;
    writeCart(nextCart);
    renderCartDrawer();

    if (feedbackEl) {
      feedbackEl.hidden = false;
      feedbackEl.textContent = `Added ${state.quantity} × ${product.title} (${variant.colorName}, ${variant.sizeCode}) to your bag.`;
    }
    openModal(cartDialog);
  });

  for (const opener of cartOpeners) {
    opener.addEventListener('click', () => {
      state.checkoutConfirmed = false;
      renderCartDrawer();
      openModal(cartDialog);
    });
  }

  cartCheckoutBtn?.addEventListener('click', () => {
    state.checkoutConfirmed = true;
    renderCartDrawer();
  });

  // Initial Hydration
  renderGallery();
  renderVariant();
  renderSizeUnits();
  syncCartBadges();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initProductPage);
} else {
  initProductPage();
}
