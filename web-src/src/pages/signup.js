import actions from '../config.json'
import { getToken, redirectWithMessage, showFlashMessage } from '../lib/auth.js'

window.onload = () => {
  // Already logged in: go straight to the dashboard
  if (getToken()) {
    window.location.replace('./dashboard.html')
    return
  }

  const authMessage = document.getElementById('authMessage')
  showFlashMessage(authMessage)

  document.getElementById('signupForm').addEventListener('submit', async (event) => {
    event.preventDefault()
    authMessage.textContent = ''

    const name = document.getElementById('signupName').value.trim()
    const email = document.getElementById('signupEmail').value.trim()
    const password = document.getElementById('signupPassword').value

    try {
      const response = await fetch(actions.signup, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ name, email, password })
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Signup failed')
      }

      document.getElementById('signupForm').reset()

      redirectWithMessage('./login.html', 'Registration successful! Please login.')
    } catch (error) {
      authMessage.textContent = error.message
    }
  })
}
