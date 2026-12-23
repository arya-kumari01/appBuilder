import actions from '../config.json'
import { getProductImage } from '../lib/productImages.js'

// HTML elements
const productContainer = document.getElementById('productContainer')
const message = document.getElementById('message')
const searchInput = document.getElementById('searchInput')
const searchBtn = document.getElementById('searchBtn')

const productDetails = document.getElementById('productDetails')
const detailsContent = document.getElementById('detailsContent')

// Reusable GraphQL fragment
const PRODUCT_FIELDS = `
  fragment ProductFields on Product {
    productId
    name
    category
    price
  }
`

// GraphQL product listing query
const GET_PRODUCTS = `
  query SearchProducts($search: String) {
    products(search: $search) {
      ...ProductFields
      stock
    }
  }

  ${PRODUCT_FIELDS}
`

// GraphQL product details query
const GET_PRODUCT_DETAILS = `
  query GetProduct($id: String!) {
    product(productId: $id) {
      ...ProductFields
      description
      stock
    }
  }

  ${PRODUCT_FIELDS}
`

// Execute GraphQL request
async function executeGraphQL(query, variables = {}) {
  const response = await fetch(actions.graphql, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      query,
      variables
    })
  })

  const result = await response.json()

  if (!response.ok || result.errors?.length) {
    throw new Error(
      result.errors?.[0]?.message || 'GraphQL request failed'
    )
  }

  return result.data
}

// Load products
async function loadProducts() {
  message.textContent = 'Loading products...'
  productContainer.replaceChildren()
  productDetails.hidden = true

  try {
    const data = await executeGraphQL(GET_PRODUCTS, {
      search: searchInput.value.trim()
    })

    displayProducts(data.products)

    message.textContent =
      `${data.products.length} products found`

  } catch (error) {
    console.error('GraphQL loading error:', error)
    message.textContent = 'Unable to load products.'
  }
}

// Display product cards
function displayProducts(products) {
  productContainer.replaceChildren()

  if (!products.length) {
    message.textContent = 'No products found.'
    return
  }

  products.forEach(product => {
    const card = document.createElement('article')
    card.className = 'product-card'

    const image = document.createElement('img')
    image.src = getProductImage(product.productId)
    image.alt = product.name
    image.loading = 'lazy'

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
      loadProductDetails(product.productId)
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

// Fetch individual product details
async function loadProductDetails(productId) {
  productDetails.hidden = false
  detailsContent.replaceChildren()

  const loading = document.createElement('p')
  loading.textContent = 'Loading product details...'
  detailsContent.appendChild(loading)

  try {
    const data = await executeGraphQL(GET_PRODUCT_DETAILS, {
      id: productId
    })

    const product = data.product

    if (!product) {
      detailsContent.textContent = 'Product not found.'
      return
    }

    const heading = document.createElement('h3')
    heading.textContent = product.name

    const description = document.createElement('p')
    description.textContent = product.description || ''

    const category = document.createElement('p')
    category.textContent = `Category: ${product.category}`

    const price = document.createElement('p')
    price.textContent = `Price: ₹${product.price}`

    const stock = document.createElement('p')
    stock.textContent = `Stock: ${product.stock}`

    detailsContent.replaceChildren(
      heading,
      description,
      category,
      price,
      stock
    )

    productDetails.scrollIntoView({
      behavior: 'smooth',
      block: 'start'
    })

  } catch (error) {
    console.error('GraphQL details error:', error)
    detailsContent.textContent = 'Unable to load product details.'
  }
}

// Search button
searchBtn.addEventListener('click', loadProducts)

// Enter key search
searchInput.addEventListener('keydown', event => {
  if (event.key === 'Enter') {
    loadProducts()
  }
})

// Initial product loading
loadProducts()