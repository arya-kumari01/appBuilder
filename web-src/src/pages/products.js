import actions from '../config.json'
import { getProductImage, handleImageError } from '../lib/productImages.js'
import { initSiteNav } from '../lib/siteNav.js'

initSiteNav()

// Pagination settings
let currentPage = 1
let totalPages = 1
const pageSize = 6

// HTML elements
const productContainer = document.getElementById('productContainer')
const message = document.getElementById('message')
const pageInfo = document.getElementById('pageInfo')

const searchInput = document.getElementById('searchInput')
const categoryFilter = document.getElementById('categoryFilter')
const sortFilter = document.getElementById('sortFilter')

const prevBtn = document.getElementById('prevBtn')
const nextBtn = document.getElementById('nextBtn')
const searchBtn = document.getElementById('searchBtn')

// Step 1: Fetch products from App Builder
async function loadProducts() {
  message.textContent = 'Loading products...'
  productContainer.replaceChildren()

  const [sortBy, sortOrder] = sortFilter.value.split('-')

  try {
    const response = await fetch(actions.getProducts, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        search: searchInput.value.trim(),
        category: categoryFilter.value,
        sortBy: sortBy,
        sortOrder: sortOrder,
        page: currentPage,
        limit: pageSize
      })
    })

    const data = await response.json()

    if (!response.ok || data.success !== true) {
      throw new Error(data.error || 'Failed to load products')
    }

    totalPages = Math.max(1, data.pagination.totalPages)

    displayProducts(data.products)

    pageInfo.textContent = `Page ${currentPage} of ${totalPages}`

    prevBtn.disabled = currentPage <= 1
    nextBtn.disabled = currentPage >= totalPages

    message.textContent =
      `${data.pagination.totalProducts} products found`

  } catch (error) {
    console.error('Product loading error:', error)
    message.textContent = 'Unable to load products.'
    prevBtn.disabled = true
    nextBtn.disabled = true
  }
}

function displayProducts(products) {
  productContainer.replaceChildren()

  if (!Array.isArray(products) || products.length === 0) {
    message.textContent = 'No products found.'
    return
  }

  products.forEach(product => {
    const card = document.createElement('article')
    card.className = 'product-card'

    const image = document.createElement('img')
    image.src = getProductImage(product.productId, product.imageUrl)
    image.alt = product.name
    image.loading = 'lazy'

    image.onerror = () => handleImageError(image, product.productId)

    const name = document.createElement('h3')
    name.textContent = product.name

    const category = document.createElement('p')
    category.textContent = `Category: ${product.category}`

    const price = document.createElement('p')
    price.className = 'price'
    price.textContent = `₹${product.price}`

    const stock = document.createElement('p')
    stock.textContent = `Stock: ${product.stock}`

    const detailsBtn = document.createElement('button')
    detailsBtn.type = 'button'
    detailsBtn.textContent = 'View Details'

    detailsBtn.addEventListener('click', () => {
      window.location.href =
        `./product-details.html?id=${encodeURIComponent(product.productId)}`
    })

    card.append(
      image,
      name,
      category,
      price,
      stock,
      detailsBtn
    )

    productContainer.appendChild(card)
  })
}

// Search products
searchBtn.addEventListener('click', () => {
  currentPage = 1
  loadProducts()
})

searchInput.addEventListener('keydown', event => {
  if (event.key === 'Enter') {
    currentPage = 1
    loadProducts()
  }
})

// Filter by category
categoryFilter.addEventListener('change', () => {
  currentPage = 1
  loadProducts()
})

// Sort products
sortFilter.addEventListener('change', () => {
  currentPage = 1
  loadProducts()
})

// Previous page
prevBtn.addEventListener('click', () => {
  if (currentPage > 1) {
    currentPage--
    loadProducts()
  }
})

// Next page
nextBtn.addEventListener('click', () => {
  if (currentPage < totalPages) {
    currentPage++
    loadProducts()
  }
})

// Load products when the page opens
loadProducts()
