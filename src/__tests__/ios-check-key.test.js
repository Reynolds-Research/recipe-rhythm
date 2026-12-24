// @vitest-environment node
import { Buffer } from 'node:buffer'
import crypto from 'node:crypto'
import { describe, it, expect, vi } from 'vitest'
import { checkKey, makeToken } from '../../scripts/ios-check-key.mjs'

const APP = 'com.recipe-rhythm'
const ids = (...names) => ({ status: 200, data: names.map((identifier) => ({ id: identifier, attributes: { identifier } })) })

// A pretend Apple: everything is set up right unless a test says otherwise.
const apple = (answers = {}) => async (path) => {
  if (path.endsWith('/bundleIdCapabilities')) {
    const off = answers.groupsOff && path.includes(answers.groupsOff)
    return { status: 200, data: off ? [] : [{ attributes: { capabilityType: 'APP_GROUPS' } }] }
  }
  const all = {
    users: { status: 200, data: [] },
    bundleIds: ids(APP, `${APP}.share`),
    apps: { status: 200, data: [{ attributes: { bundleId: APP } }] },
    ...answers,
  }
  return all[path.slice(1).split('?')[0]]
}

describe('The TestFlight key check', () => {
  it('finds nothing wrong when the setup is complete', async () => {
    expect(await checkKey(apple(), APP)).toEqual([])
  })

  it('says when Apple refuses the key', async () => {
    const problems = await checkKey(apple({ users: { status: 401, data: [] } }), APP)
    expect(problems).toEqual([expect.stringContaining('Apple refused the key')])
  })

  it('says when the key is not Admin', async () => {
    const problems = await checkKey(apple({ users: { status: 403, data: [] } }), APP)
    expect(problems).toEqual([expect.stringContaining('not an Admin key')])
  })

  it('names a missing App ID and a missing app', async () => {
    const problems = await checkKey(apple({ bundleIds: ids(APP), apps: { status: 200, data: [] } }), APP)
    expect(problems).toEqual([expect.stringContaining(`${APP}.share is not registered`), expect.stringContaining('has no app')])
  })

  it('names an App ID with App Groups off', async () => {
    const problems = await checkKey(apple({ groupsOff: `${APP}.share` }), APP)
    expect(problems).toEqual([expect.stringContaining(`App Groups is off for the App ID ${APP}.share`)])
  })

  it('does not blame the setup when Apple is down', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const down = { status: 503, data: [] }
    expect(await checkKey(apple({ users: down, bundleIds: down, apps: down }), APP)).toEqual([])
    expect(log).toHaveBeenCalledWith(expect.stringContaining('only partly checked'))
    log.mockRestore()
  })

  it('signs its pass the way Apple checks it', () => {
    const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' })
    const token = makeToken({ key: privateKey.export({ type: 'pkcs8', format: 'pem' }), keyId: 'KEY', issuerId: 'ISSUER' })
    const [head, body, signature] = token.split('.')
    expect(crypto.verify('sha256', Buffer.from(`${head}.${body}`), { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url'))).toBe(true)
    expect(JSON.parse(Buffer.from(head, 'base64url'))).toMatchObject({ alg: 'ES256', kid: 'KEY' })
  })
})
