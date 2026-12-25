process.env.ADYEN_INTEGRATION_CONFIG = JSON.stringify({
  commercetools: {
    ctpProjectKey1: {
      clientId: 'clientId',
      clientSecret: 'clientSecret',
      authentication: { scheme: 'basic', username: 'user', password: 'pass' },
    },
    ctpProjectKey2: {
      clientId: 'clientId2',
      clientSecret: 'clientSecret2',
      authentication: { scheme: 'basic', username: 'user', password: 'pass' },
    },
    ctpProjectKey3: {
      clientId: 'clientId3',
      clientSecret: 'clientSecret3',
      authentication: { scheme: 'basic', username: 'user', password: 'pass' },
    },
  },
  adyen: {
    adyenMerchantAccount1: {
      apiKey: 'apiKey',
      clientKey: 'clientKey',
    },
    adyenMerchantAccount2: {
      apiKey: 'apiKey2',
      clientKey: 'clientKey2',
    },
    adyenMerchantAccount3: {
      apiKey: 'apiKey3',
      clientKey: 'clientKey3',
    },
  },
  logLevel: 'DEBUG',
})
