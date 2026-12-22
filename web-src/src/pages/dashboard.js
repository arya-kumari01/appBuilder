import actions from '../config.json'
import { getToken, clearToken, redirectWithMessage, showFlashMessage } from '../lib/auth.js'

window.onload = async () => {
  const token = getToken()

  // Step 1: Check whether token exists
  if (!token) {
    redirectWithMessage('./login.html', 'Please login to view your dashboard.')
    return
  }

  const authMessage = document.getElementById('authMessage')
  const dashboardContent = document.body

  // Hide dashboard until token is validated
  dashboardContent.style.visibility = 'hidden'

  try {
    // Step 2: Validate JWT using backend action
    const response = await fetch(actions.validateToken, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-customer-token': `Bearer ${token}`
      }
    })

    const data = await response.json()

    // Step 3: Reject invalid or expired tokens
    if (!response.ok || data.valid !== true) {
      clearToken()
      redirectWithMessage('./login.html', 'Session expired or invalid. Please login again.')
      return
    }

    // Step 4: Show dashboard after successful validation
    dashboardContent.style.visibility = 'visible'
    showFlashMessage(authMessage)

    // Show product management link only to admins
    try {
      const payload = JSON.parse(
        atob(
          token.split('.')[1]
            .replace(/-/g, '+')
            .replace(/_/g, '/')
        )
      )

      if (payload.role === 'admin') {
        document.getElementById('adminNavigation').hidden = false
      }

    } catch (error) {
      console.error('Unable to read user role:', error)
    }

    // Step 5: Preserve logout functionality
    document.getElementById('logoutBtn').addEventListener('click', () => {
      clearToken()
      redirectWithMessage('./login.html', 'Logged out successfully.')
    })

  } catch (error) {
    console.error('Token validation request failed:', error)

    clearToken()
    redirectWithMessage('./login.html', 'Unable to verify your session. Please login again.')
  }
}