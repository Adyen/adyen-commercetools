import _ from 'lodash'
import { submitAdditionalPaymentDetails } from '../service/web-component-service.js'
import {
  createAddInterfaceInteractionAction,
  createSetCustomFieldAction,
  createAddTransactionActionByResponse,
  getPaymentKeyUpdateAction,
  generateIdempotencyKey,
} from './payment-utils.js'
import c from '../config/constants.js'
import { handleDonationCampaign } from './donation.handler.js'
import errorMessages from '../validator/error-messages.js'
import utils from '../utils.js'

const { CTP_INTERACTION_TYPE_SUBMIT_ADDITIONAL_PAYMENT_DETAILS } = c

async function execute(paymentObject) {
  const actions = []
  const submitAdditionalDetailsRequestObj = JSON.parse(
    paymentObject.custom.fields.submitAdditionalPaymentDetailsRequest,
  )
  const adyenMerchantAccount = paymentObject.custom.fields.adyenMerchantAccount
  const commercetoolsProjectKey =
    paymentObject.custom.fields.commercetoolsProjectKey
  if (!submitAdditionalDetailsRequestObj.paymentData) {
    const makePaymentResponseObj = JSON.parse(
      paymentObject.custom.fields.makePaymentResponse,
    )
    submitAdditionalDetailsRequestObj.paymentData =
      makePaymentResponseObj.paymentData
  }
  if (_isNewRequest(submitAdditionalDetailsRequestObj, paymentObject)) {
    const plannedMakePayments = _listMakePaymentsOfPlannedAmount(paymentObject)
    if (plannedMakePayments.length === 0)
      return _reject(errorMessages.SUBMIT_DETAILS_WITHOUT_MATCHING_MAKE_PAYMENT)

    submitAdditionalDetailsRequestObj.paymentData ??=
      _getMissingPaymentData(plannedMakePayments)
    const makePayments = plannedMakePayments.filter((makePayment) =>
      _hasPaymentDataOf(makePayment, submitAdditionalDetailsRequestObj),
    )
    if (makePayments.length === 0) {
      utils
        .getLogger()
        .error(
          { paymentId: paymentObject.id },
          `${errorMessages.SUBMIT_DETAILS_RESPONSE_OF_ANOTHER_PAYMENT} The paymentData is unknown.`,
        )
      return _reject(errorMessages.SUBMIT_DETAILS_RESPONSE_OF_ANOTHER_PAYMENT)
    }

    const idempotencyKey = generateIdempotencyKey({
      paymentObject,
      operation: 'submitDetails',
      requestData: submitAdditionalDetailsRequestObj,
    })
    const { request, response } = await submitAdditionalPaymentDetails(
      adyenMerchantAccount,
      commercetoolsProjectKey,
      submitAdditionalDetailsRequestObj,
      idempotencyKey,
    )
    if (!_isResponseOfPayment(response, makePayments)) {
      utils.getLogger().error(
        {
          paymentId: paymentObject.id,
          pspReference: response.pspReference,
          merchantReference: response.merchantReference,
          resultCode: response.resultCode,
          amount: response.amount,
        },
        errorMessages.SUBMIT_DETAILS_RESPONSE_OF_ANOTHER_PAYMENT,
      )
      return _reject(errorMessages.SUBMIT_DETAILS_RESPONSE_OF_ANOTHER_PAYMENT)
    }

    actions.push(
      createAddInterfaceInteractionAction({
        request,
        response,
        type: c.CTP_INTERACTION_TYPE_SUBMIT_ADDITIONAL_PAYMENT_DETAILS,
      }),
      createSetCustomFieldAction(
        c.CTP_CUSTOM_FIELD_SUBMIT_ADDITIONAL_PAYMENT_DETAILS_RESPONSE,
        response,
      ),
    )

    let donationToken = response.donationToken

    if (donationToken) {
      let getPaymentMethodsRequest = JSON.parse(
        paymentObject?.custom?.fields?.getPaymentMethodsRequest || '{}',
      )
      const shopperLocale = getPaymentMethodsRequest?.shopperLocale || null
      let donationCampaignRequest = {
        merchantAccount: adyenMerchantAccount,
        currency: paymentObject.amountPlanned.currencyCode,
        ...(shopperLocale ? { locale: shopperLocale } : {}),
      }
      await handleDonationCampaign({
        actions,
        adyenMerchantAccount,
        donationCampaignRequest,
        donationToken,
        paymentObject,
      })
    }

    if (
      !_hasTransactionWithPspReference(response.pspReference, paymentObject)
    ) {
      const addTransactionAction = createAddTransactionActionByResponse(
        paymentObject.amountPlanned.centAmount,
        paymentObject.amountPlanned.currencyCode,
        response,
      )

      if (addTransactionAction) actions.push(addTransactionAction)
    }
    const updatePaymentAction = getPaymentKeyUpdateAction(
      paymentObject.key,
      response,
    )
    if (updatePaymentAction) actions.push(updatePaymentAction)
  }
  return {
    actions,
  }
}

function _isNewRequest(
  submitAdditionalPaymentDetailsRequestObj,
  paymentObject,
) {
  const interfaceInteraction = paymentObject.interfaceInteractions.find(
    (interaction) =>
      interaction.fields.type ===
      CTP_INTERACTION_TYPE_SUBMIT_ADDITIONAL_PAYMENT_DETAILS,
  )
  if (!interfaceInteraction)
    // request is new if there are no requests yet
    return true
  const oldSubmitDetailsRequest = interfaceInteraction.fields.request
  if (oldSubmitDetailsRequest) {
    const oldSubmitDetailsRequestObj = JSON.parse(oldSubmitDetailsRequest)
    const newSubmitDetailsRequestObj = _.cloneDeep(
      submitAdditionalPaymentDetailsRequestObj,
    )
    delete newSubmitDetailsRequestObj.merchantAccount
    if (!_.isEqual(oldSubmitDetailsRequestObj, newSubmitDetailsRequestObj))
      // request is new if new and old requests are different
      return true
  }

  return false
}

function _hasTransactionWithPspReference(pspReference, paymentObject) {
  return paymentObject.transactions.some(
    (transaction) => transaction.interactionId === pspReference,
  )
}

function _reject(message) {
  return { errors: [{ code: 'InvalidOperation', message }] }
}

// The shopper supplies the details, so they can carry the result of another payment. The expected
// values come from the makePayment interactions, which the extension writes itself, because custom
// fields and amountPlanned can be changed by the customer through the My Payments API.
function _listMakePaymentsOfPlannedAmount(paymentObject) {
  const { centAmount, currencyCode } = paymentObject.amountPlanned
  // An intermediate details response, for example for 3D Secure, can contain new paymentData
  const paymentDataOfDetails = paymentObject.interfaceInteractions
    .filter(
      ({ fields }) =>
        fields.type === CTP_INTERACTION_TYPE_SUBMIT_ADDITIONAL_PAYMENT_DETAILS,
    )
    .flatMap(({ fields }) => _listPaymentData(_parseJson(fields.response)))
  return paymentObject.interfaceInteractions
    .filter(({ fields }) => fields.type === c.CTP_INTERACTION_TYPE_MAKE_PAYMENT)
    .map(({ fields }) => {
      const request = _parseJson(fields.request) ?? {}
      const { amount, reference } = _parseJson(request.body) ?? request
      const response = _parseJson(fields.response) ?? {}
      const { resultCode, pspReference } = response
      const paymentData = _listPaymentData(response)
      if (paymentData.length > 0) paymentData.push(...paymentDataOfDetails)
      return {
        amount,
        merchantReference: reference,
        resultCode,
        pspReference,
        paymentData,
      }
    })
    .filter(
      ({ amount, resultCode }) =>
        // a makePayment call that failed has no resultCode and created no Adyen payment
        resultCode &&
        Number(amount?.value) === centAmount &&
        amount?.currency === currencyCode,
    )
}

function _listPaymentData(response) {
  return [response?.paymentData, response?.action?.paymentData].filter(Boolean)
}

// Without a pspReference of makePayment, the paymentData that Adyen issued is the only value of the
// request that the customer can not choose, so it must come from this payment.
function _hasPaymentDataOf(makePayment, { paymentData }) {
  if (makePayment.pspReference || makePayment.paymentData.length === 0)
    return true
  return makePayment.paymentData.includes(paymentData)
}

function _getMissingPaymentData(makePayments) {
  const { pspReference, paymentData } = makePayments.at(-1)
  return pspReference ? undefined : paymentData.at(-1)
}

// If the pspReference identifies the payment, the authorised amount is not compared, because Adyen can
// authorise a different amount than requested, for example for a partial authorisation or a surcharge.
function _isResponseOfPayment(response, makePayments) {
  // Adyen API errors have no resultCode, and their pspReference identifies the failed request.
  if (!response.resultCode) return true

  const { pspReference, merchantReference, resultCode, action } = response
  return makePayments.some((makePayment) => {
    if (
      merchantReference &&
      merchantReference.toString() !== makePayment.merchantReference?.toString()
    )
      return false

    if (pspReference && makePayment.pspReference)
      return pspReference === makePayment.pspReference

    // Adyen returns no pspReference to makePayment for some redirect payment methods, for example PayPal.
    // The customer can choose the merchantReference, so an authorisation must also cover the amount.
    if (pspReference)
      return (
        Boolean(merchantReference) &&
        (resultCode !== 'Authorised' ||
          _coversAmount(response.amount, makePayment.amount))
      )

    // An intermediate 3D Secure response can come without any reference.
    return resultCode !== 'Authorised' && Boolean(merchantReference || action)
  })
}

function _coversAmount(authorisedAmount, requestedAmount) {
  return (
    authorisedAmount?.currency === requestedAmount.currency &&
    Number(authorisedAmount.value) >= Number(requestedAmount.value)
  )
}

function _parseJson(value) {
  try {
    return JSON.parse(value)
  } catch {
    return undefined
  }
}

export default { execute }
