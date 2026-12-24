// Gets the two things Apple needs to accept a build, a signing certificate and
// one permission slip (a "provisioning profile") for each part of the app, and
// throws them away afterwards. Run by scripts/ios-upload.sh:
//   node scripts/ios-sign.mjs make <folder>     node scripts/ios-sign.mjs remove <folder>
//
// Xcode can normally do this itself. It can't for an app with an App Group: it
// looks the group up on a page that refuses API keys ("Authentication failed").
//
// Only what this script made is ever removed. Builds already sent to Apple keep
// working without the certificate, because Apple signs them again itself.
import { execFileSync } from 'node:child_process'
import { Buffer } from 'node:buffer'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { appleClient } from './ios-check-key.mjs'

export const PROFILE_PREFIX = 'Recipe Rhythm upload'

// Stops with what Apple answered. The log is public, so only its code is shown.
function mustWork(answer, what) {
  if (answer.status >= 200 && answer.status < 300) return answer.data
  throw new Error(`${what} (Apple answered ${answer.status} ${answer.code ?? ''}).`)
}

export async function makeSigning({ apple, appId, csr, onMade }) {
  // Slips left behind by a run that was cut off.
  const old = mustWork(await apple('GET', '/profiles?limit=200'), 'Could not list the profiles')
  for (const profile of old.filter((entry) => entry.attributes.name.startsWith(PROFILE_PREFIX))) {
    await apple('DELETE', `/profiles/${profile.id}`)
  }

  const certificate = mustWork(
    await apple('POST', '/certificates', {
      type: 'certificates',
      attributes: { certificateType: 'DISTRIBUTION', csrContent: csr },
    }),
    'Could not create the signing certificate. Apple allows only a few at a time: see developer.apple.com/account/resources/certificates',
  )
  onMade(`/certificates/${certificate.id}`)

  const ids = mustWork(await apple('GET', `/bundleIds?filter[identifier]=${appId}&limit=200`), 'Could not list the App IDs')
  const profiles = {}
  for (const id of [appId, `${appId}.share`]) {
    const registered = ids.find((entry) => entry.attributes.identifier === id)
    if (!registered) throw new Error(`The App ID ${id} is not registered.`)
    const profile = mustWork(
      await apple('POST', '/profiles', {
        type: 'profiles',
        attributes: { name: `${PROFILE_PREFIX} ${id}`, profileType: 'IOS_APP_STORE' },
        relationships: {
          bundleId: { data: { type: 'bundleIds', id: registered.id } },
          certificates: { data: [{ type: 'certificates', id: certificate.id }] },
        },
      }),
      `Could not create the profile for ${id}`,
    )
    onMade(`/profiles/${profile.id}`)
    const content = Buffer.from(profile.attributes.profileContent, 'base64')
    if (!content.includes(`<string>group.${appId}</string>`)) {
      throw new Error(`The App ID ${id} doesn't have the group group.${appId} picked (step 2 under "Once: Apple").`)
    }
    profiles[id] = { name: profile.attributes.name, uuid: profile.attributes.uuid, content }
  }
  return { certificate: Buffer.from(certificate.attributes.certificateContent, 'base64'), profiles }
}

export function exportOptions({ teamId, profiles }) {
  const slips = Object.entries(profiles).map(([id, { name }]) => `<key>${id}</key><string>${name}</string>`)
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>method</key><string>app-store-connect</string>
  <key>destination</key><string>export</string>
  <key>teamID</key><string>${teamId}</string>
  <key>signingStyle</key><string>manual</string>
  <key>signingCertificate</key><string>Apple Distribution</string>
  <key>provisioningProfiles</key><dict>${slips.join('')}</dict>
  <key>manageAppVersionAndBuildNumber</key><false/>
</dict></plist>
`
}

async function make(folder) {
  const { appId } = JSON.parse(fs.readFileSync('capacitor.config.json', 'utf8'))
  const { privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs1', format: 'pem' },
  })
  fs.writeFileSync(path.join(folder, 'signing.pem'), privateKey, { mode: 0o600 })
  const csr = execFileSync('openssl', ['req', '-new', '-key', path.join(folder, 'signing.pem'), '-subj', '/CN=Recipe Rhythm upload'], { encoding: 'utf8' })

  const { certificate, profiles } = await makeSigning({
    apple: appleClient(),
    appId,
    csr,
    // Noted one at a time, so "remove" works even if the next step fails.
    onMade: (item) => fs.appendFileSync(path.join(folder, 'made.txt'), `${item}\n`),
  })
  fs.writeFileSync(path.join(folder, 'signing.cer'), certificate)
  const shelf = path.join(process.env.HOME, 'Library/Developer/Xcode/UserData/Provisioning Profiles')
  fs.mkdirSync(shelf, { recursive: true })
  for (const { uuid, content } of Object.values(profiles)) {
    fs.writeFileSync(path.join(shelf, `${uuid}.mobileprovision`), content)
  }
  fs.writeFileSync(path.join(folder, 'export.plist'), exportOptions({ teamId: process.env.TEAM_ID, profiles }))
  console.log('Signing certificate and both profiles are ready, App Group included.')
}

async function remove(folder) {
  const list = path.join(folder, 'made.txt')
  if (!fs.existsSync(list)) return
  const apple = appleClient()
  // Profiles first: they depend on the certificate.
  for (const item of fs.readFileSync(list, 'utf8').trim().split('\n').reverse()) {
    const { status } = await apple('DELETE', item)
    if (status !== 204) console.log(`::warning::Could not remove one ${item.split('/')[1]} entry from the Apple account (${status}).`)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , action, folder] = process.argv
  await (action === 'make' ? make : remove)(folder).catch((error) => {
    console.log(`::error::${error.message}`)
    process.exit(1)
  })
}
