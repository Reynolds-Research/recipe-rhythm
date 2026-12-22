import { describe, it, expect, vi, beforeEach } from 'vitest'

// The iPhone side is faked: `plugin` stands in for SharedRecipePlugin.swift.
const { plugin, state } = vi.hoisted(() => ({
  plugin: { take: vi.fn(), addListener: vi.fn() },
  state: { native: true },
}))
vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => state.native },
  registerPlugin: () => plugin,
}))

import { onSharedRecipe, readShared } from '../nativeApp'

const NOTHING = { text: '', url: '', images: [] }

describe('readShared: which of Forage’s ways in fits', () => {
  it('nothing shared', () => {
    expect(readShared(NOTHING)).toBeNull()
    expect(readShared({ ...NOTHING, text: '  ' })).toBeNull()
  })

  it('pictures become image files, whatever the caption says', () => {
    const shared = readShared({ ...NOTHING, text: 'see https://a.com', images: [btoa('one'), btoa('two')] })
    expect(shared.kind).toBe('images')
    expect(shared.files.map((f) => [f.name, f.type, f.size])).toEqual([
      ['shared-1.jpg', 'image/jpeg', 3], ['shared-2.jpg', 'image/jpeg', 3],
    ])
  })

  it('a link, on its own or inside a sentence', () => {
    expect(readShared({ ...NOTHING, url: 'https://a.com/soup?x=1' })).toEqual({ kind: 'link', url: 'https://a.com/soup?x=1' })
    expect(readShared({ ...NOTHING, text: 'Try this (https://a.com/soup).' })).toEqual({ kind: 'link', url: 'https://a.com/soup' })
  })

  it('a link beside a picture wins: the picture is usually its thumbnail', () => {
    expect(readShared({ ...NOTHING, url: 'https://a.com', images: [btoa('thumb')] })).toEqual({ kind: 'link', url: 'https://a.com' })
  })

  it('plain words', () => {
    expect(readShared({ ...NOTHING, text: ' Tomato soup, basil ' })).toEqual({ kind: 'words', text: 'Tomato soup, basil' })
  })
})

describe('onSharedRecipe', () => {
  const settle = () => new Promise((r) => setTimeout(r))
  beforeEach(() => {
    vi.clearAllMocks()
    state.native = true
    plugin.take.mockResolvedValue(NOTHING)
    plugin.addListener.mockResolvedValue({ remove: vi.fn() })
  })

  it('does nothing in a browser', () => {
    state.native = false
    onSharedRecipe(vi.fn())()
    expect(plugin.take).not.toHaveBeenCalled()
    expect(plugin.addListener).not.toHaveBeenCalled()
  })

  it('collects what was waiting at launch, then what arrives later', async () => {
    const onShared = vi.fn()
    plugin.take.mockResolvedValueOnce({ ...NOTHING, url: 'https://a.com' })
    onSharedRecipe(onShared)
    await settle()
    expect(onShared).toHaveBeenLastCalledWith({ kind: 'link', url: 'https://a.com' })

    plugin.take.mockResolvedValueOnce({ ...NOTHING, text: 'Chili' })
    await plugin.addListener.mock.calls[0][1]()
    expect(onShared).toHaveBeenLastCalledWith({ kind: 'words', text: 'Chili' })
    expect(onShared).toHaveBeenCalledTimes(2)
  })

  it('stops listening, and leaves the mailbox alone, once stopped', async () => {
    const remove = vi.fn()
    plugin.addListener.mockResolvedValue({ remove })
    onSharedRecipe(vi.fn())()
    await settle()
    expect(remove).toHaveBeenCalled()
    plugin.take.mockClear()
    await plugin.addListener.mock.calls[0][1]()
    expect(plugin.take).not.toHaveBeenCalled()
  })

  it('an older iPhone app without the mailbox does no harm', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    plugin.take.mockRejectedValue(new Error('not implemented'))
    const onShared = vi.fn()
    onSharedRecipe(onShared)
    await settle()
    expect(onShared).not.toHaveBeenCalled()
  })
})
