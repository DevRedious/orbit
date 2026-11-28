import { expect, test } from 'bun:test'
import { LANGUAGES } from './languages'
import { resources } from './resources'

type Tree = { [key: string]: string | Tree }

/** `path → string` for every leaf of a catalog tree. */
function leaves(tree: Tree, prefix = ''): Map<string, string> {
  const out = new Map<string, string>()
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key
    if (typeof value === 'string') out.set(path, value)
    else for (const [leaf, text] of leaves(value, path)) out.set(leaf, text)
  }
  return out
}

const placeholders = (text: string) => [...text.matchAll(/\{\{\s*([\w.]+)[^}]*\}\}/g)].map((match) => match[1]).sort()

const source = leaves(resources.en as unknown as Tree)

/** The English key a translation's key answers: itself, or `x_other` for an extra plural form (`x_few`, `x_many`…). */
function sourceKey(key: string): string | undefined {
  if (source.has(key)) return key
  const plural = /^(.*)_(zero|two|few|many)$/.exec(key)
  return plural && source.has(`${plural[1]}_other`) ? `${plural[1]}_other` : undefined
}

for (const language of LANGUAGES.filter((language) => language !== 'en')) {
  const catalog = leaves(resources[language] as unknown as Tree)

  test(`${language} has exactly the English keys, plus the plural forms its language needs`, () => {
    expect([...catalog.keys()].filter((key) => source.has(key)).sort()).toEqual([...source.keys()].sort())
    expect([...catalog.keys()].filter((key) => sourceKey(key) === undefined)).toEqual([])
  })

  test(`${language} keeps every interpolation of the English text`, () => {
    const mismatches = [...catalog].filter(([key, translated]) => {
      const english = source.get(sourceKey(key) ?? '')
      return english !== undefined && placeholders(translated).join() !== placeholders(english).join()
    })
    expect(mismatches.map(([key]) => key)).toEqual([])
  })

  test(`${language} has no empty string`, () => {
    expect([...catalog].filter(([, text]) => !text.trim()).map(([key]) => key)).toEqual([])
  })
}
