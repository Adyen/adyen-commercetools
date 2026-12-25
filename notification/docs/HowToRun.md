# Deployment Guide

<!-- START doctoc generated TOC please keep comment here to allow auto update -->
<!-- DON'T EDIT THIS SECTION, INSTEAD RE-RUN doctoc TO UPDATE -->

- [Environment variable](#environment-variable)
  - [Preparing the credentials](#preparing-the-credentials)
  - [Required attributes](#required-attributes)
  - [Optional attributes](#optional-attributes)
  - [Standalone Optional Attributes](#standalone-optional-attributes)
  - [External file configuration](#external-file-configuration)
- [Commercetools project requirements](#commercetools-project-requirements)
- [Running](#running)
  - [Docker](#docker)
    - [Running the Docker image](#running-the-docker-image)
- [Deployment](#deployment)

<!-- END doctoc generated TOC please keep comment here to allow auto update -->

## Environment variable

Notification module requires 1 environment variable to start. This environment variable name
is `ADYEN_INTEGRATION_CONFIG` and it must contain settings as attributes in a JSON structure.

```
{
  "commercetools": {
    "commercetoolsProjectKey1": {
      "clientId": "xxx",
      "clientSecret": "xxx"
    },
    "commercetoolsProjectKey2": {
      "clientId": "xxx",
      "clientSecret": "xxx"
    }
  },
  "adyen": {
    "adyenMerchantAccount1": {
      "enableHmacSignature": "true",
      "secretHmacKey": "secretKey"
    },
    "adyenMerchantAccount2": {
      "enableHmacSignature": "true",
      "secretHmacKey": "secretKey",
      "enableBasicAuth": "true",
      "ctpProjectKey": "commercetoolsProjectKey2",
      "authentication": {
        "scheme": "basic",
        "username": "xxx",
        "password": "xxx"
      }
    }
  },
  "port": 8081
}
```

`ADYEN_INTEGRATION_CONFIG` JSON structure contains different `attribute groups and optional attributes` as described below:

- `adyen` attribute group: Multiple child attributes can be provided in the `adyen` attribute. Each direct child attribute must represent an adyen merchant account.
- `commercetools` attribute group: Multiple child attributes can be provided in the `commercetools` attribute. Each direct child attribute must represent a commercetools project.
- `standalone optional attributes` : Standalone attributes can be set as direct child attributes in `the root of the JSON`.

#### Preparing the credentials

- commercetools project credentials:
  - If you don't have the commercetools OAuth credentials,[create a commercetools API Client](https://docs.commercetools.com/getting-started.html#create-an-api-client).
    - Note that extension module requires `manage_payments` [scopes](https://docs.commercetools.com/http-api-scopes) for the integration and `manage_types` [scopes](https://docs.commercetools.com/http-api-scopes) for setting up required resources.

### Required attributes

| Group           | Name           | Content                                                      |
| --------------- | -------------- | ------------------------------------------------------------ |
| `commercetools` | `clientId`     | OAuth 2.0 `client_id` and can be used to obtain a token.     |
| `commercetools` | `clientSecret` | OAuth 2.0 `client_secret` and can be used to obtain a token. |

### Optional attributes

| Group           | Name                         | Content                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Default value                                                                                         |
| --------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| `adyen`         | `enableHmacSignature`        | Verify the integrity of notifications using [Adyen HMAC signatures](https://docs.adyen.com/development-resources/webhooks/verify-hmac-signatures). The module does not start if both this field and `enableBasicAuth` are false. (⚠️ If deploying in Connect, set this field to false and `enableBasicAuth` to true)                                                                                                                                                                                                                                                                                                                                                                                               | true                                                                                                  |
| `adyen`         | `secretHmacKey`              | The generated secret HMAC key that is linked to a Adyen **Standard Notification** endpoint                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |                                                                                                       |
| `adyen`         | `enableBasicAuth`            | Boolean attribute. When set to "true", the [Adyen Generic Pending webhook](https://docs.adyen.com/development-resources/webhooks/webhook-types/#other-webhooks) (`eventCode: PENDING`) is registered by `npm run setup-resources` and every incoming `PENDING` notification is authenticated with [basic authentication over HTTPS](https://docs.adyen.com/development-resources/webhooks/secure-webhooks/). Generic Pending webhooks do not support HMAC signatures. If `enableHmacSignature` is false, standard notifications are authenticated the same way. When disabled, incoming `PENDING` notifications are logged and dropped (never processed unauthenticated). Requires the `authentication` attribute. | false                                                                                                 |
| `adyen`         | `authentication`             | Basic authentication credentials of the standard and the Generic Pending webhook: `{ "scheme": "basic", "username": "xxx", "password": "xxx" }`. The same credentials are configured in Adyen when the webhook is created by `npm run setup-resources` and are validated against the `Authorization` header of every incoming `PENDING` notification and, if `enableHmacSignature` is false, of every standard notification. Required when `enableBasicAuth` is "true".                                                                                                                                                                                                                                            |                                                                                                       |
| `adyen`         | `ctpProjectKey`              | Key of the commercetools project that the Adyen merchant account belongs to. Adyen Generic Pending webhooks carry no `metadata.ctProjectKey`, so `npm run setup-resources` registers the Generic Pending webhook at `<notificationBaseUrl>/notifications/<ctpProjectKey>` and incoming `PENDING` notifications are resolved to this project. Must match a project key of the `commercetools` group. Required when `enableBasicAuth` is "true".                                                                                                                                                                                                                                                                     |                                                                                                       |
| `adyen`         | `notificationBaseUrl`        | Publicly available URL of the Notification module. In case of any payment changes, Adyen will call this URL and pass the notification in body. This attribute is used when calling `npm run setup-resources`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |                                                                                                       |
| `adyen`         | `apiKey`                     | This key will be used to make authenticated API requests to Adyen. This attribute is used when calling `npm run setup-resources`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |                                                                                                       |
| `commercetools` | `apiUrl`                     | The commercetools HTTP API is hosted at that URL.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `https://api.europe-west1.gcp.commercetools.com`                                                      |
| `commercetools` | `authUrl`                    | The commercetools’ OAuth 2.0 service is hosted at that URL.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `https://auth.europe-west1.gcp.commercetools.com`                                                     |
| /               | `adyenPaymentMethodsToNames` | Key-value object where key is `paymentMethod` returned in the notification and value is the custom localized name that will be saved in CTP `payment.paymentMethodInfo.method`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `{scheme: {en: 'Credit Card'}, pp: {en: 'PayPal'}, klarna: {en: 'Klarna'}, gpay: {en: 'Google Pay'}}` |
| /               | `removeSensitiveData`        | Boolean attribute. When set to "false", Adyen fields with additional information about the payment will be saved in the interface interaction and in the custom fields.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | true                                                                                                  |
| /               | `port`                       | The port number on which the application will run. (⚠️ If deploying in Connect, it is required to set the field to 8080)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | 443                                                                                                   |
| /               | `logLevel`                   | The log level (`trace`, `debug`, `info`, `warn`, `error`, `fatal`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `info`                                                                                                |
| /               | `keepAliveTimeout`           | Milliseconds to keep a socket alive after the last response ([Node.js docs](https://nodejs.org/dist/latest/docs/api/http.html#http_server_keepalivetimeout)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Node.js default (5 seconds)                                                                           |

### Standalone Optional Attributes

`Standalone optional attributes` should be set as direct child attributes in `ADYEN_INTEGRATION_CONFIG`, as displayed below:

```
{
  "commercetools": {...},
  "adyen": {...},
  "getAdyenPaymentMethodsToNames": {
    "visa": {"en": "Credit card visa"},
    "gpay": {"en": "Google Pay"}
  },
  "logLevel": "DEBUG",
  "port": 8080,
  "keepAliveTimeout": 10000,
  "removeSensitiveData": false
}
```

### External file configuration

In case you have a huge configuration that reaches above the environment limits (e.g the total size of all environment variables on AWS Lambda can't exceed 4 KB.), you could use the external file configuration instead of setting `ADYEN_INTEGRATION_CONFIG` environment variable. The notification module will look for the `.notificationrc` file in the `notification` folder. The file should contain the same JSON content as it's defined with environment variable.

> **Security note.** The file lookup is done with the [`rc`](https://github.com/dominictarr/rc#standards) module, which is a wider trust boundary than the environment variable: it merges every `.notificationrc` found in the working directory and its parent directories, in `$HOME` (`~/.notificationrc`, `~/.notification/config`, `~/.config/notification`) and in `/etc`, plus any `notification_*` environment variables and `--` command line flags. Anyone who can place such a file or variable where the process runs can change credentials, URLs and feature flags. Prefer `ADYEN_INTEGRATION_CONFIG`; if you must use the file, restrict its permissions, run the process in a dedicated working directory, and do not pass untrusted command line arguments. When configuration is loaded from a file the module logs a `WARN` line at startup listing the files it used.

## Commercetools project requirements

Resources below are required for the notification module to operate correctly.

1. [Payment-interface-interaction custom type](../resources/payment-interface-interaction-type.json)

You can create these by running the command `npm run setup-resources` as below, the command requires the `ADYEN_INTEGRATION_CONFIG` to be set as an environment variable. Be aware that this command also sets up [the notification webhook in Adyen](./IntegrationGuide.md#step-1-set-up-notification-webhook-and-generate-hmac-signature) and, when `enableBasicAuth` is "true", [the Generic Pending webhook](./IntegrationGuide.md#generic-pending-webhook-basic-authentication).

```bash
export ADYEN_INTEGRATION_CONFIG=xxxx
npm run setup-resources
```

## Running

### Docker

Refer to our [docker hub](https://hub.docker.com/r/commercetools/commercetools-adyen-integration-notification/tags) page
to see the latest releases and tags.

#### Running the Docker image

```bash
    docker run \
    -e ADYEN_INTEGRATION_CONFIG=xxxxxx \
    commercetools/commercetools-adyen-integration-notification:vX.X.X
```

Release images are published with a BuildKit provenance attestation and an SBOM attached to the image index, and a GitHub build-provenance attestation per digest. For production deployments pin the image by its immutable digest instead of the mutable version tag. The digests are printed in the job summary of the `CD` workflow run for the release, or can be resolved with:

```bash
    docker buildx imagetools inspect commercetools/commercetools-adyen-integration-notification:vX.X.X --format '{{json .Manifest.Digest}}'
```

and used as `commercetools/commercetools-adyen-integration-notification@sha256:...`. The provenance can be verified with the GitHub CLI:

```bash
    gh attestation verify oci://index.docker.io/commercetools/commercetools-adyen-integration-notification@sha256:... --repo Adyen/adyen-commercetools
```

## Deployment

Notification module supports different deployment [options](/deployment-examples). It could be either hosted
on-premises (run docker containers behind the load balancer) or deployed as a serverless application.
