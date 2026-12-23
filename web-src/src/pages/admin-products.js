import actions from '../config.json'
import {
  getToken,
  clearToken,
  redirectWithMessage
} from '../lib/auth.js'

// Mirrors the backend rules in actions/bulkIngestProducts so mistakes are
// reported clearly before anything is sent. The server still validates.
function validateBulkProducts(products) {
  if (products.length > 100) {
    return 'You can upload at most 100 products at once.'
  }

  const seen = new Set()

  for (let i = 0; i < products.length; i++) {
    const p = products[i]
    const label = `Product ${i + 1}`

    if (!p || typeof p !== 'object' || Array.isArray(p)) {
      return `${label}: must be an object.`
    }

    if (
      typeof p.productId !== 'string' ||
      !/^[A-Za-z0-9_-]{1,40}$/.test(p.productId)
    ) {
      return `${label}: productId must be 1-40 characters (letters, numbers, - or _).`
    }

    if (seen.has(p.productId)) {
      return `${label}: duplicate productId "${p.productId}" in the file.`
    }
    seen.add(p.productId)

    const id = `${label} (${p.productId})`

    if (typeof p.name !== 'string' || !p.name.trim()) {
      return `${id}: name is required.`
    }
    if (typeof p.description !== 'string') {
      return `${id}: description must be text.`
    }
    if (typeof p.category !== 'string' || !p.category.trim()) {
      return `${id}: category is required.`
    }
    if (typeof p.price !== 'number' || !Number.isFinite(p.price) || p.price < 0) {
      return `${id}: price must be a number, 0 or more.`
    }
    if (!Number.isSafeInteger(p.stock) || p.stock < 0) {
      return `${id}: stock must be a whole number, 0 or more.`
    }
    if (typeof p.imageUrl !== 'string') {
      return `${id}: imageUrl must be text.`
    }
  }

  return null
}

window.onload = async () => {
  const token = getToken()

  const authMessage = document.getElementById('authMessage')
  const adminContent = document.getElementById('adminContent')
  const uploadMessage = document.getElementById('uploadMessage')
  const uploadBtn = document.getElementById('uploadBtn')
  const productFile = document.getElementById('productFile')

  // Step 1: Check login
  if (!token) {
    redirectWithMessage(
      './login.html',
      'Please login first.'
    )
    return
  }

  // Step 2: Verify JWT and admin role
  try {
    const response = await fetch(actions.validateToken, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-customer-token': `Bearer ${token}`
      }
    })

    const data = await response.json()

    if (!response.ok || data.valid !== true) {
      clearToken()
      redirectWithMessage(
        './login.html',
        'Invalid or expired session.'
      )
      return
    }

    // UI role check only. Backend must enforce admin permissions.
    const payload = JSON.parse(
      atob(
        token.split('.')[1]
          .replace(/-/g, '+')
          .replace(/_/g, '/')
      )
    )

    if (payload.role !== 'admin') {
      authMessage.textContent =
        'Access denied. Administrator only.'
      return
    }

    authMessage.textContent = 'Administrator verified.'
    adminContent.hidden = false

  } catch (error) {
    console.error('Admin authentication failed:', error)
    authMessage.textContent =
      'Unable to verify administrator access.'
    return
  }

  // Step 3: Upload products
  uploadBtn.addEventListener('click', async () => {
    const file = productFile.files[0]

    if (!file) {
      uploadMessage.textContent =
        'Please select a JSON file.'
      return
    }

    uploadBtn.disabled = true
    uploadMessage.textContent = 'Uploading products...'

    try {
      const products = JSON.parse(await file.text())

      if (!Array.isArray(products) || products.length === 0) {
        throw new Error('JSON must contain a non-empty product array.')
      }

      const problem = validateBulkProducts(products)

      if (problem) {
        throw new Error(problem)
      }

      const response = await fetch(actions.bulkIngestProducts, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-customer-token': `Bearer ${getToken()}`
        },
        body: JSON.stringify({ products })
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Upload failed.')
      }

      uploadMessage.textContent =
        `${products.length} products submitted successfully.`

    } catch (error) {
      console.error('Product upload error:', error)
      uploadMessage.textContent = error.message

    } finally {
      uploadBtn.disabled = false
    }
  })

  // DOWNLOAD SAMPLE JSON
  const SAMPLE_PRODUCTS = [
    {
      productId: 'SAMPLE-MUG-001',
      name: 'Sample Ceramic Mug',
      description: 'A glossy 350 ml ceramic mug, ideal for coffee or tea.',
      category: 'Ceramic',
      price: 399,
      stock: 25,
      imageUrl: '/images/sample-ceramic-mug.jpg'
    }
  ]

  document
    .getElementById('downloadSampleBtn')
    .addEventListener('click', () => {
      const blob = new Blob(
        [JSON.stringify(SAMPLE_PRODUCTS, null, 2)],
        { type: 'application/json' }
      )
      const url = URL.createObjectURL(blob)

      const link = document.createElement('a')
      link.href = url
      link.download = 'sample-products.json'
      document.body.appendChild(link)
      link.click()
      link.remove()

      URL.revokeObjectURL(url)
    })

  // ADD PRODUCT
  const addForm = document.getElementById('addProductForm')
  const addMessage = document.getElementById('addMessage')

  addForm.addEventListener('submit', async (event) => {
    event.preventDefault()

    const product = {
      productId: document.getElementById('addId').value.trim(),
      name: document.getElementById('addName').value.trim(),
      description: document.getElementById('addDescription').value.trim(),
      category: document.getElementById('addCategory').value.trim(),
      price: Number(document.getElementById('addPrice').value),
      stock: Number(document.getElementById('addStock').value),
      imageUrl: document.getElementById('addImage').value.trim()
    }

    addMessage.textContent = 'Adding product...'

    try {
      const response = await fetch(actions.addProduct, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-customer-token': `Bearer ${getToken()}`
        },
        body: JSON.stringify({ product })
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Failed to add product')
      }

      addMessage.textContent = 'Product added successfully!'
      addForm.reset()

    } catch (error) {
      addMessage.textContent = error.message
    }
  })

  // UPDATE PRODUCT
  const updateForm = document.getElementById('updateProductForm')
  const updateMessage = document.getElementById('updateMessage')

  updateForm.addEventListener('submit', async (event) => {
    event.preventDefault()

    const productId = document.getElementById('updateId').value.trim()

    const name = document.getElementById('updateName').value.trim()
    const price = document.getElementById('updatePrice').value
    const stock = document.getElementById('updateStock').value

    const updates = {}

    if (name) {
      updates.name = name
    }

    if (price !== '') {
      updates.price = Number(price)
    }

    if (stock !== '') {
      updates.stock = Number(stock)
    }

    if (Object.keys(updates).length === 0) {
      updateMessage.textContent = 'Enter at least one field to update.'
      return
    }

    updateMessage.textContent = 'Updating product...'

    try {
      const response = await fetch(actions.updateProduct, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-customer-token': `Bearer ${getToken()}`
        },
        body: JSON.stringify({
          productId,
          updates
        })
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Failed to update product')
      }

      updateMessage.textContent = 'Product updated successfully!'
      updateForm.reset()

    } catch (error) {
      console.error('Update product error:', error)
      updateMessage.textContent = error.message
    }
  })

  // DELETE PRODUCT
  const deleteForm = document.getElementById('deleteProductForm')
  const deleteMessage = document.getElementById('deleteMessage')

  deleteForm.addEventListener('submit', async (event) => {
    event.preventDefault()

    const productId = document.getElementById('deleteId').value.trim()

    if (!productId) {
      deleteMessage.textContent = 'Please enter a Product ID.'
      return
    }

    // Confirm before permanently deleting
    const confirmed = window.confirm(
      `Are you sure you want to delete product ${productId}?`
    )

    if (!confirmed) {
      return
    }

    deleteMessage.textContent = 'Deleting product...'

    try {
      const response = await fetch(actions.deleteProduct, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-customer-token': `Bearer ${getToken()}`
        },
        body: JSON.stringify({
          productId
        })
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Failed to delete product')
      }

      deleteMessage.textContent = 'Product deleted successfully!'
      deleteForm.reset()

    } catch (error) {
      console.error('Delete product error:', error)
      deleteMessage.textContent = error.message
    }
  })
}