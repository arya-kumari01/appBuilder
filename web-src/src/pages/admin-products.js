import actions from '../config.json'
import {
  getToken,
  clearToken,
  redirectWithMessage
} from '../lib/auth.js'

// Same rule as the backend: https:// URL (up to 500 characters), a legacy
// "/images/<file>" path, or empty (no image).
function isValidImageUrl(value) {
  if (typeof value !== 'string' || value.length > 500) return false
  if (value === '') return true
  if (/^\/images\/[A-Za-z0-9._-]+$/.test(value)) return true
  if (/\s/.test(value)) return false

  try {
    const url = new URL(value)
    return url.protocol === 'https:' && url.hostname.length > 0
  } catch {
    return false
  }
}

window.onload = async () => {
  const token = getToken()

  const authMessage = document.getElementById('authMessage')
  const adminContent = document.getElementById('adminContent')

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

    if (!isValidImageUrl(product.imageUrl)) {
      addMessage.textContent = 'Image URL must be an https:// link (up to 500 characters), or left empty.'
      return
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
    const imageUrl = document.getElementById('updateImage').value.trim()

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

    if (imageUrl) {
      if (!isValidImageUrl(imageUrl)) {
        updateMessage.textContent = 'Image URL must be an https:// link (up to 500 characters).'
        return
      }

      updates.imageUrl = imageUrl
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