/* ==========================================================================
 * Science of Gifts — Pure Editorial Product Page Utilities
 * Shared between build-time static rendering and browser-side interactivity.
 * Zero DOM dependencies; unit-tested with node:test.
 * ========================================================================== */

export const FREE_SHIPPING_THRESHOLD_USD = 75;
export const MAX_ITEM_QUANTITY = 10;

/**
 * Formats a numeric USD price cleanly ($58 for whole dollars, $58.50 otherwise).
 */
export function formatProductPrice(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num) || num < 0) return '$0';
  const rounded = Math.round(num * 100) / 100;
  return Number.isInteger(rounded) ? `$${rounded}` : `$${rounded.toFixed(2)}`;
}

/**
 * Clamps item quantity safely to [1, maxQty].
 */
export function clampQuantity(value, maxQty = MAX_ITEM_QUANTITY) {
  const parsed = Number.parseInt(String(value ?? 1), 10);
  if (!Number.isFinite(parsed) || parsed < 1) return 1;
  return Math.min(parsed, Math.max(1, maxQty));
}

/**
 * Resolves the active variant from color + size selections, computing
 * variant-specific pricing, SKU, stock status, and display label.
 */
export function resolveProductVariant(product, colorId, sizeCode) {
  const colors = Array.isArray(product?.colors) ? product.colors : [];
  const sizes = Array.isArray(product?.sizes) ? product.sizes : [];

  const color = colors.find((c) => c.id === colorId) || colors[0] || null;
  const size = sizes.find((s) => s.code === sizeCode) || sizes[0] || null;

  const basePrice = Number(product?.basePrice) || 0;
  const unitPrice = typeof size?.price === 'number'
    ? size.price
    : basePrice + (Number(size?.priceDelta) || 0);

  const colorCode = color?.skuPart || 'STD';
  const sizePart = size?.code || 'OS';
  const skuPrefix = product?.skuPrefix || 'SOG';

  return {
    variantKey: `${product?.slug || 'item'}::${color?.id || 'default'}::${sizePart}`,
    sku: `${skuPrefix}-${colorCode}-${sizePart}`,
    colorId: color?.id || 'default',
    colorName: color?.name || '',
    sizeCode: sizePart,
    sizeLabel: size?.label || sizePart,
    unitPrice,
    formattedUnitPrice: formatProductPrice(unitPrice),
    inStock: size?.inStock !== false && color?.inStock !== false,
    galleryIndex: typeof color?.galleryIndex === 'number' ? color.galleryIndex : 0,
  };
}

/**
 * Cycles gallery index safely with wrap-around for prev/next controls.
 */
export function stepGalleryIndex(currentIndex, delta, totalImages) {
  const count = Number(totalImages) || 0;
  if (count <= 0) return 0;
  const normalizedCurrent = ((Number(currentIndex) || 0) % count + count) % count;
  return (normalizedCurrent + delta + count) % count;
}

/**
 * Converts an inch measurement string or number to centimeters (rounded to 0.5 cm).
 * Supports single numbers ("24") or ranges ("20–21").
 */
export function convertInchesToCm(inchValue) {
  const raw = String(inchValue ?? '').trim();
  if (!raw) return '';
  return raw.replace(/\d+(?:\.\d+)?/g, (match) => {
    const cm = Math.round(Number(match) * 2.54 * 2) / 2;
    return Number.isInteger(cm) ? String(cm) : cm.toFixed(1);
  });
}

/**
 * Adds or merges a variant line item into an immutable cart array.
 */
export function addCartItem(cart, nextItem) {
  const safeCart = Array.isArray(cart) ? cart : [];
  if (!nextItem || !nextItem.variantKey || !nextItem.title) return safeCart;

  const qtyToAdd = clampQuantity(nextItem.quantity);
  const existingIdx = safeCart.findIndex((entry) => entry.variantKey === nextItem.variantKey);

  if (existingIdx >= 0) {
    return safeCart.map((entry, idx) =>
      idx === existingIdx
        ? { ...entry, quantity: clampQuantity(entry.quantity + qtyToAdd) }
        : entry,
    );
  }

  return [
    {
      variantKey: nextItem.variantKey,
      sku: nextItem.sku || '',
      slug: nextItem.slug || '',
      title: nextItem.title,
      colorName: nextItem.colorName || '',
      sizeCode: nextItem.sizeCode || '',
      unitPrice: Number(nextItem.unitPrice) || 0,
      quantity: qtyToAdd,
      imageSrc: nextItem.imageSrc || '',
      url: nextItem.url || '',
    },
    ...safeCart,
  ];
}

/**
 * Updates quantity for a specific variant key; removes item if nextQty <= 0.
 */
export function updateCartItemQuantity(cart, variantKey, nextQty) {
  const safeCart = Array.isArray(cart) ? cart : [];
  const parsed = Number.parseInt(String(nextQty ?? 0), 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return safeCart.filter((item) => item.variantKey !== variantKey);
  }
  const clamped = clampQuantity(parsed);
  return safeCart.map((item) =>
    item.variantKey === variantKey ? { ...item, quantity: clamped } : item,
  );
}

/**
 * Removes a variant line item from the cart.
 */
export function removeCartItem(cart, variantKey) {
  const safeCart = Array.isArray(cart) ? cart : [];
  return safeCart.filter((item) => item.variantKey !== variantKey);
}

/**
 * Computes cart totals and free shipping progress cleanly.
 */
export function computeCartSummary(cart, threshold = FREE_SHIPPING_THRESHOLD_USD) {
  const safeCart = Array.isArray(cart) ? cart : [];
  let itemCount = 0;
  let subtotal = 0;

  for (const item of safeCart) {
    const qty = Math.max(0, Number(item.quantity) || 0);
    const price = Math.max(0, Number(item.unitPrice) || 0);
    itemCount += qty;
    subtotal += qty * price;
  }

  subtotal = Math.round(subtotal * 100) / 100;
  const remainingForFreeShipping = Math.max(0, Math.round((threshold - subtotal) * 100) / 100);
  const qualifiesForFreeShipping = itemCount > 0 && remainingForFreeShipping === 0;

  return {
    itemCount,
    subtotal,
    formattedSubtotal: formatProductPrice(subtotal),
    remainingForFreeShipping,
    formattedRemainingForFreeShipping: formatProductPrice(remainingForFreeShipping),
    qualifiesForFreeShipping,
  };
}
