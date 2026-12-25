process.env.ADYEN_INTEGRATION_CONFIG = JSON.stringify({
  commercetools: {
    ctpProjectKey1: {
      clientId: 'clientId',
      clientSecret: 'clientSecret',
      // required by the extension module, which the test utils import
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
      secretHmacKey: 'secretHmacKey',
      notificationBaseUrl: 'https://test-notification',
    },
    adyenMerchantAccount2: {
      apiKey: 'apiKey2',
      clientKey: 'clientKey2',
      secretHmacKey: 'secretHmacKey',
    },
  },
  logLevel: 'DEBUG',
})
