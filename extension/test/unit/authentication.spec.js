import { expect } from 'chai'
import sinon from 'sinon'
import config from '../../src/config/config.js'
import {
  generateBasicAuthorizationHeaderValue,
  getAuthorizationRequestHeader,
  getStoredCredential,
  hasValidAuthorizationHeader,
} from '../../src/validator/authentication.js'

describe('Authentication unit test', () => {
  const ctpDummyConfig = {
    clientId: 'clientId',
    clientSecret: 'clientSecret',
    projectKey: 'ctpProjectKey1',
    apiUrl: 'https://api.europe-west1.gcp.commercetools.com',
    authUrl: 'https://auth.europe-west1.gcp.commercetools.com',
    authentication: {
      scheme: 'basic',
      username: 'Aladdin',
      password: 'open sesame',
    },
  }
  it('if authentication object is found in config, it generates basic authorization header value', () => {
    const sandbox = sinon.createSandbox()
    sandbox.stub(config, 'getCtpConfig').returns(ctpDummyConfig)
    const result = generateBasicAuthorizationHeaderValue(
      ctpDummyConfig.projectKey,
    )
    expect(result).to.equal('Basic QWxhZGRpbjpvcGVuIHNlc2FtZQ==')
    sandbox.restore()
  })

  it('if authentication object is not found in config, it generates nothing', () => {
    ctpDummyConfig.authentication = undefined
    const sandbox = sinon.createSandbox()
    sandbox.stub(config, 'getCtpConfig').returns(ctpDummyConfig)
    const result = generateBasicAuthorizationHeaderValue(
      ctpDummyConfig.projectKey,
    )
    expect(result).to.not.exist
    sandbox.restore()
  })

  it('returns null for a project key that is not configured, instead of throwing', () => {
    const sandbox = sinon.createSandbox()
    sandbox
      .stub(config, 'getCtpConfig')
      .throws(
        new Error(
          'Configuration is not provided. Please update the configuration. ctpProjectKey: ["unknown-key"]',
        ),
      )
    expect(() => getStoredCredential('unknown-key')).to.not.throw()
    expect(getStoredCredential('unknown-key')).to.equal(null)
    sandbox.restore()
  })

  it('validates basic auth credentials: accepts the correct header and rejects a wrong one', () => {
    const storedCredential = { username: 'Aladdin', password: 'open sesame' }
    const correct = `Basic ${Buffer.from('Aladdin:open sesame').toString(
      'base64',
    )}`
    const wrongPassword = `Basic ${Buffer.from('Aladdin:wrong').toString(
      'base64',
    )}`
    expect(hasValidAuthorizationHeader(storedCredential, correct)).to.equal(
      true,
    )
    expect(
      hasValidAuthorizationHeader(storedCredential, wrongPassword),
    ).to.equal(false)
    expect(hasValidAuthorizationHeader(storedCredential, undefined)).to.equal(
      false,
    )
  })

  it('reads the authorization header regardless of the case of its name', () => {
    for (const name of ['authorization', 'Authorization', 'AUTHORIZATION'])
      expect(
        getAuthorizationRequestHeader({ headers: { [name]: 'Basic x' } }),
      ).to.equal('Basic x')
    expect(getAuthorizationRequestHeader({ headers: {} })).to.equal(undefined)
    expect(getAuthorizationRequestHeader({})).to.equal(undefined)
  })

  it('accepts a password that contains a colon', () => {
    const credential = { username: 'user', password: 'pass:with:colon' }
    const encode = (value) => `Basic ${Buffer.from(value).toString('base64')}`

    expect(
      hasValidAuthorizationHeader(credential, encode('user:pass:with:colon')),
    ).to.equal(true)
    expect(
      hasValidAuthorizationHeader(credential, encode('user:pass')),
    ).to.equal(false)
  })
})
