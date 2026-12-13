import { describe, expect, it } from 'vitest'
import { pickTranslatedText } from '../src/runtime/shared/index'

const pick = (stored: unknown, locale: string) => pickTranslatedText(stored, locale, 'de')

describe('translatable text resolution', () => {
   it('returns the requested locale when it is filled', () => {
      expect(pick({ de: 'Willkommen', it: 'Benvenuto' }, 'it')).toBe('Benvenuto')
   })

   it('falls back to the default locale', () => {
      expect(pick({ de: 'Willkommen', en: 'Welcome' }, 'it')).toBe('Willkommen')
   })

   it('falls back to another filled locale when the default is missing', () => {
      expect(pick({ it: 'Bewirtschafter FV Bozen' }, 'de')).toBe('Bewirtschafter FV Bozen')
      expect(pick({ it: 'Benvenuto' }, 'en')).toBe('Benvenuto')
   })

   it('treats empty and whitespace-only strings as missing', () => {
      expect(pick({ de: '', it: 'Benvenuto' }, 'de')).toBe('Benvenuto')
      expect(pick({ de: '   ', en: '', it: 'Benvenuto' }, 'en')).toBe('Benvenuto')
      expect(pick({ de: ' ', it: '' }, 'it')).toBeNull()
   })

   it('returns the stored text unchanged', () => {
      expect(pick({ de: '  Willkommen\n' }, 'de')).toBe('  Willkommen\n')
   })

   it('resolves a null or empty value to null', () => {
      expect(pick(null, 'de')).toBeNull()
      expect(pick(undefined, 'de')).toBeNull()
      expect(pick({}, 'de')).toBeNull()
      expect(pick('', 'de')).toBeNull()
   })

   it('reads a legacy plain string as the default locale', () => {
      expect(pick('Willkommen', 'it')).toBe('Willkommen')
      expect(pick('Willkommen', 'de')).toBe('Willkommen')
   })

   it('decodes a locale map stored as a JSON string', () => {
      expect(pick('{"it":"Benvenuto"}', 'de')).toBe('Benvenuto')
   })

   it('skips locale values that are not strings', () => {
      expect(pick({ de: 42, it: 'Benvenuto' }, 'de')).toBe('Benvenuto')
   })
})
