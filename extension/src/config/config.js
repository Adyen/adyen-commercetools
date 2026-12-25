import { loadConfig } from './config-loader.js'

let config

function getModuleConfig() {
  return {
    removeSensitiveData: _getValueOfBooleanFlag(
      config.removeSensitiveData,
      true,
    ),
    port: config.port,
    logLevel: config.logLevel,
    // If used for development purposes and for setup-resources command
    apiExtensionBaseUrl:
      process.env.CONNECT_SERVICE_URL ?? config.apiExtensionBaseUrl,
    keepAliveTimeout: !Number.isNaN(config.keepAliveTimeout)
      ? parseFloat(config.keepAliveTimeout, 10)
      : undefined,
    generateIdempotencyKey: _getValueOfBooleanFlag(
      config.generateIdempotencyKey,
      false,
    ),
  }
}

function _getValueOfBooleanFlag(value, defaultValue) {
  if (value === undefined) {
    return defaultValue
  }

  if (value === true || value === 'true') {
    return true
  }

  if (value === false || value === 'false') {
    return false
  }

  return defaultValue
}

function _validateAuthenticationConfig(ctpConfig) {
  // The setup command generates the missing credentials
  const isSetup = process.argv[3] === 'setupExtensionResources'
  if (!ctpConfig.authentication && !isSetup) {
    return 'The authentication setting is missing. Run "npm run setup-resources" to generate the credentials.'
  }

  if (ctpConfig.authentication) {
    if (
      ctpConfig.authentication.scheme?.toLowerCase() !== 'basic' ||
      !ctpConfig.authentication.username ||
      !ctpConfig.authentication.password
    ) {
      // scheme must be basic type, and username and password must be all provided if authentication object exists
      return 'Attributes (scheme, username or password) are missing in authentication setting.'
    }
    return null
  }
  return null
}

function getCtpConfig(ctpProjectKey) {
  const ctpConfig = config.commercetools[ctpProjectKey]
  if (!ctpConfig)
    throw new Error(
      `Configuration is not provided. Please update the configuration. ctpProjectKey: [${ctpProjectKey}]`,
    )
  const result = {
    clientId: ctpConfig.clientId,
    clientSecret: ctpConfig.clientSecret,
    projectKey: ctpProjectKey,
    apiUrl:
      ctpConfig.apiUrl || 'https://api.europe-west1.gcp.commercetools.com',
    authUrl:
      ctpConfig.authUrl || 'https://auth.europe-west1.gcp.commercetools.com',
  }
  if (ctpConfig.authentication) {
    result.authentication = {
      scheme: ctpConfig.authentication.scheme,
      username: ctpConfig.authentication.username,
      password: ctpConfig.authentication.password,
    }
  }
  return result
}

function setAuthentication(ctpProjectKey, authentication) {
  config.commercetools[ctpProjectKey].authentication = authentication
}

function getAdyenConfig(adyenMerchantAccount) {
  const adyenConfig = config.adyen[adyenMerchantAccount]
  if (!adyenConfig)
    throw new Error(
      `Configuration for adyenMerchantAccount is not provided. Please update the configuration: ${JSON.stringify(
        adyenMerchantAccount,
      )}`,
    )
  return {
    apiKey: adyenConfig.apiKey,
    apiBaseUrl: adyenConfig.apiBaseUrl || 'https://checkout-test.adyen.com/v71',
    clientKey: adyenConfig.clientKey || '', // used only for development purposes,
    paypalMerchantId: adyenConfig.paypalMerchantId || '',
    donationAccount: adyenConfig.donationAccount || '',
  }
}

function getAllCtpProjectKeys() {
  return Object.keys(config.commercetools)
}

function getAllAdyenMerchantAccounts() {
  return Object.keys(config.adyen)
}

function getAdyenPaymentMethodsToNames() {
  return {
    scheme: { en: 'Credit Card' },
    pp: { en: 'PayPal' },
    klarna: { en: 'Klarna' },
    affirm: { en: 'Affirm' },
    gpay: { en: 'Google Pay' },
    ...(config.adyenPaymentMethodsToNames || {}),
  }
}

function loadAndValidateConfig() {
  config = loadConfig()

  const numberOfCtpConfigs = Object.keys(config.commercetools).length
  const numberOfAdyenConfigs = Object.keys(config.adyen).length
  if (numberOfCtpConfigs === 0)
    throw new Error(
      'Please add at least one commercetools project to the config',
    )
  if (numberOfAdyenConfigs === 0)
    throw new Error(
      'Please add at least one Adyen merchant account to the config',
    )

  for (const [ctpProjectKey, ctpConfig] of Object.entries(
    config.commercetools,
  )) {
    if (!ctpConfig.clientId || !ctpConfig.clientSecret)
      throw new Error(
        `[${ctpProjectKey}]: CTP project credentials are missing. ` +
          'Please verify that all projects have projectKey, clientId and clientSecret',
      )
    const errorMessage = _validateAuthenticationConfig(ctpConfig)
    if (errorMessage) {
      throw new Error(
        `Authentication is not properly configured. Please update the configuration. error : [${errorMessage}] 
        ctpProjectKey: [${ctpProjectKey}]`,
      )
    }
  }
}

loadAndValidateConfig()

export default {
  getModuleConfig,
  getCtpConfig,
  setAuthentication,
  getAdyenConfig,
  getAllCtpProjectKeys,
  getAllAdyenMerchantAccounts,
  getAdyenPaymentMethodsToNames,
}
