import actions from '../config.json'
import { getProductImage, handleImageError } from '../lib/productImages.js'
import { initSiteNav } from '../lib/siteNav.js'

initSiteNav()

const container = document.getElementById('productDetails')

async function loadProductDetails() {
  const params = new URLSearchParams(window.location.search)
  const productId = params.get('id')

  if (!productId) {
    container.textContent = 'Product ID is missing.'
    return
  }

  try {
    const response = await fetch(actions.getProductDetails, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ productId })
    })

    const data = await response.json()

    if (!response.ok || !data.product) {
      throw new Error(data.error || 'Product not found')
    }

    displayProduct(data.product)

  } catch (error) {
    console.error('Product details error:', error)
    container.textContent = error.message
  }
}

function displayProduct(product) {
  container.replaceChildren()

  const image = document.createElement('img')
  image.src = getProductImage(product.productId, product.imageUrl)
  image.alt = product.name
  image.onerror = () => handleImageError(image, product.productId)

  const name = document.createElement('h2')
  name.textContent = product.name

  const description = document.createElement('p')
  description.textContent = product.description

  const category = document.createElement('p')
  category.textContent = `Category: ${product.category}`

  const price = document.createElement('p')
  price.className = 'price'
  price.textContent = `₹${product.price}`

  const stock = document.createElement('p')
  stock.textContent = `Available Stock: ${product.stock}`

  container.append(
    image,
    name,
    description,
    category,
    price,
    stock
  )
}

loadProductDetails()