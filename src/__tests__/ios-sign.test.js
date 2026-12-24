// @vitest-environment node
import { Buffer } from 'node:buffer'
import { describe, it, expect, vi } from 'vitest'
import { exportOptions, makeSigning, PROFILE_PREFIX } from '../../scripts/ios-sign.mjs'

const APP = 'com.recipe-rhythm'
const ok = (data) => ({ status: 200, data })

// A pretend Apple. `group` is what it writes on each permission slip.
function pretendApple({ group = () => `group.${APP}`, certificate = { status: 201 } } = {}) {
  return vi.fn(async (method, path, data) => {
    if (method === 'DELETE') return { status: 204 }
    if (path.startsWith('/bundleIds')) {
      return ok([APP, `${APP}.share`].map((identifier) => ({ id: `id-${identifier}`, attributes: { identifier } })))
    }
    if (method === 'GET') {
      return ok([
        { id: 'old', attributes: { name: `${PROFILE_PREFIX} ${APP}` } },
        { id: 'matts', attributes: { name: 'FamilyHub' } },
      ])
    }
    if (path === '/certificates') {
      return { ...certificate, data: { id: 'CERT', attributes: { certificateContent: Buffer.from('cert').toString('base64') } } }
    }
    const { name } = data.attributes
    const id = name.replace(`${PROFILE_PREFIX} `, '')
    const profileContent = Buffer.from(`signed<string>${group(id)}</string>`).toString('base64')
    return { status: 201, data: { id: `slip-${id}`, attributes: { name, uuid: `uuid-${id}`, profileContent } } }
  })
}

const run = async (apple) => {
  const made = []
  const result = makeSigning({ apple, appId: APP, csr: 'csr', onMade: (item) => made.push(item) })
  return { made, result }
}

describe('Signing the iPhone app for TestFlight', () => {
  it('makes a certificate and a profile for the app and its Share entry, and notes each for removal', async () => {
    const { made, result } = await run(pretendApple())
    expect(Object.keys((await result).profiles)).toEqual([APP, `${APP}.share`])
    expect(made).toEqual(['/certificates/CERT', `/profiles/slip-${APP}`, `/profiles/slip-${APP}.share`])
  })

  it("clears its own leftovers and leaves Matt's other profiles alone", async () => {
    const apple = pretendApple()
    await (await run(apple)).result
    expect(apple.mock.calls.filter(([method]) => method === 'DELETE')).toEqual([['DELETE', '/profiles/old']])
  })

  it('names the App ID whose group is not picked, and still notes what to remove', async () => {
    const { made, result } = await run(pretendApple({ group: (id) => (id === APP ? `group.${APP}` : 'none') }))
    await expect(result).rejects.toThrow(`The App ID ${APP}.share doesn't have the group`)
    expect(made).toHaveLength(3)
  })

  it('says when Apple will not give another certificate', async () => {
    const { made, result } = await run(pretendApple({ certificate: { status: 409, code: 'ENTITY_ERROR' } }))
    await expect(result).rejects.toThrow('Apple allows only a few at a time')
    expect(made).toEqual([])
  })

  it('tells Xcode which profile goes with which part', () => {
    const plist = exportOptions({ teamId: 'TEAM', profiles: { [APP]: { name: 'one' }, [`${APP}.share`]: { name: 'two' } } })
    expect(plist).toContain(`<key>${APP}</key><string>one</string><key>${APP}.share</key><string>two</string>`)
    expect(plist).toContain('<string>manual</string>')
  })
})
