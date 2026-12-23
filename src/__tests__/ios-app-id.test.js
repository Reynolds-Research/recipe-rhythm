import fs from 'node:fs'
import { describe, it, expect } from 'vitest'

// The app's ID is written in several files that can't share a variable. If one
// drifts, the Share menu and the app stop finding each other's mailbox.
const ID = JSON.parse(fs.readFileSync('capacitor.config.json', 'utf8')).appId
const read = (file) => fs.readFileSync(file, 'utf8')

describe('The iPhone app ID', () => {
  it('is the one Matt chose; Apple makes it permanent', () => {
    expect(ID).toBe('com.recipe-rhythm')
  })

  it('names the app and its Share menu entry in the Xcode project', () => {
    const ids = [...read('ios/App/App.xcodeproj/project.pbxproj').matchAll(/PRODUCT_BUNDLE_IDENTIFIER = "?([^";]+)"?;/g)]
    expect(new Set(ids.map((m) => m[1]))).toEqual(new Set([ID, `${ID}.share`]))
  })

  it.each([
    'ios/App/App/App.entitlements',
    'ios/App/ShareExtension/ShareExtension.entitlements',
    'ios/App/App/SharedMailbox.swift',
    'scripts/ios-archive.sh',
  ])('names the shared mailbox in %s', (file) => {
    expect(read(file).match(/group\.[\w-]+(\.[\w-]+)+/g)).toEqual([`group.${ID}`])
  })
})
