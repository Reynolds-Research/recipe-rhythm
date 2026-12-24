// Asks App Store Connect what the TestFlight key can see, after an upload fails.
// Xcode's own messages ("Authentication failed", "Error Downloading App
// Information") don't say what is wrong; these do. Run by .github/workflows/ios.yml:
//   KEY_ID=… ISSUER_ID=… node scripts/ios-check-key.mjs <key.p8>
// That log is public, so this prints findings only, never what Apple sent back.
import crypto from 'node:crypto'
import fs from 'node:fs'
import { pathToFileURL } from 'node:url'

const API = 'https://api.appstoreconnect.apple.com/v1'

export function makeToken({ key, keyId, issuerId, now = Date.now() }) {
  const part = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const iat = Math.floor(now / 1000)
  const body = `${part({ alg: 'ES256', kid: keyId, typ: 'JWT' })}.${part({ iss: issuerId, iat, exp: iat + 300, aud: 'appstoreconnect-v1' })}`
  const signature = crypto.sign('sha256', Buffer.from(body), { key, dsaEncoding: 'ieee-p1363' })
  return `${body}.${signature.toString('base64url')}`
}

// `get(path)` resolves to { status, data }. Returns the problems, worst first.
export async function checkKey(get, appId) {
  // Only an Admin key may list the team's users, so this is the role test.
  const users = await get('/users?limit=1')
  if (users.status === 401) {
    return ['Apple refused the key. APP_STORE_CONNECT_KEY_P8, KEY_ID and ISSUER_ID must all belong to the same Team Key.']
  }
  const problems = []
  if (users.status === 403) {
    problems.push('The key is not an Admin key, so it cannot sign the app. Create a Team Key with the Admin role, then update APP_STORE_CONNECT_KEY_P8 and APP_STORE_CONNECT_KEY_ID.')
  }

  const ids = await get(`/bundleIds?filter[identifier]=${appId}&limit=200`)
  for (const id of [appId, `${appId}.share`]) {
    if (ids.status !== 200) continue
    const registered = ids.data.find((entry) => entry.attributes.identifier === id)
    if (!registered) {
      problems.push(`The App ID ${id} is not registered (step 2 under "Once: Apple").`)
      continue
    }
    // Xcode reports this one as "Authentication failed". Apple doesn't say here
    // which group is picked, only whether App Groups is on.
    const abilities = await get(`/bundleIds/${registered.id}/bundleIdCapabilities`)
    if (abilities.status === 200 && !abilities.data.some((entry) => entry.attributes.capabilityType === 'APP_GROUPS')) {
      problems.push(`App Groups is off for the App ID ${id}. Turn it on and pick group.${appId} (step 2 under "Once: Apple").`)
    }
  }

  const apps = await get(`/apps?filter[bundleId]=${appId}`)
  if (apps.status === 200 && !apps.data.some((app) => app.attributes.bundleId === appId)) {
    problems.push(`App Store Connect has no app with the bundle ID ${appId} (step 3 under "Once: Apple").`)
  }

  if ([users, ids, apps].some((answer) => answer.status !== 200) && problems.length === 0) {
    console.log(`Apple did not answer every question (${users.status}, ${ids.status}, ${apps.status}), so the key is only partly checked.`)
  }
  return problems
}

async function main() {
  const token = makeToken({
    key: fs.readFileSync(process.argv[2], 'utf8'),
    keyId: process.env.KEY_ID.trim(),
    issuerId: process.env.ISSUER_ID.trim(),
  })
  const get = async (path) => {
    const response = await fetch(API + path, { headers: { Authorization: `Bearer ${token}` } })
    const body = await response.json().catch(() => ({}))
    return { status: response.status, data: body.data ?? [] }
  }
  const { appId } = JSON.parse(fs.readFileSync('capacitor.config.json', 'utf8'))
  const problems = await checkKey(get, appId)
  for (const problem of problems) console.log(`::error::${problem} See docs/ios-testflight.md.`)
  if (problems.length > 0) process.exit(1)
  console.log(`Key check finished: no problem found. It can't see whether group.${appId} is the group picked on each App ID.`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.log(`::error::The key could not be checked (${error.code ?? error.name}). If this says ERR_OSSL, APP_STORE_CONNECT_KEY_P8 is not a complete .p8 file.`)
    process.exit(1)
  })
}
