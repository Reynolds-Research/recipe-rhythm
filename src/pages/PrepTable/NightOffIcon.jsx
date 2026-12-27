import { CookingPot, Utensils } from 'lucide-react'

/** The icon for a night off: a pot for leftovers, a fork and knife for anything eaten out. */
export default function NightOffIcon({ name, size = 18, className = '' }) {
  const Icon = /^\s*leftovers?\s*$/i.test(name ?? '') ? CookingPot : Utensils
  return <Icon size={size} className={`shrink-0 ${className}`} aria-hidden="true" />
}
