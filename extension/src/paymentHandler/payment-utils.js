import _ from 'lodash'
import crypto from 'crypto'
import c from '../config/constants.js'
import config from '../config/config.js'

const { getAdyenPaymentMethodsToNames } = config
const unsuccessfulResponseCodes = [400, 401, 403, 422, 500]

function getAuthorizationTransactionSuccess(paymentObject) {
  return getTransactionWithTypesAndStates(
    paymentObject,
    ['Authorization'],
    ['Success'],
  )
}

function getCancelAuthorizationTransactionInit(paymentObject) {
  return getTransactionWithTypesAndStates(
    paymentObject,
    ['CancelAuthorization'],
    ['Initial'],
  )
}

function listRefundTransactionsInit(paymentObject) {
  return listTransactionsWithTypesAndStates(
    paymentObject,
    ['Refund'],
    ['Initial'],
  )
}

function getTransactionWithTypesAndStates(paymentObject, types, states) {
  return paymentObject.transactions.find(
    (t) => types.includes(t.type) && states.includes(t.state),
  )
}

function listTransactionsWithTypesAndStates(paymentObject, types, states) {
  return paymentObject.transactions.filter(
    (t) => types.includes(t.type) && states.includes(t.state),
  )
}

function createAddInterfaceInteractionAction({ request, response, type }) {
  return {
    action: 'addInterfaceInteraction',
    type: { key: c.CTP_PAYMENT_INTERACTION_CUSTOM_TYPE_KEY },
    fields: {
      createdAt: new Date().toISOString(),
      response: JSON.stringify(response),
      request: JSON.stringify(request),
      type,
    },
  }
}

function createChangeTransactionStateAction(transactionId, transactionState) {
  return {
    action: 'changeTransactionState',
    transactionId,
    state: _.capitalize(transactionState),
  }
}

function createSetCustomFieldAction(name, response) {
  return {
    action: 'setCustomField',
    name,
    value: JSON.stringify(response),
  }
}

function createSetMethodInfoMethodAction(paymentMethod) {
  return {
    action: 'setMethodInfoMethod',
    method: paymentMethod,
  }
}

function createSetMethodInfoNameAction(paymentMethod) {
  const paymentMethodsToLocalizedNames = getAdyenPaymentMethodsToNames()
  const paymentMethodLocalizedNames =
    paymentMethodsToLocalizedNames[paymentMethod]
  if (paymentMethodLocalizedNames)
    return {
      action: 'setMethodInfoName',
      name: paymentMethodLocalizedNames,
    }
  return null
}

function createChangeTransactionInteractionId(transactionId, interactionId) {
  return {
    action: 'changeTransactionInteractionId',
    transactionId,
    interactionId,
  }
}

function createAddTransactionAction({
  type,
  state,
  amount,
  currency,
  interactionId,
  custom,
}) {
  return {
    action: 'addTransaction',
    transaction: {
      timestamp: new Date().toISOString(),
      type,
      amount: {
        currencyCode: currency,
        centAmount: amount,
      },
      state,
      interactionId,
      custom,
    },
  }
}

// The amount that Adyen authorised can differ from the planned amount, and the planned amount can be
// changed after the payment was made, so the amount in the response takes precedence.
function createAddTransactionActionByResponse(
  plannedAmount,
  plannedCurrencyCode,
  response,
) {
  const amount = response.amount?.value ?? plannedAmount
  const currencyCode = response.amount?.currency ?? plannedCurrencyCode
  switch (response.resultCode) {
    case 'Authorised':
      return createAddTransactionAction({
        type: 'Authorization',
        state: 'Success',
        amount,
        currency: currencyCode,
        interactionId: response.pspReference,
      })
    case 'Refused':
    case 'Error':
      return createAddTransactionAction({
        type: 'Authorization',
        state: 'Failure',
        amount,
        currency: currencyCode,
        interactionId: response.pspReference,
      })
  }
  return null
}

function getChargeTransactionInitial(paymentObject) {
  return getTransactionWithTypesAndStates(
    paymentObject,
    ['Charge'],
    ['Initial'],
  )
}

function getChargeTransactionPending(paymentObject) {
  return getTransactionWithTypesAndStates(
    paymentObject,
    ['Charge'],
    ['Pending'],
  )
}

function getChargeTransactionSuccess(paymentObject) {
  return getTransactionWithTypesAndStates(
    paymentObject,
    ['Charge'],
    ['Success'],
  )
}

function getLatestInterfaceInteraction(interfaceInteractions, type) {
  return interfaceInteractions
    .filter((interaction) => interaction.fields.type === type)
    .sort((i1, i2) => i1.fields.createdAt.localeCompare(i2.fields.createdAt))
    .pop()
}

function isValidJSON(jsonString) {
  if (typeof jsonString === 'undefined') return true
  try {
    const o = JSON.parse(jsonString)
    if (o && typeof o === 'object') return true
    // eslint-disable-next-line no-unused-vars
  } catch (e) {
    // continue regardless of error
  }
  return false
}

function isValidMetadata(str) {
  if (!str) return false
  return str.indexOf(' ') < 0
}

function getIdempotencyKey(transaction) {
  let idempotencyKey = transaction.custom?.fields?.idempotencyKey
  if (!idempotencyKey && config.getModuleConfig().generateIdempotencyKey)
    idempotencyKey = transaction.id
  return idempotencyKey
}

function generateIdempotencyKey({ paymentObject, operation, requestData }) {
  const merchantProvidedKey = paymentObject?.custom?.fields?.idempotencyKey
  // One payment can send several requests of an operation that provides requestData, so the
  // merchant key alone would make Adyen return the first response again.
  if (merchantProvidedKey && !requestData) {
    return merchantProvidedKey
  }

  const dataToHash = JSON.stringify({
    paymentId: paymentObject?.id,
    operation,
    requestData,
    merchantProvidedKey,
  })

  return crypto
    .createHash('sha256')
    .update(dataToHash)
    .digest('hex')
    .substring(0, 32)
}

function getPaymentKeyUpdateAction(paymentKey, response) {
  const pspReference = response.pspReference?.toString()
  // ensure the key and new reference are different, otherwise the error with
  // "code": "InvalidOperation", "message": "'key' has no changes." will be returned by commercetools API.
  if (
    !unsuccessfulResponseCodes.includes(response.status) &&
    pspReference &&
    pspReference !== paymentKey
  ) {
    return {
      action: 'setKey',
      key: pspReference,
    }
  }

  return undefined
}

function getPaymentKeyUpdateActionForSessionFlow(paymentKey, response) {
  const pspReference = response.pspReference?.toString()
  const isSuccessful = !unsuccessfulResponseCodes.includes(response.status)
  // ensure the key and new reference are different, otherwise the error with
  // "code": "InvalidOperation", "message": "'key' has no changes." will be returned by commercetools API.
  if (isSuccessful && pspReference && pspReference !== paymentKey) {
    return { action: 'setKey', key: pspReference }
  }

  const merchantReference = response.reference
  if (isSuccessful && merchantReference && merchantReference !== paymentKey) {
    return { action: 'setKey', key: merchantReference }
  }

  return undefined
}

function getMerchantReferenceCustomFieldUpdateAction(request, name) {
  let customFieldAction
  const requestBodyJson = JSON.parse(request.body)
  const reference = requestBodyJson.reference?.toString()
  if (reference) {
    customFieldAction = {
      action: 'setCustomField',
      name,
      value: reference,
    }
  }

  return customFieldAction
}

export {
  getChargeTransactionInitial,
  getChargeTransactionPending,
  getAuthorizationTransactionSuccess,
  getChargeTransactionSuccess,
  getCancelAuthorizationTransactionInit,
  listRefundTransactionsInit,
  createAddInterfaceInteractionAction,
  createChangeTransactionStateAction,
  createSetCustomFieldAction,
  createChangeTransactionInteractionId,
  createAddTransactionAction,
  createAddTransactionActionByResponse,
  createSetMethodInfoMethodAction,
  createSetMethodInfoNameAction,
  getLatestInterfaceInteraction,
  isValidJSON,
  isValidMetadata,
  getIdempotencyKey,
  generateIdempotencyKey,
  getPaymentKeyUpdateAction,
  getPaymentKeyUpdateActionForSessionFlow,
  getMerchantReferenceCustomFieldUpdateAction,
}
