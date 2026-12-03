import test from 'node:test';
import assert from 'node:assert/strict';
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
} from '../preview/assets/unified/product-utils.mjs';

const SAMPLE_PRODUCT = {
  slug: 'artemis-stag-hoodie',
  skuPrefix: 'SOG-ART',
  basePrice: 58,
  colors: [
    { id: 'forest-pine', name: 'Forest Pine', skuPart: 'FOR', galleryIndex: 0 },
    { id: 'obsidian-charcoal', name: 'Obsidian Charcoal', skuPart: 'OBS', galleryIndex: 2 },
  ],
  sizes: [
    { code: 'S', label: 'Small', price: 58 },
    { code: 'M', label: 'Medium', price: 58 },
    { code: '2XL', label: '2XL', price: 62 },
    { code: '3XL', label: '3XL', price: 64 },
  ],
};

test('formatProductPrice formats whole and fractional USD values cleanly', () => {
  assert.equal(formatProductPrice(58), '$58');
  assert.equal(formatProductPrice(62.5), '$62.50');
  assert.equal(formatProductPrice(0), '$0');
});

test('clampQuantity enforces safe bounds between 1 and maxQty', () => {
  assert.equal(clampQuantity(0), 1);
  assert.equal(clampQuantity(-4), 1);
  assert.equal(clampQuantity('abc'), 1);
  assert.equal(clampQuantity(3), 3);
  assert.equal(clampQuantity(25), 10);
});

test('resolveProductVariant returns variant-specific price, SKU, and color gallery index', () => {
  const std = resolveProductVariant(SAMPLE_PRODUCT, 'forest-pine', 'M');
  assert.equal(std.unitPrice, 58);
  assert.equal(std.formattedUnitPrice, '$58');
  assert.equal(std.sku, 'SOG-ART-FOR-M');
  assert.equal(std.galleryIndex, 0);

  const plus = resolveProductVariant(SAMPLE_PRODUCT, 'obsidian-charcoal', '2XL');
  assert.equal(plus.unitPrice, 62);
  assert.equal(plus.formattedUnitPrice, '$62');
  assert.equal(plus.sku, 'SOG-ART-OBS-2XL');
  assert.equal(plus.galleryIndex, 2);
});

test('stepGalleryIndex wraps forward and backward across image counts', () => {
  assert.equal(stepGalleryIndex(0, -1, 4), 3);
  assert.equal(stepGalleryIndex(3, 1, 4), 0);
  assert.equal(stepGalleryIndex(1, 1, 4), 2);
  assert.equal(stepGalleryIndex(0, 1, 0), 0);
});

test('convertInchesToCm converts scalar and range measurements accurately', () => {
  assert.equal(convertInchesToCm('20'), '51');
  assert.equal(convertInchesToCm('28.5'), '72.5');
  assert.equal(convertInchesToCm('20–21'), '51–53.5');
});

test('cart state helpers add, merge, update, remove, and compute free-shipping thresholds', () => {
  let cart = [];
  cart = addCartItem(cart, {
    variantKey: 'artemis-stag-hoodie::forest-pine::M',
    title: 'Artemis Stag Hoodie',
    colorName: 'Forest Pine',
    sizeCode: 'M',
    unitPrice: 58,
    quantity: 1,
  });
  let summary = computeCartSummary(cart);
  assert.equal(summary.itemCount, 1);
  assert.equal(summary.formattedSubtotal, '$58');
  assert.equal(summary.qualifiesForFreeShipping, false);
  assert.equal(summary.formattedRemainingForFreeShipping, '$17');

  // Adding same variant increments quantity rather than duplicating row
  cart = addCartItem(cart, {
    variantKey: 'artemis-stag-hoodie::forest-pine::M',
    title: 'Artemis Stag Hoodie',
    colorName: 'Forest Pine',
    sizeCode: 'M',
    unitPrice: 58,
    quantity: 1,
  });
  assert.equal(cart.length, 1);
  assert.equal(cart[0].quantity, 2);

  summary = computeCartSummary(cart);
  assert.equal(summary.itemCount, 2);
  assert.equal(summary.formattedSubtotal, '$116');
  assert.equal(summary.qualifiesForFreeShipping, true);
  assert.equal(summary.remainingForFreeShipping, 0);

  // Updating quantity to 0 removes item cleanly
  cart = updateCartItemQuantity(cart, 'artemis-stag-hoodie::forest-pine::M', 0);
  assert.equal(cart.length, 0);

  // Explicit removal
  cart = addCartItem(cart, {
    variantKey: 'artemis-stag-hoodie::obsidian-charcoal::2XL',
    title: 'Artemis Stag Hoodie',
    colorName: 'Obsidian Charcoal',
    sizeCode: '2XL',
    unitPrice: 62,
    quantity: 1,
  });
  cart = removeCartItem(cart, 'artemis-stag-hoodie::obsidian-charcoal::2XL');
  assert.equal(cart.length, 0);
});
