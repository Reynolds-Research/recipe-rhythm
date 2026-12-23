/**
 * nativeApp.js — the few things that differ inside the iPhone app (PRD-010).
 *
 * Mental model: the iPhone app is a picture frame around this same website.
 * Capacitor is the frame; `Capacitor.isNativePlatform()` asks "am I hanging in
 * the frame, or open in a browser?". In a browser everything here does nothing,
 * so the website behaves exactly as before.
 *
 * Sharing works like a mailbox. The Share menu entry (ios/App/ShareExtension)
 * is a separate little program that can't talk to this page, so it drops what
 * she shared in the mailbox and opens the app. `onSharedRecipe` empties the
 * mailbox when the app starts and each time she comes back to it
 * (ios/App/App/SharedRecipePlugin.swift is the postman).
 */
import { Capacitor, registerPlugin } from '@capacitor/core'

const SharedRecipe = registerPlugin('SharedRecipe')

export const isNativeApp = () => Capacitor.isNativePlatform()

function toFile(base64, i) {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
  return new File([bytes], `shared-${i + 1}.jpg`, { type: 'image/jpeg' })
}

/**
 * What she shared → one of Forage's own ways in, or null if there's nothing.
 * A link sent as a link wins: pictures beside it are usually just its thumbnail.
 * Then pictures, then text. Apps often share a link inside a sentence ("Look
 * at this! https://…"), so text is searched for one.
 *
 * @returns {{ kind: 'images', files: File[] } | { kind: 'link', url: string } | { kind: 'words', text: string } | null}
 */
export function readShared({ images = [], url = '', text = '' } = {}) {
  if (/^https?:/i.test(url)) return { kind: 'link', url }
  if (images.length) return { kind: 'images', files: images.map(toFile) }
  const link = text?.match(/https?:\/\/[^\s<>"]+/i)?.[0]
  if (link) return { kind: 'link', url: link.replace(/[.,;:!?)\]]+$/, '') }
  return text?.trim() ? { kind: 'words', text: text.trim() } : null
}

/** Calls `onShared` with each thing she shares. Returns a function that stops it. */
export function onSharedRecipe(onShared) {
  if (!isNativeApp()) return () => {}
  let stopped = false
  const collect = async () => {
    try {
      if (stopped) return
      const shared = readShared(await SharedRecipe.take())
      if (shared) onShared(shared)
    } catch (err) {
      console.error('[nativeApp] could not read what was shared:', err?.message || err)
    }
  }
  const listening = SharedRecipe.addListener('shared', collect)
  collect()
  return () => {
    stopped = true
    Promise.resolve(listening).then((l) => l?.remove?.()).catch(() => {})
  }
}
