# Feature Specification: Persist Adyen Token References

**Feature ID:** `001-persist-adyen-token-references`\
**Status:** Draft\
**Jira:** Not yet assigned

## 1. Overview

### 1.1 Objective

Enhance the existing Adyen--commercetools integration to persist Adyen
stored payment references against the relevant commercetools Payment.

The information is required by downstream services, particularly the
fulfilment service, to identify tokenised pre-order payments and
initiate future merchant-initiated transactions (MIT).

Currently, the integration does not persist `storedPaymentMethodId` and
`shopperReference` as dedicated commercetools Payment custom fields.

This feature introduces those fields and enhances the existing
notification processing to populate them when the required information
is received from Adyen.

### 1.2 Problem Statement

The existing integration processes Adyen notifications and updates
commercetools Payments, but it does not expose the stored payment
references as dedicated Payment custom fields.

Consequently, downstream services cannot retrieve these references
directly from the commercetools Payment and would need to inspect the
stored notification data or introduce additional processing.

Persisting the references as structured custom fields provides a
consistent and accessible source for authorised downstream services.

### 1.3 Scope

**In scope**

-   Extend the existing integration-owned commercetools Payment custom
    type.
-   Introduce `storedPaymentMethodId` and `shopperReference` custom
    fields.
-   Enhance AUTHORISATION notification processing to extract and persist
    these values.
-   Support both newer Adyen tokenisation fields and legacy recurring
    fields.
-   Ensure notification processing remains safe to retry.
-   Preserve existing notification processing behaviour and stored
    notification data.

**Out of scope**

-   Changes to shopfront tokenisation.
-   Changes to the fulfilment service.
-   Initiating MIT payments.
-   Changes to the existing Adyen payment processing flow beyond the
    required persistence enhancement.
-   Customer saved-card management.
-   Migrating existing consumers away from stored notification JSON.

## 2. User Story

**As a** downstream service consuming commercetools Payment data,

**I want** the Adyen stored payment method reference and shopper
reference to be persisted as dedicated Payment custom fields,

**So that** authorised services can retrieve the stored payment
credential information required for subsequent payment processing
without having to inspect Adyen notification JSON.

## 3. Functional Requirements

### FR-001: Persist stored payment references

The integration MUST support the following optional String custom fields
on its existing commercetools Payment custom type:

`ctp-adyen-integration-web-components-payment-type`

  -------------------------------------------------------------------------
  Field                     Type                    Description
  ------------------------- ----------------------- -----------------------
  `storedPaymentMethodId`   String                  Adyen reference
                                                    identifying the stored
                                                    payment method/token

  `shopperReference`        String                  Merchant-generated
                                                    customer reference
                                                    associated with the
                                                    stored payment method
  -------------------------------------------------------------------------

Both fields MUST be optional so that existing Payments and payment flows
remain compatible.

### FR-002: Maintain the custom type definition

The custom fields MUST be included in the integration's existing custom
type definition:

`extension/resources/web-components-payment-type.json`

This JSON definition is the source of truth for the integration-owned
Payment custom type.

The existing setup process uses `createSyncTypes` from
`@commercetools/sync-actions` to synchronise the custom type definition.

The fields MUST therefore be maintained in the existing JSON
configuration so that subsequent setup or synchronisation executions
retain them.

### FR-003: Extract token references from Adyen notifications

The integration MUST support extracting the stored payment references
from successful AUTHORISATION notifications.

The following newer Adyen tokenisation fields MUST be supported:

-   `additionalData.tokenization.storedPaymentMethodId`
-   `additionalData.tokenization.shopperReference`

The following legacy recurring fields MUST also be supported:

-   `additionalData.recurring.recurringDetailReference`
-   `additionalData.recurring.shopperReference`

The integration MUST map the legacy `recurringDetailReference` value to
the commercetools `storedPaymentMethodId` custom field.

The implementation MUST account for the possibility that the two
references are not both present in a notification.

### FR-004: Persist references against the relevant Payment

When the required token references are available, the integration MUST
update the relevant commercetools Payment with the corresponding custom
field values.

The integration MUST use its existing Payment notification processing
and update mechanisms.

The values MUST be extracted before sensitive information is removed
from the notification's `additionalData`.

### FR-005: Preserve existing token references

The integration MUST NOT overwrite an existing stored payment reference
with an empty, missing or unrelated value.

Subsequent MIT AUTHORISATION notifications MUST NOT unintentionally
replace the original stored payment references.

The enhancement MUST only populate or update the fields where the values
are valid and the update is appropriate for the initial token-storage
lifecycle.

### FR-006: Support notification retries

The enhancement MUST be safe to execute repeatedly.

-   Duplicate notifications MUST NOT result in unnecessary Payment
    updates.
-   Reprocessing the same notification MUST not change already-correct
    values.
-   commercetools version conflicts MUST use the integration's existing
    retry/update mechanism.
-   Missing token information MUST NOT prevent unrelated notification
    processing from completing.

### FR-007: Preserve existing notification data

The existing behaviour that copies relevant recurring/token information
into the stored notification JSON MUST remain unchanged.

Existing consumers, including the SFS reauthorisation functionality,
must continue to be able to retrieve the information they currently rely
on.

The new Payment custom fields provide an additional structured source;
they MUST NOT introduce a breaking change to existing consumers.

## 4. Notification Source and Validation

The proposed source for the stored payment references is the Adyen
AUTHORISATION notification generated by the existing shopfront
tokenisation flow.

However, the availability and exact structure of these values in the
AUTHORISATION notification MUST be verified against actual Adyen
notification payloads and the relevant merchant account configuration.

In particular, the availability of the newer
`additionalData.tokenization.*` fields must not be assumed.

This is an implementation validation requirement, not a guarantee that
every AUTHORISATION notification will contain both values.

If the required references are not available through the AUTHORISATION
notification, an alternative approach MUST be assessed. This may include
using Adyen's dedicated recurring token lifecycle notification and
establishing how that notification can be reliably correlated with the
relevant commercetools Payment.

The feature MUST NOT be considered complete until the source and
availability of the required values have been confirmed.

## 5. Data and Compatibility Requirements

### DR-001: Optional custom fields

The two new custom fields MUST be optional String fields.

Existing commercetools Payments without these fields MUST continue to
function.

### DR-002: Backward compatibility

The enhancement MUST preserve compatibility with:

-   Existing standard payment authorisation and capture flows.
-   Existing Adyen notification processing.
-   Existing stored notification JSON consumers.
-   Existing SFS reauthorisation functionality.
-   Existing integration setup and custom type synchronisation.

### DR-003: Field mapping

The integration MUST apply the following mapping:

  Adyen notification field               commercetools Payment custom field
  -------------------------------------- ------------------------------------
  `tokenization.storedPaymentMethodId`   `storedPaymentMethodId`
  `tokenization.shopperReference`        `shopperReference`
  `recurring.recurringDetailReference`   `storedPaymentMethodId`
  `recurring.shopperReference`           `shopperReference`

Where both newer and legacy representations are present, the newer
tokenisation representation SHOULD take precedence.

## 6. Error Handling and Resilience

The enhancement MUST preserve the existing notification processing and
retry mechanisms.

  -----------------------------------------------------------------------
  Scenario                            Expected behaviour
  ----------------------------------- -----------------------------------
  Successful AUTHORISATION with both  Persist both custom fields
  token references                    

  Legacy recurring fields received    Map legacy values to the new custom
                                      fields

  Only one reference received         Persist the available reference
                                      without overwriting the other field

  Token reference missing             Do not populate or overwrite the
                                      field

  Shopper reference missing           Do not populate or overwrite the
                                      field

  Duplicate notification              Avoid unnecessary updates

  Notification retry                  Safely repeat processing

  commercetools version conflict      Use the existing retry mechanism

  Subsequent MIT AUTHORISATION        Preserve the original stored
                                      payment references

  Notification without tokenisation   Continue unrelated notification
  information                         processing normally
  -----------------------------------------------------------------------

The absence of token details MUST NOT cause unrelated notification
processing to fail.

## 7. Security Requirements

The stored payment method ID is a sensitive payment credential because
it can be used to initiate subsequent payments.

The implementation MUST:

-   Restrict access to the new custom fields to authorised services.
-   Avoid including token references in application logs.
-   Avoid unnecessarily exposing the values to shopfronts or unrelated
    consumers.
-   Retain existing Adyen and commercetools security controls.
-   Treat the shopper reference as payment-related customer data.

## 8. Acceptance Criteria

### AC-001: Custom type contains the new fields

**Given** the integration's Payment custom type definition,

**When** the custom type is synchronised,

**Then** it contains the optional String fields `storedPaymentMethodId`
and `shopperReference`.

**And** subsequent setup synchronisation does not remove these fields.

### AC-002: New tokenisation fields are persisted

**Given** a successful AUTHORISATION notification containing the newer
tokenisation fields,

**When** the notification is processed,

**Then** the stored payment method ID and shopper reference are
persisted against the relevant commercetools Payment.

### AC-003: Legacy recurring fields are supported

**Given** a successful AUTHORISATION notification containing the legacy
recurring fields,

**When** the notification is processed,

**Then** `recurringDetailReference` is mapped to `storedPaymentMethodId`
and `recurring.shopperReference` is mapped to `shopperReference`.

### AC-004: Partial token information is handled

**Given** a successful AUTHORISATION notification containing only one of
the two references,

**When** the notification is processed,

**Then** the available reference is persisted.

**And** the missing reference does not cause an existing value to be
overwritten or removed.

### AC-005: Existing references are protected

**Given** a commercetools Payment already containing stored payment
references,

**When** a subsequent MIT AUTHORISATION notification is processed,

**Then** the original stored payment references are preserved unless an
explicitly agreed lifecycle requirement allows them to change.

### AC-006: Notification processing is idempotent

**Given** an AUTHORISATION notification has already been processed,

**When** the same notification is received again,

**Then** the integration does not generate unnecessary Payment update
actions.

### AC-007: Existing notification behaviour is preserved

**Given** the existing notification processing and stored notification
JSON behaviour,

**When** this enhancement is introduced,

**Then** existing notification data remains available to current
consumers, including SFS reauthorisation.

### AC-008: Existing payment flows remain unaffected

**Given** a standard payment notification,

**When** it is processed by the enhanced integration,

**Then** existing payment processing and notification behaviour continue
to operate as before.

### AC-009: Missing token information does not break processing

**Given** an AUTHORISATION notification without the expected token
references,

**When** it is processed,

**Then** the integration continues normal notification processing
without attempting to populate missing values or failing unrelated
updates.

### AC-010: Actual Adyen payload structure is validated

**Given** the shopfront tokenisation flow and relevant Adyen merchant
account configuration,

**When** the implementation is validated,

**Then** the actual notification payload is inspected to confirm whether
the required references are available through AUTHORISATION
notifications.

**And** an alternative notification source is assessed if the required
information is not available.

## 9. Testing Requirements

Testing MUST cover:

1.  Successful AUTHORISATION containing the newer tokenisation fields.
2.  Successful AUTHORISATION containing legacy recurring fields.
3.  Notification containing only `storedPaymentMethodId`.
4.  Notification containing only `shopperReference`.
5.  Notification without tokenisation information.
6.  Duplicate AUTHORISATION notification.
7.  Notification retry following a commercetools version conflict.
8.  Subsequent MIT AUTHORISATION without overwriting the original token.
9.  Existing notification JSON preservation.
10. Existing integration functionality and standard payment regression.
11. Custom type setup synchronisation retaining the new fields.
12. Actual Adyen notification payload validation against the shopfront
    tokenisation flow.

## 10. Success Criteria

This feature is successful when:

-   The integration-owned commercetools Payment custom type includes
    both new optional fields.
-   The integration can populate the fields from the supported Adyen
    notification structures when the values are available.
-   Existing stored payment references are protected from unintended
    overwrites.
-   Notification retries and duplicate notifications are handled safely.
-   Existing notification JSON behaviour and downstream consumers remain
    unaffected.
-   The actual availability of the required values in the Adyen
    notification flow has been verified.

## 11. Assumptions and Constraints

-   The shopfront already requests card tokenisation through the
    existing Adyen integration.
-   Adyen returns the stored payment references through a notification
    mechanism, although the exact notification source remains subject to
    validation.
-   The integration's existing Payment custom type is used for Adyen
    payments.
-   The existing notification handler remains responsible for updating
    commercetools Payments.
-   The existing integration update and retry mechanisms will be reused.
-   This feature does not introduce a separate notification processing
    service or a new payment integration.

## 12. Out of Scope and Future Considerations

The following are not part of this feature:

-   Changes to the fulfilment service to initiate MIT payments.
-   Changes to the shopfront tokenisation process.
-   Changes to the SAP payment request.
-   Migration of existing consumers from stored notification JSON to the
    new Payment custom fields.

A future enhancement may migrate existing consumers to the dedicated
Payment custom fields and review whether the existing notification JSON
copy remains necessary.
