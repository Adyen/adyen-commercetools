import nock from 'nock'
import _ from 'lodash'
import { expect } from 'chai'
import paymentHandler from '../../src/paymentHandler/payment-handler.js'
import config from '../../src/config/config.js'
import c from '../../src/config/constants.js'
import errorMessage from '../../src/validator/error-messages.js'
import utils from '../../src/utils.js'
import { generateBasicAuthorizationHeaderValue } from '../../src/validator/authentication.js'

describe('payment-handler::execute', () => {
  let ctpPayment

  const adyenMerchantAccount = config.getAllAdyenMerchantAccounts()[0]
  const ctpProjectKey = config.getAllCtpProjectKeys()[0]
  const authToken = generateBasicAuthorizationHeaderValue(ctpProjectKey)

  before(async () => {
    ctpPayment = await utils.readAndParseJsonFile(
      'test/unit/fixtures/ctp-payment.json',
    )
  })

  afterEach(() => {
    nock.cleanAll()
  })

  it(
    'when "commercetoolsProjectKey" and "adyenMerchantAccount" are missing, ' +
      'then it should fail to create session and return errors',
    async () => {
      const ctpPaymentClone = _.cloneDeep(ctpPayment)

      const response = await paymentHandler.handlePayment(
        ctpPaymentClone,
        authToken,
      )

      expect(response.errors).to.have.lengthOf(2)
      expect(response.errors[0].message).to.equal(
        errorMessage.MISSING_REQUIRED_FIELDS_CTP_PROJECT_KEY,
      )
      expect(response.errors[1].message).to.equal(
        errorMessage.MISSING_REQUIRED_FIELDS_ADYEN_MERCHANT_ACCOUNT,
      )
    },
  )

  it('when a payment has no custom fields, then it should authenticate the request and return no actions', async () => {
    const ctpPaymentClone = _.cloneDeep(ctpPayment)
    delete ctpPaymentClone.custom
    ctpPaymentClone.transactions = []

    const authenticated = await paymentHandler.handlePayment(
      ctpPaymentClone,
      authToken,
    )
    const wrongCredentials = await paymentHandler.handlePayment(
      ctpPaymentClone,
      'Basic d3Jvbmc6Y3JlZGVudGlhbHM=',
    )

    expect(authenticated.actions).to.deep.equal([])
    expect(wrongCredentials.errors[0].message).to.equal(
      errorMessage.UNAUTHORIZED_REQUEST,
    )
  })

  it('when amountUpdatesRequest has no paymentPspReference, then it should return an error', async () => {
    const ctpPaymentClone = _.cloneDeep(ctpPayment)
    ctpPaymentClone.custom.fields = {
      adyenMerchantAccount,
      commercetoolsProjectKey: ctpProjectKey,
      amountUpdatesRequest: '{}',
    }

    const response = await paymentHandler.handlePayment(
      ctpPaymentClone,
      authToken,
    )

    expect(response.errors[0].message).to.equal(
      errorMessage.AMOUNT_UPDATES_REQUEST_MISSING_PSP_REFERENCE,
    )
  })

  describe('donation', () => {
    const donationRequest = JSON.stringify({ reference: 'testDonation' })
    const amount = { currencyCode: 'EUR', centAmount: 1000 }
    const donationResponses = {
      completed: { id: 'testId', status: 'completed' },
      failed: { status: 422, errorCode: '14_030' },
    }
    const { apiBaseUrl } = config.getAdyenConfig(adyenMerchantAccount)
    let ctpPaymentClone
    let donationCall

    beforeEach(() => {
      ctpPaymentClone = _.cloneDeep(ctpPayment)
      ctpPaymentClone.amountPlanned = amount
      ctpPaymentClone.custom.fields = {
        adyenMerchantAccount,
        commercetoolsProjectKey: ctpProjectKey,
        donationRequest,
      }
      ctpPaymentClone.transactions = [
        {
          id: 'authorization',
          type: 'Authorization',
          state: 'Success',
          interactionId: 'testPSP',
          amount,
        },
      ]
      donationCall = nock(apiBaseUrl)
        .post('/donations')
        .reply(200, donationResponses.completed)
    })

    Object.entries(donationResponses).forEach(([status, donationResponse]) => {
      it(`when donation is ${status} and a charge is initial, then it should only capture the payment`, async () => {
        const captureCall = nock(apiBaseUrl)
          .post('/payments/testPSP/captures')
          .reply(201, { status: 'received', pspReference: 'capturePSP' })
        ctpPaymentClone.custom.fields.donationResponse =
          JSON.stringify(donationResponse)
        ctpPaymentClone.transactions.push({
          id: 'charge',
          type: 'Charge',
          state: 'Initial',
          amount,
        })

        const response = await paymentHandler.handlePayment(
          ctpPaymentClone,
          authToken,
        )

        expect(captureCall.isDone()).to.equal(true)
        expect(donationCall.isDone()).to.equal(false)
        expect(response.actions).to.deep.include({
          action: 'changeTransactionState',
          transactionId: 'charge',
          state: 'Pending',
        })
      })
    })

    it('when donationResponse is set, then it should not send the donation again', async () => {
      ctpPaymentClone.custom.fields.donationResponse = JSON.stringify(
        donationResponses.completed,
      )

      const response = await paymentHandler.handlePayment(
        ctpPaymentClone,
        authToken,
      )

      expect(donationCall.isDone()).to.equal(false)
      expect(response.actions).to.deep.equal([])
    })

    it('when donationResponse is not set, then it should send the donation', async () => {
      const response = await paymentHandler.handlePayment(
        ctpPaymentClone,
        authToken,
      )

      expect(response.actions).to.deep.equal([
        {
          action: 'setCustomField',
          name: 'donationResponse',
          value: JSON.stringify(donationResponses.completed),
        },
      ])
      expect(donationCall.isDone()).to.equal(true)
    })
  })

  describe('amountPlanned', () => {
    it(
      'is different than the amount in create session request custom field and interface interaction is empty, ' +
        'then it should return errors',
      async () => {
        const ctpPaymentClone = _.cloneDeep(ctpPayment)
        ctpPaymentClone.amountPlanned.centAmount = 0
        ctpPaymentClone.custom.fields.createSessionRequest = JSON.stringify({
          reference: 'YOUR_REFERENCE',
          amount: {
            currency: 'EUR',
            value: 1000,
          },
        })
        ctpPaymentClone.interfaceInteractions = []
        ctpPaymentClone.custom.fields.adyenMerchantAccount =
          adyenMerchantAccount
        ctpPaymentClone.custom.fields.commercetoolsProjectKey = ctpProjectKey

        const response = await paymentHandler.handlePayment(
          ctpPaymentClone,
          authToken,
        )

        expect(response.errors).to.have.lengthOf.above(0)
        expect(response.errors[0].message).to.equal(
          errorMessage.CREATE_SESSION_AMOUNT_PLANNED_NOT_SAME,
        )
      },
    )

    it(
      'is 10 and create session request does not exist and interface interaction is empty, ' +
        'then it should not return errors',
      async () => {
        const ctpPaymentClone = _.cloneDeep(ctpPayment)
        ctpPaymentClone.amountPlanned.centAmount = 10
        ctpPaymentClone.custom.fields = {}
        ctpPaymentClone.interfaceInteractions = []
        ctpPaymentClone.custom.fields.adyenMerchantAccount =
          adyenMerchantAccount
        ctpPaymentClone.custom.fields.commercetoolsProjectKey = ctpProjectKey

        const response = await paymentHandler.handlePayment(
          ctpPaymentClone,
          authToken,
        )

        expect(response.actions).to.deep.equal([])
      },
    )

    it('is different than create session interface interaction, then it should return errors', async () => {
      const ctpPaymentClone = _.cloneDeep(ctpPayment)
      ctpPaymentClone.amountPlanned.centAmount = 100
      ctpPaymentClone.custom.fields = {
        createSessionRequest: JSON.stringify({
          amount: {
            currency: 'EUR',
            value: 100,
          },
          reference: 'YOUR_REFERENCE',
        }),
      }
      ctpPaymentClone.interfaceInteractions = [
        {
          fields: {
            type: c.CTP_INTERACTION_TYPE_CREATE_SESSION,
            request: JSON.stringify({
              amount: {
                currency: 'EUR',
                value: 10,
              },
            }),
            createdAt: '2018-05-14T07:18:37.560Z',
          },
        },
      ]
      ctpPaymentClone.custom.fields.adyenMerchantAccount = adyenMerchantAccount
      ctpPaymentClone.custom.fields.commercetoolsProjectKey = ctpProjectKey

      const response = await paymentHandler.handlePayment(
        ctpPaymentClone,
        authToken,
      )

      expect(response.errors[0].message).to.equal(
        errorMessage.CREATE_SESSION_AMOUNT_PLANNED_NOT_SAME,
      )
    })
  })
})
