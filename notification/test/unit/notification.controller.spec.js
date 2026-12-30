import sinon from 'sinon'
import lodash from 'lodash'
import VError from 'verror'
import { expect } from 'chai'
import config from '../../src/config/config.js'
import { handleNotification } from '../../src/api/notification/notification.controller.js'
import notificationHandler from '../../src/handler/notification/notification.handler.js'
import utils from '../../src/utils/commons.js'
import { getLogger } from '../../src/utils/logger.js'
import ctpClientMock from './ctp-client-mock.js'
import ctp from '../../src/utils/ctp.js'
import {
  buildMockErrorFromConcurrentModificationException,
  createBasicAuthHeader,
} from '../test-utils.js'
import { UnauthorizedError } from '../../src/utils/error-utils.js'

const { cloneDeep } = lodash
const logger = getLogger()
const sandbox = sinon.createSandbox()

describe('notification controller', () => {
  const commercetoolsProjectKey = config.getAllCtpProjectKeys()[0]
  const ctpConfig = config.getCtpConfig(commercetoolsProjectKey)
  const mockNotificationJson = {
    live: 'false',
    notificationItems: [
      {
        NotificationRequestItem: {
          amount: {
            currency: 'EUR',
            value: 10100,
          },
          additionalData: {
            key: 'value',
            key2: 'value2',
          },
          eventCode: 'AUTHORISATION',
          eventDate: '2019-01-30T18:16:22+01:00',
          merchantAccountCode: 'YOUR_MERCHANT_ACCOUNT',
          merchantReference: '8313842560770001',
          operations: ['CANCEL', 'CAPTURE', 'REFUND'],
          paymentMethod: 'visa',
          pspReference: 'test_AUTHORISATION_1',
          success: 'true',
        },
      },
    ],
  }

  let originalCollectRequestDataFn
  let originalLogErrorFn

  before(() => {
    originalCollectRequestDataFn = utils.collectRequestData
    originalLogErrorFn = logger.error
  })

  afterEach(() => {
    utils.collectRequestData = originalCollectRequestDataFn
    logger.error = originalLogErrorFn
    sandbox.restore()
  })

  it(
    'when request does not contain ctProjectKey, ' +
      'it should log error and return "accepted" status',
    async () => {
      // prepare:
      const requestMock = {
        method: 'POST',
        url: '/',
      }
      const responseMock = {
        writeHead: () => {},
        end: () => {},
      }
      const responseWriteHeadSpy = sandbox.spy(responseMock, 'writeHead')
      const responseEndSpy = sandbox.spy(responseMock, 'end')
      const notificationJson = cloneDeep(mockNotificationJson)
      utils.collectRequestData = () => JSON.stringify(notificationJson)

      const loggerMock = {
        error: sinon.spy(),
        debug: sinon.spy(),
      }

      // test:
      await handleNotification(requestMock, responseMock, loggerMock)
      const { cause } = loggerMock.error.firstCall.args[0]
      // expect:
      expect(responseWriteHeadSpy.firstCall.firstArg).to.equal(200)
      expect(loggerMock.error.calledOnce).to.be.true
      expect(responseEndSpy.firstCall.firstArg).to.equal(
        JSON.stringify({ notificationResponse: '[accepted]' }),
      )
      expect(cause.message).to.equal(
        'Notification can not be processed as "metadata.ctProjectKey" was not found on the notification, ' +
          'nor the path is containing the commercetools project key, ' +
          'nor "ctpProjectKey" is configured for the Adyen merchant account.',
      )
    },
  )

  it(
    'when a generic pending notification has no additionalData and the path has no project key, ' +
      'it should resolve the project from the "ctpProjectKey" of the Adyen merchant account',
    async () => {
      // prepare:
      const requestMock = {
        method: 'POST',
        url: '/',
        headers: {},
      }
      const responseMock = {
        writeHead: () => {},
        end: () => {},
      }
      const responseWriteHeadSpy = sandbox.spy(responseMock, 'writeHead')
      const responseEndSpy = sandbox.spy(responseMock, 'end')
      const notificationJson = cloneDeep(mockNotificationJson)
      const notificationRequestItem =
        notificationJson.notificationItems[0].NotificationRequestItem
      notificationRequestItem.eventCode = 'PENDING'
      delete notificationRequestItem.additionalData
      utils.collectRequestData = () => JSON.stringify(notificationJson)

      const getCtpConfigStub = sandbox
        .stub(config, 'getCtpConfig')
        .callsFake(() => ctpConfig)
      sandbox.stub(config, 'getAdyenConfig').callsFake(() => ({
        enableHmacSignature: false,
        enableBasicAuth: false,
        ctpProjectKey: commercetoolsProjectKey,
      }))
      const processNotificationStub = sandbox
        .stub(notificationHandler, 'processNotification')
        .resolves()

      const loggerMock = {
        error: sinon.spy(),
        debug: sinon.spy(),
      }

      // test:
      await handleNotification(requestMock, responseMock, loggerMock)

      // expect:
      sinon.assert.calledWith(getCtpConfigStub, commercetoolsProjectKey)
      sinon.assert.calledWithMatch(processNotificationStub, {
        ctpProjectConfig: ctpConfig,
      })
      expect(loggerMock.error.called).to.be.false
      expect(responseWriteHeadSpy.firstCall.firstArg).to.equal(200)
      expect(responseEndSpy.firstCall.firstArg).to.equal(
        JSON.stringify({ notificationResponse: '[accepted]' }),
      )
    },
  )

  it('when adyenMerchantAccount is not configured, it should log error and return "accepted" status', async () => {
    // prepare:
    const requestMock = {
      method: 'POST',
      url: '/',
    }
    const responseMock = {
      writeHead: () => {},
      end: () => {},
    }
    const responseWriteHeadSpy = sandbox.spy(responseMock, 'writeHead')
    const responseEndSpy = sandbox.spy(responseMock, 'end')

    const notificationJson = cloneDeep(mockNotificationJson)
    notificationJson.notificationItems[0].NotificationRequestItem.additionalData =
      {
        'metadata.ctProjectKey': 'testKey',
      }
    notificationJson.notificationItems[0].NotificationRequestItem.merchantAccountCode =
      'nonExistingMerchantAccount'
    utils.collectRequestData = () => JSON.stringify(notificationJson)

    const configGetCtpConfigSpy = sandbox
      .stub(config, 'getCtpConfig')
      .callsFake(() => ({}))
    config.getCtpConfig = configGetCtpConfigSpy

    const loggerMock = {
      error: sinon.spy(),
      debug: sinon.spy(),
    }

    // test:
    await handleNotification(requestMock, responseMock, loggerMock)
    const { cause } = loggerMock.error.firstCall.args[0]
    // expect:
    expect(responseWriteHeadSpy.firstCall.firstArg).to.equal(200)
    expect(loggerMock.error.calledOnce).to.be.true
    expect(responseEndSpy.firstCall.firstArg).to.equal(
      JSON.stringify({ notificationResponse: '[accepted]' }),
    )
    expect(cause.message).to.equal(
      // eslint-disable-next-line @stylistic/js/max-len
      'Configuration for adyenMerchantAccount is not provided. Please update the configuration: "nonExistingMerchantAccount"',
    )
  })

  it('when commercetools project is not configured, it should log error and return "accepted" status', async () => {
    // prepare:
    const requestMock = {
      method: 'POST',
      url: '/',
    }
    const responseMock = {
      writeHead: () => {},
      end: () => {},
    }
    const responseWriteHeadSpy = sandbox.spy(responseMock, 'writeHead')
    const responseEndSpy = sandbox.spy(responseMock, 'end')
    const notificationJson = cloneDeep(mockNotificationJson)
    notificationJson.notificationItems[0].NotificationRequestItem.additionalData =
      {
        'metadata.ctProjectKey': 'nonExistingCtpProjectKey',
      }
    utils.collectRequestData = () => JSON.stringify(notificationJson)

    const loggerMock = {
      error: sinon.spy(),
      debug: sinon.spy(),
    }

    // test:
    await handleNotification(requestMock, responseMock, loggerMock)

    const { cause } = loggerMock.error.firstCall.args[0]
    // expect:
    expect(responseWriteHeadSpy.firstCall.firstArg).to.equal(200)
    expect(loggerMock.error.calledOnce).to.be.true
    expect(responseEndSpy.firstCall.firstArg).to.equal(
      JSON.stringify({ notificationResponse: '[accepted]' }),
    )

    expect(cause.message).to.equal(
      'Configuration is not provided. Please update the configuration. ctpProjectKey: ["nonExistingCtpProjectKey"]',
    )
  })

  it(
    'when concurrent modification exception occur during fetching from CTP and retry fails, ' +
      'it should return 500 HTTP response and log error',
    async () => {
      // prepare:
      const paymentMock = await utils.readAndParseJsonFile(
        'test/resources/payment-credit-card.json',
      )
      const requestMock = {
        method: 'POST',
        url: '/',
        headers: { authorization: createBasicAuthHeader('user', 'pass') },
      }
      const responseMock = {
        writeHead: () => {},
        end: () => {},
      }
      const ctpClient = ctpClientMock.get(ctpConfig)
      const modifiedPaymentMock = cloneDeep(paymentMock)
      sandbox.stub(ctpClient, 'fetchByKeys').callsFake(() => ({
        body: { results: [modifiedPaymentMock] },
      }))
      sandbox.stub(ctpClient, 'fetchById').callsFake(() => ({
        body: modifiedPaymentMock,
      }))
      sandbox.stub(ctpClient, 'update').callsFake(async () => {
        throw await buildMockErrorFromConcurrentModificationException()
      })
      ctp.get = () => ctpClient

      const responseWriteHeadSpy = sandbox.spy(responseMock, 'writeHead')
      const responseEndSpy = sandbox.spy(responseMock, 'end')
      const notificationJson = mockNotificationJson
      utils.collectRequestData = () => JSON.stringify(notificationJson)

      const loggerMock = {
        error: sinon.spy(),
        debug: sinon.spy(),
        child: logger.child.bind(logger),
      }

      notificationJson.notificationItems[0].NotificationRequestItem.additionalData =
        {
          'metadata.ctProjectKey': 'testKey',
        }

      const configGetCtpConfigSpy = sandbox
        .stub(config, 'getCtpConfig')
        .callsFake(() => ({}))
      config.getCtpConfig = configGetCtpConfigSpy

      const configGetAdyenConfigSpy = sandbox
        .stub(config, 'getAdyenConfig')
        .callsFake(() => ({
          enableHmacSignature: false,
          enableBasicAuth: true,
          authentication: {
            scheme: 'basic',
            username: 'user',
            password: 'pass',
          },
        }))
      config.getAdyenConfig = configGetAdyenConfigSpy

      // test:
      await handleNotification(requestMock, responseMock, loggerMock)
      const { cause } = loggerMock.error.firstCall.args[0]

      expect(loggerMock.error.calledOnce).to.be.true
      expect(cause.body.message).to.equal(
        'Object 62f05181-4789-47ce-84f8-d27c895ee23c has a different version than expected. Expected: 1 - Actual: 2.',
      )
      expect(responseWriteHeadSpy.firstCall.firstArg).to.equal(500)
      expect(responseEndSpy.firstCall.firstArg).to.equal(undefined)
    },
  )

  for (const { ctpStatusCode, expectedStatusCode } of [
    { ctpStatusCode: 500, expectedStatusCode: 500 },
    { ctpStatusCode: 400, expectedStatusCode: 200 },
  ]) {
    it(`when payment lookup fails with ${ctpStatusCode}, it should return HTTP ${expectedStatusCode}`, async () => {
      // prepare:
      const requestMock = {
        method: 'POST',
        url: '/',
        headers: { authorization: createBasicAuthHeader('user', 'pass') },
      }
      const responseMock = {
        writeHead: () => {},
        end: () => {},
      }
      const responseWriteHeadSpy = sandbox.spy(responseMock, 'writeHead')
      const notificationJson = cloneDeep(mockNotificationJson)
      notificationJson.notificationItems[0].NotificationRequestItem.additionalData =
        { 'metadata.ctProjectKey': 'testKey' }
      utils.collectRequestData = () => JSON.stringify(notificationJson)

      const ctpError = new Error('commercetools error')
      ctpError.statusCode = ctpStatusCode
      ctpError.originalRequest = {
        uri: '/project/payments?where=key%20in%20(%22key1%22%2C%22key2%22)',
      }
      const ctpClient = ctpClientMock.get(ctpConfig)
      sandbox.stub(ctpClient, 'fetchByKeys').rejects(ctpError)
      ctp.get = () => ctpClient

      sandbox.stub(config, 'getCtpConfig').callsFake(() => ({}))
      sandbox.stub(config, 'getAdyenConfig').callsFake(() => ({
        enableHmacSignature: false,
        enableBasicAuth: true,
        authentication: {
          scheme: 'basic',
          username: 'user',
          password: 'pass',
        },
      }))

      const loggerMock = {
        error: sinon.spy(),
        debug: sinon.spy(),
        child: logger.child.bind(logger),
      }

      // test:
      await handleNotification(requestMock, responseMock, loggerMock)

      // expect:
      expect(responseWriteHeadSpy.firstCall.firstArg).to.equal(
        expectedStatusCode,
      )
      expect(loggerMock.error.firstCall.args[0].cause).to.equal(ctpError)
    })
  }

  it('when basic auth of a generic pending webhook fails, it should return 401 and not "accepted"', async () => {
    // prepare:
    const requestMock = {
      method: 'POST',
      url: '/',
      headers: { authorization: 'Basic d3Jvbmc6Y3JlZGVudGlhbHM=' },
    }
    const responseMock = {
      writeHead: () => {},
      end: () => {},
    }
    const responseWriteHeadSpy = sandbox.spy(responseMock, 'writeHead')
    const responseEndSpy = sandbox.spy(responseMock, 'end')
    const notificationJson = cloneDeep(mockNotificationJson)
    notificationJson.notificationItems[0].NotificationRequestItem.eventCode =
      'PENDING'
    notificationJson.notificationItems[0].NotificationRequestItem.additionalData =
      { 'metadata.ctProjectKey': 'testKey' }
    utils.collectRequestData = () => JSON.stringify(notificationJson)

    sandbox.stub(config, 'getCtpConfig').callsFake(() => ({}))
    sandbox
      .stub(config, 'getAdyenConfig')
      .callsFake(() => ({ enableHmacSignature: false, enableBasicAuth: true }))

    const unauthorizedError = new UnauthorizedError(
      'Basic authentication failed',
    )
    const processNotificationStub = sandbox
      .stub(notificationHandler, 'processNotification')
      .rejects(unauthorizedError)

    const loggerMock = {
      error: sinon.spy(),
      debug: sinon.spy(),
    }

    // test:
    await handleNotification(requestMock, responseMock, loggerMock)

    // expect:
    sinon.assert.calledWithMatch(processNotificationStub, {
      enableBasicAuth: true,
      authorizationHeader: 'Basic d3Jvbmc6Y3JlZGVudGlhbHM=',
    })
    expect(responseWriteHeadSpy.firstCall.args[0]).to.equal(401)
    expect(responseWriteHeadSpy.firstCall.args[1]).to.deep.equal({
      'WWW-Authenticate': 'Basic realm="adyen-notification"',
    })
    expect(responseEndSpy.firstCall.firstArg).to.equal(undefined)
    expect(loggerMock.error.calledOnce).to.be.true
  })

  it('when commercetools responds with 401 (e.g. rotated client secret), it should answer "accepted"', async () => {
    // prepare:
    const requestMock = {
      method: 'POST',
      url: '/',
    }
    const responseMock = {
      writeHead: () => {},
      end: () => {},
    }
    const responseWriteHeadSpy = sandbox.spy(responseMock, 'writeHead')
    const responseEndSpy = sandbox.spy(responseMock, 'end')
    const notificationJson = cloneDeep(mockNotificationJson)
    notificationJson.notificationItems[0].NotificationRequestItem.additionalData =
      { 'metadata.ctProjectKey': 'testKey' }
    utils.collectRequestData = () => JSON.stringify(notificationJson)

    sandbox.stub(config, 'getCtpConfig').callsFake(() => ({}))
    sandbox
      .stub(config, 'getAdyenConfig')
      .callsFake(() => ({ enableHmacSignature: false }))

    // shape of a commercetools SDK error on an invalid client secret, wrapped like the handler does
    const ctpUnauthorizedError = new Error('invalid_client')
    ctpUnauthorizedError.statusCode = 401
    sandbox
      .stub(notificationHandler, 'processNotification')
      .rejects(new VError(ctpUnauthorizedError, 'Failed to fetch a payment'))

    const loggerMock = {
      error: sinon.spy(),
      debug: sinon.spy(),
    }

    // test:
    await handleNotification(requestMock, responseMock, loggerMock)

    // expect:
    expect(responseWriteHeadSpy.firstCall.args[0]).to.equal(200)
    expect(responseEndSpy.firstCall.firstArg).to.equal(
      JSON.stringify({ notificationResponse: '[accepted]' }),
    )
    expect(loggerMock.error.calledOnce).to.be.true
  })
})
