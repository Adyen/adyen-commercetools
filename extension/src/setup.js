import config from './config/config.js'
import ctpClientBuilder from './ctp.js'
import utils from './utils.js'
import { ensureResources } from './config/init/ensure-resources.js'
import { generateMissingCredentials } from './config/init/ensure-credentials.js'
import { generateBasicAuthorizationHeaderValue } from './validator/authentication.js'

const logger = utils.getLogger()

async function setupExtensionResources(apiExtensionBaseUrl) {
  const moduleConfig = config.getModuleConfig()
  const ctpProjectKeys = config.getAllCtpProjectKeys()
  const adyenMerchantAccounts = config.getAllAdyenMerchantAccounts()

  const generatedCredentials = await generateMissingCredentials()
  for (const [ctpProjectKey, authentication] of Object.entries(
    generatedCredentials,
  ))
    // Printed before the resources are created and without the logger, because a failed setup
    // or a high logLevel would hide the only copy of the credentials
    console.log(
      `Credentials were generated for the commercetools project [${ctpProjectKey}]. Add them to ` +
        `ADYEN_INTEGRATION_CONFIG as commercetools.${ctpProjectKey}.authentication before you start the module: ` +
        JSON.stringify(authentication),
    )

  await Promise.all(
    ctpProjectKeys.map(async (ctpProjectKey) => {
      const ctpConfig = config.getCtpConfig(ctpProjectKey)
      const ctpClient = await ctpClientBuilder.get(ctpConfig)
      await ensureResources(
        ctpClient,
        ctpConfig.projectKey,
        apiExtensionBaseUrl || moduleConfig.apiExtensionBaseUrl,
        generateBasicAuthorizationHeaderValue(ctpConfig.projectKey),
      )
    }),
  )

  logger.info(
    `Configured commercetools project keys are: ${JSON.stringify(
      ctpProjectKeys,
    )}. ` +
      `Configured adyen merchant accounts are: ${JSON.stringify(
        adyenMerchantAccounts,
      )}`,
  )
}

export { setupExtensionResources }
