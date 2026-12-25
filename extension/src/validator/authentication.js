import { timingSafeEqual } from 'crypto'
import config from '../config/config.js'

function getStoredCredential(ctpProjectKey) {
  let ctpConfig
  try {
    ctpConfig = config.getCtpConfig(ctpProjectKey)
  } catch {
    // The project key is not configured, so there is no credential to compare against.
    // Returning null (instead of throwing) lets the caller treat it as "no credential"
    // and surface the normal validation error rather than an unexpected internal error.
    return null
  }
  let storedCredential = null
  if (ctpConfig.authentication) {
    storedCredential = {
      username: ctpConfig.authentication.username,
      password: ctpConfig.authentication.password,
    }
  }
  return storedCredential
}

function hasValidAuthorizationHeader(storedCredential, authTokenString) {
  if (!authTokenString || authTokenString.indexOf(' ') < 0) return false

  // Split on a space, the original auth looks like  "Basic *********" and we need the 2nd part
  const encodedAuthToken = authTokenString.split(' ')

  // create a buffer and tell it the data coming in is base64
  const decodedAuthToken = Buffer.from(encodedAuthToken[1], 'base64').toString()

  // Only the first colon separates the username, the password can contain further colons
  const [username, ...passwordParts] = decodedAuthToken.split(':')
  const password = passwordParts.join(':')

  // Constant-time comparison so the endpoint does not leak the configured credentials
  // through response timing.
  return (
    _safeEquals(storedCredential.username, username) &&
    _safeEquals(storedCredential.password, password)
  )
}

function _safeEquals(expected, actual) {
  const expectedBuffer = Buffer.from(String(expected), 'utf8')
  const actualBuffer = Buffer.from(String(actual), 'utf8')
  if (expectedBuffer.length !== actualBuffer.length) return false
  return timingSafeEqual(expectedBuffer, actualBuffer)
}

function getAuthorizationRequestHeader(request) {
  // AWS Lambda events can keep the original case of the header names
  const headers = request?.headers ?? {}
  const name = Object.keys(headers).find(
    (key) => key.toLowerCase() === 'authorization',
  )
  return headers[name]
}

function generateBasicAuthorizationHeaderValue(ctpProjectKey) {
  const ctpConfig = config.getCtpConfig(ctpProjectKey)
  if (
    ctpConfig?.authentication?.username &&
    ctpConfig?.authentication?.password
  ) {
    const username = ctpConfig.authentication.username
    const password = ctpConfig.authentication.password

    const decodedAuthToken = `${username}:${password}`
    return `Basic ${Buffer.from(decodedAuthToken).toString('base64')}`
  }
  return null
}

export {
  hasValidAuthorizationHeader,
  getAuthorizationRequestHeader,
  generateBasicAuthorizationHeaderValue,
  getStoredCredential,
}
