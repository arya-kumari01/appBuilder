import { getToken, clearToken, redirectWithMessage } from './auth.js'

// Wires up the shared top navigation bar:
// - Admin link only for admins (role read from the JWT; the backend re-checks it on every call)
// - Logout when signed in, Login when not
export function initSiteNav () {
  const token = getToken()
  const adminItem = document.getElementById('navAdmin')
  const logoutItem = document.getElementById('navLogout')
  const loginItem = document.getElementById('navLogin')
  if (!logoutItem || !loginItem) return

  if (!token) {
    loginItem.hidden = false
    return
  }

  logoutItem.hidden = false

  try {
    const payload = JSON.parse(
      atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))
    )
    if (payload.role === 'admin' && adminItem) adminItem.hidden = false
  } catch (error) {
    console.error('Unable to read user role:', error)
  }

  logoutItem.querySelector('button').addEventListener('click', () => {
    clearToken()
    redirectWithMessage('./login.html', 'Logged out successfully.')
  })
}
