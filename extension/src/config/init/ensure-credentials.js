import { randomBytes } from 'crypto'
import config from '../config.js'
import ctpClientBuilder from '../../ctp.js'
import utils from '../../utils.js'

/**
 * Generates basic authentication credentials for every commercetools project that has none.
 * Fails if the API extension of such a project already sends credentials, because replacing them
 * would make the running extension module reject every request.
 * @returns {Promise<Object>} generated `authentication` settings by commercetools project key
 */
async function generateMissingCredentials() {
  const ctpProjectKeys = config
    .getAllCtpProjectKeys()
    .filter((key) => !config.getCtpConfig(key).authentication)

  // On commercetools Connect the setup runs as a deployment script that can not add the
  // credentials to the configuration of the module, so generated credentials would be lost.
  if (ctpProjectKeys.length > 0 && process.env.CONNECT_SERVICE_URL)
    throw new Error(
      `The authentication setting of the commercetools projects [${ctpProjectKeys.join(', ')}] is missing. ` +
        'Add it to ADYEN_INTEGRATION_CONFIG before you deploy to commercetools Connect.',
    )

  // All projects are checked before the first credentials are generated
  const hasCredentials = await Promise.all(
    ctpProjectKeys.map(_hasApiExtensionCredentials),
  )
  const conflictingKeys = ctpProjectKeys.filter((_, i) => hasCredentials[i])
  if (conflictingKeys.length > 0)
    throw new Error(
      `The authentication setting of the commercetools projects [${conflictingKeys.join(', ')}] is missing, ` +
        'but their API extension already sends credentials. Nothing was changed. Add the credentials ' +
        'to ADYEN_INTEGRATION_CONFIG. If they are lost, add new ones.',
    )

  return Object.fromEntries(
    ctpProjectKeys.map((key) => {
      const authentication = {
        scheme: 'basic',
        username: 'commercetools',
        password: randomBytes(32).toString('base64url'),
      }
      config.setAuthentication(key, authentication)
      return [key, authentication]
    }),
  )
}

async function _hasApiExtensionCredentials(ctpProjectKey) {
  const { key } = await utils.readAndParseJsonFile(
    'resources/api-extension.json',
  )
  const ctpClient = await ctpClientBuilder.get(
    config.getCtpConfig(ctpProjectKey),
  )
  try {
    const { body } = await ctpClient.fetchByKey(
      ctpClient.builder.extensions,
      key,
    )
    return body.destination.authentication?.type === 'AuthorizationHeader'
  } catch (err) {
    if (err.statusCode === 404) return false
    throw err
  }
}

export { generateMissingCredentials }
