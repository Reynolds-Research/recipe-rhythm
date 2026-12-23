import fs from 'node:fs'
import { describe, it, expect } from 'vitest'

// The repo is public and the TestFlight key can publish apps, so these are
// locks, not style. If one fails, read docs/ios-testflight.md before changing it.
const workflow = fs.readFileSync('.github/workflows/ios.yml', 'utf8')
const triggers = workflow.slice(workflow.indexOf('\non:'), workflow.indexOf('\npermissions:'))
const testflight = workflow.slice(workflow.indexOf('\n  testflight:'))
const rest = workflow.replace(testflight, '')

describe('The TestFlight upload (PRD-010 1.6)', () => {
  it('runs only when started by hand, on main', () => {
    expect(triggers.match(/^ {2}\w+:/gm)).toEqual(['  pull_request:', '  workflow_dispatch:'])
    expect(testflight).toContain("if: github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main'")
  })

  it('takes its key from the locked environment; nothing else sees a secret', () => {
    expect(testflight).toContain('environment: testflight')
    expect(rest).not.toMatch(/\$\{\{\s*secrets/)
  })

  it('no signing key is committed', () => {
    const files = fs.readdirSync('ios', { recursive: true }).map(String)
    expect(files.filter((f) => /\.(p8|p12|mobileprovision|cer)$/.test(f))).toEqual([])
    expect(workflow).not.toContain('BEGIN PRIVATE KEY')
  })
})
