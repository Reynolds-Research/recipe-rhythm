import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import { amazonIngredients, toAmazonLine, wholeFoodsPageUrl, WHOLE_FOODS_LIST_URL } from '../amazonHandoff'

/** What Amazon gets for one line, as [name, amount, unit]. */
function sent(name, quantity) {
  const line = toAmazonLine({ name, quantity })
  const [{ amount, unit }] = line.quantityList
  return [line.name, amount, unit]
}

describe('toAmazonLine: a grocery line in the shape Amazon reads', () => {
  it.each([
    // The wordings that found their item at Whole Foods on 2026-12-22.
    ['lean ground turkey', '1½ lb', 1.5, 'pounds'],
    ['pasta', '12 oz', 12, 'ounces'],
    ['bell pepper', '2', 2, 'count'],
    ['green onions', '1 bunch', 1, 'bunch'],
    ['chicken broth', '1 carton', 1, 'carton'],
    ['sour cream', '1 container', 1, 'container'],
    // Other amounts from the household's real lists.
    ['chicken sausage', '¾ lb', 0.75, 'pounds'],
    ['pork chops', '1 1/4 lbs', 1.25, 'pounds'],
    ['spinach', '1 bag (5 oz)', 1, 'bag'],
    ['diced tomatoes', '1 (28 oz) can', 1, 'can'],
    ['black beans', '2 cans', 2, 'can'],
    ['cilantro', '2 bunches', 2, 'bunch'],
    ['sandwich bread', '2 loaves', 2, 'loaf'],
    ['cabbage', '1 large head', 1, 'head'],
  ])('%s, %s', (name, quantity, amount, unit) => {
    expect(sent(name, quantity)).toEqual([name, amount, unit])
  })

  it('counts things when the word after the number is not a unit', () => {
    expect(sent('avocado', '2 avocados')).toEqual(['avocado', 2, 'count'])
  })

  it.each([[null], [''], ['to taste'], ['0']])('asks for one when the amount is %j', (quantity) => {
    expect(sent('paper towels', quantity)).toEqual(['paper towels', 1, 'count'])
  })

  it.each([['500 g'], ['8 slices'], ['4 tsp'], ['2 tbsp'], ['3 sprigs']])(
    'asks for one, not a pile, when %s is a kitchen measure rather than something she buys by number',
    (quantity) => {
      expect(sent('butter', quantity)).toEqual(['butter', 1, 'count'])
    },
  )

  it.each([
    ['1 lb + 8 oz', 1.5, 'pounds'],
    ['1 can + 1 can', 2, 'can'],
  ])('adds up %s', (quantity, amount, unit) => {
    expect(sent('food', quantity)).toEqual(['food', amount, unit])
  })

  it.each([
    ['28 oz can', 1, 'can'],
    ['12 oz package', 1, 'package'],
  ])('%s is one pack of that size', (quantity, amount, unit) => {
    expect(sent('food', quantity)).toEqual(['food', amount, unit])
  })

  it.each([
    ['12oz', 12, 'ounces'],
    ['1½lb', 1.5, 'pounds'],
    ['about 2 lbs', 2, 'pounds'],
    ['2-3 lbs', 3, 'pounds'],
    ['1 to 2 lb', 2, 'pounds'],
  ])('reads %s, buying the larger end of a range', (quantity, amount, unit) => {
    expect(sent('food', quantity)).toEqual(['food', amount, unit])
  })

  it.each([
    ['boneless skinless chicken thighs', 'boneless chicken thighs'],
    ['Boneless, skinless chicken breasts', 'Boneless chicken breasts'],
    ['skinless boneless chicken thighs', 'boneless chicken thighs'],
    ['skinless, boneless chicken thighs', 'boneless chicken thighs'],
  ])('drops "skinless" next to "boneless" (Amazon finds nothing for the pair): %s', (name, expected) => {
    expect(sent(name, '1½ lb')[0]).toBe(expected)
  })

  it('keeps "skinless" on its own', () => {
    expect(sent('skinless salmon', '1 lb')[0]).toBe('skinless salmon')
  })
})

describe('amazonIngredients: the whole list', () => {
  it('is the JSON the hidden form field carries, in list order', () => {
    const json = amazonIngredients([
      { name: 'jalapeño', quantity: '1' },
      { name: 'paper towels', quantity: null },
    ])
    expect(JSON.parse(json)).toEqual({
      ingredients: [
        { name: 'jalapeño', quantityList: [{ unit: 'count', amount: 1 }] },
        { name: 'paper towels', quantityList: [{ unit: 'count', amount: 1 }] },
      ],
    })
  })

  it('goes to the Whole Foods store, not Amazon Fresh', () => {
    const url = new URL(WHOLE_FOODS_LIST_URL)
    expect(url.origin + url.pathname).toBe('https://www.amazon.com/afx/ingredients/landing')
    expect(atob(url.searchParams.get('almBrandId'))).toContain('Whole Foods')
  })
})

describe('wholeFoodsPageUrl: the iPhone app’s way to Amazon', () => {
  it('carries the whole list after the #, odd characters included', () => {
    const items = [{ name: 'jalapeño & "lime" #1 50% off', quantity: '1½ lb' }]
    const url = new URL(wholeFoodsPageUrl(items, 'https://app.test'))
    expect(url.origin + url.pathname + url.search).toBe('https://app.test/whole-foods.html')
    expect(decodeURIComponent(url.hash.slice(1))).toBe(amazonIngredients(items))
  })

  it('the page posts to the same Amazon address as the button', () => {
    expect(fs.readFileSync('public/whole-foods.html', 'utf8')).toContain(`action="${WHOLE_FOODS_LIST_URL}"`)
  })
})
