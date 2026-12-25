# How to run

<!-- START doctoc generated TOC please keep comment here to allow auto update -->
<!-- DON'T EDIT THIS SECTION, INSTEAD RE-RUN doctoc TO UPDATE -->

- [Environment variable](#environment-variable)
  - [Preparing the credentials](#preparing-the-credentials)
  - [Required attributes](#required-attributes)
  - [Authentication](#authentication)
    - [Upgrade from a version without mandatory authentication](#upgrade-from-a-version-without-mandatory-authentication)
  - [Optional attributes](#optional-attributes)
  - [Standalone Optional Attributes](#standalone-optional-attributes)
  - [External file configuration](#external-file-configuration)
- [Commercetools project requirements](#commercetools-project-requirements)
- [Other requirements](#other-requirements)
  - [Affirm payment](#affirm-payment)
- [Running](#running)
  - [Docker](#docker)
    - [Running the Docker image](#running-the-docker-image)
- [Deployment](#deployment)

<!-- END doctoc generated TOC please keep comment here to allow auto update -->

## Environment variable

Extension module requires 1 environment variable to start. This environment variable name is `ADYEN_INTEGRATION_CONFIG` and it must contain settings as attributes in a JSON structure.

```json
{
  "commercetools": {
    "commercetoolsProjectKey1": {
      "clientId": "xxx",
      "clientSecret": "xxx",
      "authentication": {
        "scheme": "basic",
        "username": "xxx",
        "password": "xxx"
      }
    },
    "commercetoolsProjectKey2": {
      "clientId": "xxx",
      "clientSecret": "xxx",
      "authentication": {
        "scheme": "basic",
        "username": "xxx",
        "password": "xxx"
      }
    }
  },
  "adyen": {
    "adyenMerchantAccount1": {
      "apiKey": "xxx"
    },
    "adyenMerchantAccount2": {
      "apiKey": "xxx"
    }
  },
  "adyenPaymentMethodsToNames": {
    "scheme": {
      "en": "Credit Card"
    },
    "pp": {
      "en": "PayPal"
    },
    "klarna": {
      "en": "Klarna"
    },
    "gpay": {
      "en": "Google Pay"
    },
    "affirm": {
      "en": "Affirm"
    }
  }
}
```

`ADYEN_INTEGRATION_CONFIG` JSON structure contains different `attribute groups and optional attributes` as described below:

- `adyen` attribute group: Multiple child attributes can be provided in the `adyen` attribute. Each direct child attribute must represent an adyen merchant account.
- `commercetools` attribute group: Multiple child attributes can be provided in the `commercetools` attribute. Each direct child attribute must represent a commercetools project.
- `standalone optional attributes` : Standalone attributes can be set as direct child attributes in `the root of the JSON`.

### Preparing the credentials

- Adyen credentials:
  - For **test environment** follow the official Adyen [get started guide](https://docs.adyen.com/checkout/get-started) to set up your **test account**, get your API key.
  - For **live environment** follow the official Adyen [documentation](https://docs.adyen.com/user-management/get-started-with-adyen#step-2-apply-for-your-live-account) for details.
- commercetools project credentials:
  - If you don't have the commercetools OAuth credentials,[create a commercetools API Client](https://docs.commercetools.com/getting-started.html#create-an-api-client).
    - Note that extension module requires `manage_payments, view_orders`, `view_customers` [scopes](https://docs.commercetools.com/http-api-scopes) for the integration and `manage_types, manage_extensions` [scopes](https://docs.commercetools.com/http-api-scopes) for setting up required resources.

### Required attributes

| Group           | Name             | Content                                                                                                                                                                                                                     |
| --------------- | ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `adyen`         | `apiKey`         | You'll be making API requests that are authenticated with an [Adyen API key](https://docs.adyen.com/user-management/how-to-get-the-api-key#page-introduction).                                                              |
| `commercetools` | `clientId`       | OAuth 2.0 `client_id` and can be used to obtain a token.                                                                                                                                                                    |
| `commercetools` | `clientSecret`   | OAuth 2.0 `client_secret` and can be used to obtain a token.                                                                                                                                                                |
| `commercetools` | `authentication` | Credentials that commercetools sends with every call of the extension module: `{ "scheme": "basic", "username": "xxx", "password": "xxx" }`. The module does not start without them. See [Authentication](#authentication). |

### Authentication

The extension module accepts a request only if its `Authorization` header contains the `authentication` credentials of the commercetools project. Every other request is rejected with the error code `Unauthorized`. The former `basicAuth` attribute has no effect any more, the check can not be disabled.

`npm run setup-resources` adds the credentials to the commercetools API extension. If a project has no `authentication`, the command generates the credentials and prints them. Add the printed value to `ADYEN_INTEGRATION_CONFIG` before you start the module. If the API extension already sends credentials that are missing in the configuration, the command fails and changes nothing. Add these credentials to the configuration, or new ones if they are lost. On commercetools Connect the command can not update the configuration, so it fails if the credentials are missing. Add them before you deploy.

> After every change of the credentials, commercetools can need up to a minute to send the new ones. The module rejects payment updates with the old credentials, so change them at a time with little traffic.

commercetools sends no `Authorization` header to an API extension with an `AWSLambda` destination. Call the Lambda function through an HTTP destination instead, for example Amazon API Gateway.

#### Upgrade from a version without mandatory authentication

1. Run `npm run setup-resources` of the new version. The running module of the old version ignores the new header if it has no `authentication` configured.
2. Add the credentials to `ADYEN_INTEGRATION_CONFIG`.
3. Wait at least one minute, until commercetools sends the credentials.
4. Deploy the new version.

If `authentication` is already configured, run `npm run setup-resources` once and wait at least one minute before the upgrade, so that the API extension sends the current credentials. On commercetools Connect, add `authentication` to `ADYEN_INTEGRATION_CONFIG` and deploy the new version. The deployment runs `npm run setup-resources`. Payment updates can be rejected until commercetools sends the credentials.

### Optional attributes

| Group           | Name                         | Content                                                                                                                                                                                                                                                                                                                                              | Default value                                                                                                                  |
| --------------- | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `adyen`         | `apiBaseUrl`                 | [Checkout endpoint](https://docs.adyen.com/development-resources/live-endpoints#checkout-endpoints) of Adyen.                                                                                                                                                                                                                                        | `https://checkout-test.adyen.com/v71` (even though it is not required, you **need** to specify a URL for **live environment**) |
| `commercetools` | `apiUrl`                     | The commercetools HTTP API is hosted at that URL.                                                                                                                                                                                                                                                                                                    | `https://api.europe-west1.gcp.commercetools.com`                                                                               |
| `commercetools` | `authUrl`                    | The commercetools’ OAuth 2.0 service is hosted at that URL.                                                                                                                                                                                                                                                                                          | `https://auth.europe-west1.gcp.commercetools.com`                                                                              |
| /               | `adyenPaymentMethodsToNames` | Key-value object where key is `paymentMethod` attribute from Adyen AUTHORIZATION notification and value is the custom localized name that will be saved in CTP `payment.paymentMethodInfo.name`.                                                                                                                                                     | `{scheme: {en: 'Credit Card'}, pp: {en: 'PayPal'}, klarna: {en: 'Klarna'}, gpay: {en: 'Google Pay'}, affirm: {en: 'Affirm'}`   |
| /               | `removeSensitiveData`        | Boolean attribute. When set to "false", Adyen fields with additional information about the payment will be saved in the interface interaction and in the custom fields. This attribute can also be overridden per request by adding `removeSensitiveData` to the request. For an example usage see [Store payment documentation](./StorePayment.md). | true                                                                                                                           |
| /               | `port`                       | The port number on which the application will run.                                                                                                                                                                                                                                                                                                   | 8080                                                                                                                           |
| /               | `logLevel`                   | The log level (`trace`, `debug`, `info`, `warn`, `error`, `fatal`).                                                                                                                                                                                                                                                                                  | `info`                                                                                                                         |
| /               | `keepAliveTimeout`           | Milliseconds to keep a socket alive after the last response ([Node.js docs](https://nodejs.org/dist/latest/docs/api/http.html#http_server_keepalivetimeout)).                                                                                                                                                                                        | Node.js default (5 seconds)                                                                                                    |
| /               | `generateIdempotencyKey`     | If set to true, adyen-integration will generate the idempotency key for capture and refund requests.                                                                                                                                                                                                                                                 | false                                                                                                                          |
| /               | `apiExtensionBaseUrl`        | Publicly available URL of the Extension module. In case of any payment changes, [commercetools API extension](https://docs.commercetools.com/api/projects/api-extensions) will call this URL and pass the payment object in body. This attribute is used when calling `npm run setup-resources`                                                      |                                                                                                                                |

### Standalone Optional Attributes

`Standalone optional attributes` should be set as direct child attributes in `ADYEN_INTEGRATION_CONFIG`, as displayed below:

```
{
  "commercetools": {...},
  "adyen": {...},
  "logLevel": "DEBUG",
  "port": 8080,
  "keepAliveTimeout": 10000,
  "removeSensitiveData": false
}
```

### External file configuration

In case you have a huge configuration that reaches above the environment limits (e.g the total size of all environment variables on AWS Lambda can't exceed 4 KB.), you could use the external file configuration instead of setting `ADYEN_INTEGRATION_CONFIG` environment variable. The extension module will look for the `.extensionrc` file in the `extension` folder. The file should contain the same JSON content as it's defined with environment variable.

> **Security note.** The file lookup is done with the [`rc`](https://github.com/dominictarr/rc#standards) module, which is a wider trust boundary than the environment variable: it merges every `.extensionrc` found in the working directory and its parent directories, in `$HOME` (`~/.extensionrc`, `~/.extension/config`, `~/.config/extension`) and in `/etc`, plus any `extension_*` environment variables and `--` command line flags. Anyone who can place such a file or variable where the process runs can change credentials, URLs and feature flags. Prefer `ADYEN_INTEGRATION_CONFIG`; if you must use the file, restrict its permissions, run the process in a dedicated working directory, and do not pass untrusted command line arguments. When configuration is loaded from a file the module logs a `WARN` line at startup listing the files it used.

## Commercetools project requirements

Resources below are required for the extension module to operate correctly.

1. [The commercetools HTTP API Extension pointing to Adyen extension module](../resources/api-extension.json)
1. [Payment custom type](../resources/web-components-payment-type.json)
1. [Payment-interface-interaction custom type](../resources/payment-interface-interaction-type.json)

First, you will need to configure [ExtensionDraft](../resources/api-extension.json) destination according to your deployment.
A destination contains all info necessary for the commercetools platform to call the extension module. Please follow the [commercetools HTTP API Extension](https://docs.commercetools.com/api/projects/api-extensions#destination) documentation for details.

After you change the destination, you can set up required resources in your commercetools projects by running the script `npm run setup-resources`, the script requires the `ADYEN_INTEGRATION_CONFIG` to be set as an environment variable.

```bash
export ADYEN_INTEGRATION_CONFIG=xxxx
npm run setup-resources
```

## Other requirements

### Affirm payment

Please run following CURL command in order to list out all payment methods in US supported by your Adyen account.`
Make sure Affirm payment is inside the response.

```bash
curl https://checkout-test.adyen.com/v71/paymentMethods \
-H "x-API-key: YOUR_ADYEN_X-API-KEY" \
-H "content-type: application/json" \
-d '{
  "merchantAccount": "YOUR_ADYEN_MERCHANT_ACCOUNT",
  "countryCode": "US",
  "amount": {
    "currency": "USD",
    "value": 1000
  },
  "channel": "Web",
  "shopperLocale": "us-US"
}'
```

If Affirm payment is not supported, please contact Adyen technical support and provide all following information :

- Affirm payment account public API key
- Affirm payment account ARI

Adyen makes use of the provided credential to integrate your account to Affirm payment platform.

For more details about Affirm credential, please visit the [Affirm doc](https://docs.affirm.com/affirm-developers/docs/api-keys) and contact Affirm support through it.

## Running

### Docker

Refer to our [docker hub](https://hub.docker.com/r/commercetools/commercetools-adyen-integration-extension/tags) page to see the latest releases and tags.

#### Running the Docker image

```bash
    docker run \
    -e ADYEN_INTEGRATION_CONFIG=xxxxxx \
    commercetools/commercetools-adyen-integration-extension:vX.X.X
```

Release images are published with a BuildKit provenance attestation and an SBOM attached to the image index, and a GitHub build-provenance attestation per digest. For production deployments pin the image by its immutable digest instead of the mutable version tag. The digests are printed in the job summary of the `CD` workflow run for the release, or can be resolved with:

```bash
    docker buildx imagetools inspect commercetools/commercetools-adyen-integration-extension:vX.X.X --format '{{json .Manifest.Digest}}'
```

and used as `commercetools/commercetools-adyen-integration-extension@sha256:...`. The provenance can be verified with the GitHub CLI:

```bash
    gh attestation verify oci://index.docker.io/commercetools/commercetools-adyen-integration-extension@sha256:... --repo Adyen/adyen-commercetools
```

## Deployment

Extension module supports different deployment [options](/deployment-examples).
It could be either hosted on-premises (run docker containers behind the load balancer) or
deployed as a serverless application.
