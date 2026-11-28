/** The CLDR plural forms English does not use; languages such as Polish, Russian or Arabic need some of them. */
type ExtraPluralForm = 'zero' | 'two' | 'few' | 'many'

/** For every `x_other` key of a source catalog, the optional `x_zero`, `x_two`, `x_few` and `x_many` of other languages. */
type ExtraPlurals<T> = { [K in keyof T & string as K extends `${infer Base}_other` ? `${Base}_${ExtraPluralForm}` : never]?: string }

/**
 * Same shape as a source catalog, with any string as value: a translation must cover every key and add none, except
 * the extra plural forms its language needs next to a plural key (`count_few` beside `count_one` and `count_other`).
 */
export type Translation<T> = { [K in keyof T]: T[K] extends string ? string : Translation<T[K]> } & ExtraPlurals<T>
