const images = {
  MUG001: new URL('../../images/classic-ceramic-mug.jpg', import.meta.url),
  MUG002: new URL('../../images/pastel-pink-mug.jpg', import.meta.url),
  MUG003: new URL('../../images/double-wall-glass-cup.jpg', import.meta.url),
  MUG004: new URL('../../images/insulated-travel-mug.jpg', import.meta.url),
  MUG005: new URL('../../images/cat-shaped-mug.jpg', import.meta.url),
  MUG006: new URL('../../images/personalized-photo-mug.jpg', import.meta.url),
  MUG007: new URL('../../images/floral-tea-cup.jpg', import.meta.url),
  MUG008: new URL('../../images/minimalist-matte-mug.jpg', import.meta.url),
  MUG009: new URL('../../images/heart-handle-mug.jpg', import.meta.url),
  MUG010: new URL('../../images/espresso-cup-set.jpg', import.meta.url),
  MUG011: new URL('../../images/stainless-steel-cup.jpg', import.meta.url),
  MUG012: new URL('../../images/vintage-coffee-mug.jpg', import.meta.url)
}

export function getProductImage(productId) {
  return images[productId]?.href || ''
}