# 16. Mandatory authentication of the extension and notification endpoints

Date: 2026-12-24

## Status

Accepted

## Context

Both modules must be reachable from the internet, and both accepted unauthenticated requests:

- The extension module verified the `Authorization` header only when `basicAuth` was enabled, and it was disabled by
  default. Anyone who knew the URL could refund, cancel or capture an Adyen payment with a forged payment object.
- The notification module processed standard notifications without any check when `enableHmacSignature` was disabled,
  which the documentation requires on commercetools Connect. A forged notification could mark a payment as paid.

## Decision

- The extension module does not start if a commercetools project has no `authentication` credentials, and it verifies
  the header of every request. The `basicAuth` attribute is removed, so the check can not be disabled.
- `npm run setup-resources` generates missing credentials, adds them to the API extension and prints them. On
  commercetools Connect it fails instead, because a deployment script can not update the configuration of the module.
  It also fails if the API extension already sends credentials, because replacing them would stop all payment updates.
- The notification module does not start if an Adyen merchant account has neither HMAC signatures nor basic
  authentication enabled. The notification handler answers such a notification with HTTP `401` as a second safeguard.
- With HMAC signatures disabled, standard notifications are verified with the basic authentication credentials
  introduced in [ADR 14](0014-generic-pending-webhook-authentication.md).
- The extension module does not load the payment from commercetools before a refund, cancel or capture. After the
  authentication only commercetools can send the payment object, and an additional request would delay every operation.
- A notification is not rejected when `metadata.ctProjectKey` differs from the `ctpProjectKey` of the merchant account.
  One Adyen merchant account can serve several commercetools projects (see
  [ADR 3](0003-matching-adyen-notification-in-multitenancy.md)).

## Consequences

- This is a breaking change. Merchants without credentials must add them before they upgrade.
- An API extension with an `AWSLambda` destination does not work any more, because commercetools sends no
  `Authorization` header to it. An HTTP destination is required, for example Amazon API Gateway.
- Merchants who use basic authentication with HMAC disabled must run `npm run setup-resources` again, so that Adyen
  sends the credentials with standard notifications. The command supports only the Adyen test environment, so for live
  accounts they must enter the credentials in the Customer Area.
- Whoever obtains the extension credentials can still send a forged payment object. The credentials must be protected
  like the Adyen API key.
