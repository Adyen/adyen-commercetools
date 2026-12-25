import { expect } from 'chai'
import sinon from 'sinon'
import config from '../../../../src/config/config.js'
import ctpClientBuilder from '../../../../src/ctp.js'
import { generateMissingCredentials } from '../../../../src/config/init/ensure-credentials.js'

describe('generateMissingCredentials', () => {
  const [firstProjectKey, secondProjectKey] = config.getAllCtpProjectKeys()
  let sandbox
  let originalConnectServiceUrl

  beforeEach(() => {
    sandbox = sinon.createSandbox()
    originalConnectServiceUrl = process.env.CONNECT_SERVICE_URL
    delete process.env.CONNECT_SERVICE_URL
  })

  afterEach(() => {
    sandbox.restore()
    if (originalConnectServiceUrl === undefined)
      delete process.env.CONNECT_SERVICE_URL
    else process.env.CONNECT_SERVICE_URL = originalConnectServiceUrl
  })

  function stubProjectsWithoutCredentials(...ctpProjectKeys) {
    const getCtpConfig = config.getCtpConfig
    sandbox.stub(config, 'getCtpConfig').callsFake((ctpProjectKey) => {
      const ctpConfig = getCtpConfig(ctpProjectKey)
      if (ctpProjectKeys.includes(ctpProjectKey))
        delete ctpConfig.authentication
      return ctpConfig
    })
    return sandbox.stub(config, 'setAuthentication')
  }

  // `destinations` contains the API extension destination by project key
  function stubApiExtensions(destinations = {}) {
    return sandbox
      .stub(ctpClientBuilder, 'get')
      .callsFake(async ({ projectKey }) => ({
        builder: { extensions: {} },
        fetchByKey: async () => {
          const destination = destinations[projectKey]
          if (destination) return { body: { destination } }
          throw Object.assign(new Error('Not found'), { statusCode: 404 })
        },
      }))
  }

  async function getError() {
    try {
      await generateMissingCredentials()
    } catch (e) {
      return e
    }
    return undefined
  }

  it('generates different credentials for each project that has none', async () => {
    stubApiExtensions({
      // an API extension that was created by a version without mandatory authentication
      [secondProjectKey]: { type: 'HTTP', url: 'https://extension' },
    })
    const setAuthentication = stubProjectsWithoutCredentials(
      firstProjectKey,
      secondProjectKey,
    )

    const generated = await generateMissingCredentials()

    expect(Object.keys(generated)).to.deep.equal([
      firstProjectKey,
      secondProjectKey,
    ])
    expect(generated[firstProjectKey].scheme).to.equal('basic')
    expect(generated[firstProjectKey].password).to.have.lengthOf.at.least(32)
    expect(generated[firstProjectKey].password).to.not.equal(
      generated[secondProjectKey].password,
    )
    sinon.assert.calledWith(
      setAuthentication,
      firstProjectKey,
      generated[firstProjectKey],
    )
  })

  it('keeps configured credentials', async () => {
    const getCtpClient = stubApiExtensions()
    const setAuthentication = sandbox.stub(config, 'setAuthentication')

    expect(await generateMissingCredentials()).to.deep.equal({})
    sinon.assert.notCalled(setAuthentication)
    sinon.assert.notCalled(getCtpClient)
  })

  it('fails on commercetools Connect, where the configuration can not be updated by the setup', async () => {
    process.env.CONNECT_SERVICE_URL = 'https://service.commercetools.app'
    const setAuthentication = stubProjectsWithoutCredentials(firstProjectKey)

    expect((await getError()).message).to.contain(`[${firstProjectKey}]`)
    sinon.assert.notCalled(setAuthentication)
  })

  it('fails without generating anything if an API extension already sends credentials', async () => {
    const setAuthentication = stubProjectsWithoutCredentials(
      firstProjectKey,
      secondProjectKey,
    )
    stubApiExtensions({
      [secondProjectKey]: {
        type: 'HTTP',
        url: 'https://extension',
        authentication: { type: 'AuthorizationHeader', headerValue: '****' },
      },
    })

    const error = await getError()

    expect(error.message).to.contain(`[${secondProjectKey}]`)
    expect(error.message).to.not.contain(firstProjectKey)
    sinon.assert.notCalled(setAuthentication)
  })

  it('fails if the API extension can not be fetched', async () => {
    const setAuthentication = stubProjectsWithoutCredentials(firstProjectKey)
    sandbox.stub(ctpClientBuilder, 'get').resolves({
      builder: { extensions: {} },
      fetchByKey: async () => {
        throw Object.assign(new Error('Forbidden'), { statusCode: 403 })
      },
    })

    expect((await getError()).message).to.equal('Forbidden')
    sinon.assert.notCalled(setAuthentication)
  })
})
