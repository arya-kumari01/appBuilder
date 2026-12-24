// Shown when a product has no usable image
const PLACEHOLDER = new URL('../../images/placeholder.svg', import.meta.url).href

// Only absolute https:// URLs (up to 500 characters) are used from the database
function isHttpsUrl(value) {
  if (typeof value !== 'string' || value.length > 500) return false

  try {
    return new URL(value).protocol === 'https:'
  } catch {
    return false
  }
}

// Images come from the database (imageUrl). A missing or invalid URL shows the
// placeholder. productId is kept so existing callers do not need to change.
export function getProductImage(productId, imageUrl) {
  return isHttpsUrl(imageUrl) ? imageUrl : PLACEHOLDER
}

// Use as the <img> error handler. If the database URL fails to load, show the
// placeholder; hide the image only if even the placeholder fails.
export function handleImageError(image) {
  if (image.src !== PLACEHOLDER) {
    image.src = PLACEHOLDER
    return
  }

  image.style.display = 'none'
}
