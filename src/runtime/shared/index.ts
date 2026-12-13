import type { PgTable } from 'drizzle-orm/pg-core'
import type { SQLiteTable } from 'drizzle-orm/sqlite-core'
import type { CmsShowIf } from './conditions'
import type { CmsContentRoute } from './content-routes'
import type { CmsLayoutBlock, CmsListInput } from './layout'
import { MAX_BLOCKS_DEPTH, blockFieldsDeep, mapBlocks } from './block-paths'

export type CmsTable = SQLiteTable | PgTable

export type FieldType =
   | 'text'
   | 'richtext'
   | 'number'
   | 'boolean'
   | 'date'
   | 'datetime'
   | 'email'
   | 'slug'
   | 'select'
   | 'tags'
   | 'json'
   | 'media'
   | 'relation'
   | 'link'
   | 'blocks'

export interface CmsI18n {
   locales: string[]
   defaultLocale: string
}

export type MediaStorageMode = 's3' | 'local' | 'filesystem'

export const MEDIA_TYPES = ['image', 'video', 'file'] as const

export type MediaType = (typeof MEDIA_TYPES)[number]

const MEDIA_EXTENSIONS: Record<Exclude<MediaType, 'file'>, string[]> = {
   image: [
      'apng',
      'avif',
      'bmp',
      'gif',
      'heic',
      'ico',
      'jpeg',
      'jpg',
      'png',
      'svg',
      'tif',
      'tiff',
      'webp',
   ],
   video: ['avi', 'm4v', 'mkv', 'mov', 'mp4', 'mpeg', 'mpg', 'ogv', 'webm'],
}

export function mediaTypeForKey(key: string): MediaType {
   const dot = key.lastIndexOf('.')
   if (dot === -1) return 'file'
   const ext = key.slice(dot + 1).toLowerCase()
   if (MEDIA_EXTENSIONS.image.includes(ext)) return 'image'
   if (MEDIA_EXTENSIONS.video.includes(ext)) return 'video'
   return 'file'
}

export function mediaFilename(key: string) {
   const base = key.split('/').pop() ?? key
   return base.replace(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-/i, '')
}

export function mediaTypeFor(mime: string | null | undefined, key: string): MediaType {
   if (mime?.startsWith('image/')) return 'image'
   if (mime?.startsWith('video/')) return 'video'
   if (mime) return 'file'
   return mediaTypeForKey(key)
}

export function mediaIconFor(type: MediaType): string {
   return type === 'image' ? 'photo' : type === 'video' ? 'film' : 'document'
}

export function mediaTypeFilter(
   mediaType: MediaType | MediaType[] | null | undefined
): MediaType[] | null {
   const requested = Array.isArray(mediaType) ? mediaType : mediaType ? [mediaType] : []
   const types = [...new Set(requested.filter((type) => MEDIA_TYPES.includes(type)))]
   if (!types.length || types.includes('file')) return null
   return types
}

export function mediaTypeAccept(
   mediaType: MediaType | MediaType[] | null | undefined
): string[] | null {
   const types = mediaTypeFilter(mediaType)
   return types ? types.map((type) => `${type}/*`) : null
}

export function mediaPublicUrl(baseUrl: string | null | undefined, key: string): string | null {
   return baseUrl ? `${baseUrl.replace(/\/+$/, '')}/${key}` : null
}

export const DEFAULT_MEDIA_MAX_FILE_SIZE = 10 * 1024 * 1024

export const DEFAULT_FILESYSTEM_MEDIA_DIR = 'data/media'

const FILE_SIZE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB']

export function formatFileSize(bytes: number): string {
   let value = Math.max(0, bytes)
   let unit = 0
   while (value >= 1024 && unit < FILE_SIZE_UNITS.length - 1) {
      value /= 1024
      unit++
   }
   return `${Math.round(value * 10) / 10} ${FILE_SIZE_UNITS[unit]}`
}

export function slugify(value: string): string {
   return value
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036F]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
}

export const MEDIA_FOLDER_MAX_DEPTH = 4

export const MEDIA_FOLDER_MARKER = '.keep'

export function mediaFolderMarkerKey(folder: string) {
   return `${folder}/${MEDIA_FOLDER_MARKER}`
}

export function isMediaFolderMarker(key: string) {
   return key.endsWith(`/${MEDIA_FOLDER_MARKER}`)
}

export function mediaFolderSegments(value: string | null | undefined): string[] {
   return value ? value.split('/').map(slugify).filter(Boolean) : []
}

export function normalizeMediaFolder(value: string | null | undefined): string | null {
   const segments = mediaFolderSegments(value).slice(0, MEDIA_FOLDER_MAX_DEPTH)
   return segments.length ? segments.join('/') : null
}

export function mediaFolderDepth(folder: string | null | undefined): number {
   return folder ? folder.split('/').length : 0
}

export function mediaFolderParent(folder: string): string | null {
   const index = folder.lastIndexOf('/')
   return index === -1 ? null : folder.slice(0, index)
}

export function mediaFolderName(folder: string): string {
   return folder.slice(folder.lastIndexOf('/') + 1)
}

export function mediaFolderAncestors(folder: string): string[] {
   const segments = folder.split('/')
   return segments.map((_, index) => segments.slice(0, index + 1).join('/'))
}

export function isWithinMediaFolder(
   folder: string | null | undefined,
   parent: string | null
): boolean {
   if (!parent) return true
   return !!folder && (folder === parent || folder.startsWith(`${parent}/`))
}

export function rebaseMediaFolder(folder: string, from: string, to: string): string {
   if (folder === from) return to
   return folder.startsWith(`${from}/`) ? `${to}${folder.slice(from.length)}` : folder
}

export function expandMediaFolders(folders: Iterable<string | null | undefined>): string[] {
   const expanded = new Set<string>()
   for (const folder of folders) {
      if (!folder) continue
      for (const ancestor of mediaFolderAncestors(folder)) expanded.add(ancestor)
   }
   return [...expanded].sort()
}

export interface MediaItem {
   id?: number
   key: string
   alt: string | null
   folder: string | null
   mime: string | null
   size: number | null
   width: number | null
   height: number | null
   focalX: number | null
   focalY: number | null
   createdAt: string | null
   type: MediaType
   url: string | null
}

export type MediaSourceKind = 'database' | 'filesystem' | 'manifest' | 'none'

export interface MediaSourceInfo {
   kind: MediaSourceKind
   root: string
   builtAt: string | null
}

export type MediaUsageKind = CmsEntryKind | 'site'

export interface MediaUsage {
   collection: string
   label: string
   kind: MediaUsageKind
   id: string | null
   title: string | null
   field: string
}

export interface MediaUsageEntry {
   collection: string
   label: string
   kind: MediaUsageKind
   id: string | null
   title: string | null
   fields: string[]
}

export function groupMediaUsage(usage: MediaUsage[]): MediaUsageEntry[] {
   const entries = new Map<string, MediaUsageEntry>()
   for (const { field, ...rest } of usage) {
      const id = `${rest.collection}\u0000${rest.id ?? ''}`
      const entry = entries.get(id)
      if (!entry) entries.set(id, { ...rest, fields: [field] })
      else if (!entry.fields.includes(field)) entry.fields.push(field)
   }
   return [...entries.values()]
}

export interface MediaUsageReport {
   usage: Record<string, MediaUsage[]>
   hidden: Record<string, number>
}

export interface MediaUsageGroup {
   key: string
   entries: MediaUsageEntry[]
   hidden: number
}

export function mediaUsageGroups(
   usage: Record<string, MediaUsage[]>,
   keys: string[],
   hidden: Record<string, number> = {}
): MediaUsageGroup[] {
   return [...new Set(keys)]
      .map((key) => ({
         key,
         entries: groupMediaUsage(usage[key] ?? []),
         hidden: hidden[key] ?? 0,
      }))
      .filter((group) => group.entries.length > 0 || group.hidden > 0)
}

export function otherEntriesLabel(count: number): string {
   return `${count} other entr${count === 1 ? 'y' : 'ies'}`
}

export interface BlockConfig {
   label: string
   component?: string
   icon?: string
   description?: string
   group?: string
   tags?: readonly string[]
   fields: Record<string, FieldConfig>
   layout?: CmsLayoutBlock[]
   validate?: CmsBlockValidate
}

export type CmsValidationLevel = 'error' | 'warning'

export interface CmsValidationIssue {
   field?: string
   message: string
   level?: CmsValidationLevel
}

export interface CmsValidateContext {
   locales: string[]
   defaultLocale: string
   path?: string
}

export interface CmsBlockValidateContext extends CmsValidateContext {
   index: number
   blockPath: string
}

export type CmsValidateResult = readonly CmsValidationIssue[] | null | undefined | void

export type CmsValidate = (
   values: Record<string, unknown>,
   context: CmsValidateContext
) => CmsValidateResult

export type CmsBlockValidate = (
   values: Record<string, unknown>,
   context: CmsBlockValidateContext
) => CmsValidateResult

export interface SelectOption {
   value: string
   label: string
}

export type SelectOptionInput = string | { readonly value: string; readonly label: string }

export type CmsSelectOptionValue<O> = O extends string
   ? O
   : O extends { readonly value: infer V extends string }
     ? V
     : never

export type CmsSelectValue<F extends { readonly options: readonly unknown[] }> =
   CmsSelectOptionValue<F['options'][number]>

export function selectOptions(field: Pick<FieldConfig, 'options'>): SelectOption[] {
   return (field.options ?? []).map((option) =>
      typeof option === 'string'
         ? { value: option, label: option }
         : {
              value: String(option?.value ?? ''),
              label: String(option?.label ?? option?.value ?? ''),
           }
   )
}

export function selectOptionValues(field: Pick<FieldConfig, 'options'>): string[] {
   return selectOptions(field).map((option) => option.value)
}

export function selectOptionLabel(field: Pick<FieldConfig, 'options'>, value: unknown): string {
   const text = String(value)
   return selectOptions(field).find((option) => option.value === text)?.label ?? text
}

export function selectValuesMatching(field: Pick<FieldConfig, 'options'>, term: string): string[] {
   const needle = term.trim().toLowerCase()
   if (!needle) return []
   return selectOptions(field)
      .filter((option) => option.label !== option.value)
      .filter((option) => option.label.toLowerCase().includes(needle))
      .map((option) => option.value)
}

export function selectDisplayValue(field: Pick<FieldConfig, 'options'>, value: unknown): string {
   if (value == null) return ''
   if (Array.isArray(value)) return value.map((item) => selectOptionLabel(field, item)).join(', ')
   return selectOptionLabel(field, value)
}

export interface CmsTab {
   id: string
   label: string
}

export interface FieldConfig {
   label: string
   type: FieldType
   description?: string
   placeholder?: string
   tab?: string
   required?: boolean
   private?: boolean
   default?: unknown
   unique?: boolean
   immutable?: boolean
   textarea?: boolean
   integer?: boolean
   translatable?: boolean
   options?: readonly SelectOptionInput[]
   multiple?: boolean
   suggestions?: boolean
   from?: string
   blocks?: Record<string, BlockConfig>
   min?: number
   max?: number
   mediaType?: MediaType | MediaType[]
   accept?: string[]
   mobile?: boolean
   mobileOf?: string
   to?: string | readonly string[]
   external?: boolean
   withLabel?: boolean
   cardinality?: 'many-to-one' | 'one-to-one' | 'many-to-many'
   onDelete?: 'set null' | 'cascade' | 'restrict'
   showIf?: CmsShowIf
}

export function relationTarget(field: Pick<FieldConfig, 'to'>): string {
   return typeof field.to === 'string' ? field.to : ''
}

export function isPrivateField(field: FieldConfig): boolean {
   return !!field.private
}

export function isRequiredField(field: FieldConfig): boolean {
   return !!field.required && !field.showIf
}

export function isTranslatableField(field: FieldConfig): boolean {
   return (
      !!field.translatable &&
      (field.type === 'text' || field.type === 'richtext' || field.type === 'media')
   )
}

export function isLocalizedLinkField(field: FieldConfig): boolean {
   return field.type === 'link' && !!field.translatable && !!field.withLabel
}

export function isTranslatableMediaField(field: FieldConfig): boolean {
   return !!field.translatable && field.type === 'media'
}

function parseJsonObject(raw: string): Record<string, string> | null {
   try {
      const parsed: unknown = JSON.parse(raw)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
         return parsed as Record<string, string>
      }
   } catch {
      return null
   }
   return null
}

export function defaultLocaleValue(value: unknown, defaultLocale: string): string | null {
   const values = decodeTranslatableValue(value, defaultLocale)
   const text = values?.[defaultLocale]
   return typeof text === 'string' ? text : null
}

export function decodeTranslatableValue(
   value: unknown,
   defaultLocale: string
): Record<string, string> | null {
   if (value == null) return null
   if (typeof value === 'object') return value as Record<string, string>
   const raw = String(value).trim()
   if (!raw) return null
   return (raw.startsWith('{') ? parseJsonObject(raw) : null) ?? { [defaultLocale]: raw }
}

export const decodeTranslatableMedia = decodeTranslatableValue

export function encodeTranslatableMedia(value: unknown): string | null {
   if (value == null) return null
   if (typeof value === 'string') return value.trim() || null
   if (typeof value !== 'object') return null
   const entries = Object.entries(value as Record<string, unknown>).filter(
      (pair): pair is [string, string] => typeof pair[1] === 'string' && pair[1].trim() !== ''
   )
   return entries.length ? JSON.stringify(Object.fromEntries(entries)) : null
}

export function pickTranslatedMedia(
   values: Record<string, string> | null | undefined,
   locale: string,
   defaultLocale: string
): string | null {
   if (!values) return null
   return values[locale] || values[defaultLocale] || Object.values(values).find(Boolean) || null
}

function isFilledText(value: unknown): value is string {
   return typeof value === 'string' && value.trim() !== ''
}

export function pickTranslatedText(
   value: unknown,
   locale: string,
   defaultLocale: string
): string | null {
   const values = decodeTranslatableValue(value, defaultLocale)
   if (!values) return null
   return (
      [values[locale], values[defaultLocale], ...Object.values(values)].find(isFilledText) ?? null
   )
}

export function translatableMediaKeys(entry: EntryLike): string[] {
   return Object.entries(entryFieldsFor(entry))
      .filter(([, field]) => isTranslatableMediaField(field))
      .map(([key]) => key)
}

export function encodeEntryTranslatableMedia(
   entry: EntryLike,
   values: Record<string, unknown>
): Record<string, unknown> {
   const keys = translatableMediaKeys(entry)
   if (!keys.length) return values
   const encoded = { ...values }
   for (const key of keys) {
      if (Object.hasOwn(encoded, key)) encoded[key] = encodeTranslatableMedia(encoded[key])
   }
   return encoded
}

export function decodeEntryTranslatableMedia<T extends Record<string, unknown>>(
   entry: EntryLike,
   rows: T[],
   defaultLocale: string
): T[] {
   const keys = translatableMediaKeys(entry)
   if (!keys.length) return rows
   for (const row of rows) {
      for (const key of keys) {
         if (Object.hasOwn(row, key)) {
            row[key as keyof T] = decodeTranslatableMedia(row[key], defaultLocale) as T[keyof T]
         }
      }
   }
   return rows
}

export function isMultiSelect(field: FieldConfig): boolean {
   return field.type === 'select' && !!field.multiple
}

export function isStringListField(field: FieldConfig): boolean {
   return field.type === 'tags' || isMultiSelect(field)
}

export function isMultiValueField(field: FieldConfig): boolean {
   return (
      isStringListField(field) ||
      (field.type === 'relation' && field.cardinality === 'many-to-many')
   )
}

export function tagKey(value: string): string {
   return value.trim().toLowerCase()
}

export function normalizeTags(values: readonly unknown[]): string[] {
   const seen = new Set<string>()
   const tags: string[] = []
   for (const value of values) {
      if (typeof value !== 'string') continue
      const tag = value.trim()
      const key = tagKey(tag)
      if (!key || seen.has(key)) continue
      seen.add(key)
      tags.push(tag)
   }
   return tags
}

export function distinctTags(values: readonly unknown[]): string[] {
   const lists = values.map((value) => {
      if (Array.isArray(value)) return value
      if (typeof value !== 'string' || !value.startsWith('[')) return []
      try {
         const parsed: unknown = JSON.parse(value)
         return Array.isArray(parsed) ? parsed : []
      } catch {
         return []
      }
   })
   return normalizeTags(lists.flat()).sort((a, b) =>
      a.localeCompare(b, undefined, { sensitivity: 'base' })
   )
}

export function canAddTag(field: Pick<FieldConfig, 'max'>, count: number): boolean {
   return field.max === undefined || count < field.max
}

export function translatableFieldKeys(entry: EntryLike): string[] {
   return Object.entries(entryFieldsFor(entry))
      .filter(([, field]) => isTranslatableField(field))
      .map(([key]) => key)
}

export function translatableBlockFieldKeys(block: BlockConfig): string[] {
   return Object.entries(block.fields)
      .filter(([, field]) => isTranslatableField(field))
      .map(([key]) => key)
}

export function hasTranslatableBlockFields(field: FieldConfig): boolean {
   if (field.type !== 'blocks') return false
   return blockFieldsDeep(field).some(
      (blockField) => isTranslatableField(blockField) || isLocalizedLinkField(blockField)
   )
}

export function canAddBlock(field: Pick<FieldConfig, 'max'>, count: number): boolean {
   return field.max === undefined || count < field.max
}

export const BLOCK_HIDDEN_KEY = 'hidden'

export function declaresHiddenField(block: BlockConfig | undefined): boolean {
   return !!block && Object.hasOwn(block.fields, BLOCK_HIDDEN_KEY)
}

export function isHiddenBlock(item: unknown): boolean {
   return !!item && typeof item === 'object' && (item as Record<string, unknown>).hidden === true
}

export function publicBlocks(field: FieldConfig, value: unknown): unknown {
   return mapBlocks(field, value, (item, block) =>
      isHiddenBlock(item) && !declaresHiddenField(block) ? null : item
   )
}

export function localizeBlock(
   field: FieldConfig,
   item: unknown,
   locale: string,
   defaultLocale: string
): unknown {
   if (!item || typeof item !== 'object') return item
   const block = field.blocks?.[String((item as Record<string, unknown>).type)]
   if (!block) return item
   const keys = translatableBlockFieldKeys(block)
   if (!keys.length) return item
   const localized: Record<string, unknown> = { ...(item as Record<string, unknown>) }
   for (const key of keys) {
      const values = decodeTranslatableValue(localized[key], defaultLocale)
      localized[key] = isTranslatableMediaField(block.fields[key]!)
         ? pickTranslatedMedia(values, locale, defaultLocale)
         : pickTranslatedText(values, locale, defaultLocale)
   }
   return localized
}

export function localizeBlocks(
   field: FieldConfig,
   value: unknown,
   locale: string,
   defaultLocale: string
): unknown {
   return mapBlocks(
      field,
      value,
      (item, _block, owner) =>
         localizeBlock(owner, item, locale, defaultLocale) as Record<string, unknown>
   )
}

export const CMS_GRAPHQL_BATCH_LIMIT = 20

export type CmsEntryKind = 'collection' | 'single' | 'page' | 'content'

export interface CmsPageRoute {
   path: string
   key: string
   label: string
}

export interface CmsEntry {
   id: string
   label: string
   kind: CmsEntryKind
   titleField?: string
   drafts?: boolean
   fields: Record<string, FieldConfig>
   routes?: 'auto' | string[]
   include?: string[]
   exclude?: string[]
   order?: string[]
   labels?: Record<string, string>
   overrides?: Record<string, Record<string, FieldConfig | null>>
   pages?: CmsPageRoute[]
   columns?: string[]
   tabs?: CmsTab[]
   table?: CmsTable
   icon?: string
   layout?: CmsLayoutBlock[]
   list?: CmsListInput
   blocks?: Record<string, BlockConfig>
   preview?: CmsPreviewOptions
   route?: CmsContentRoute
   declared?: CmsContentDeclared
   validate?: CmsValidate
}

export interface CmsPreviewOptions {
   component?: string
}

export interface CmsContentDeclared {
   fields: string[]
   titleField?: unknown
   drafts?: unknown
}

export const MOBILE_MEDIA_SUFFIX = 'Mobile'

export function mobileMediaKey(key: string): string {
   return `${key}${MOBILE_MEDIA_SUFFIX}`
}

function mobileMediaField(key: string, field: FieldConfig): FieldConfig {
   const { mobile: _mobile, required: _required, ...rest } = field
   return {
      ...rest,
      label: `${field.label} (mobile)`,
      mobileOf: key,
   }
}

function withMobileMedia<T extends FieldConfig | null>(
   fields: Record<string, T>,
   removed: (key: string) => boolean = () => false
): Record<string, T> {
   const expanded: Record<string, T> = {}
   for (const [key, field] of Object.entries(fields)) {
      if (field?.mobileOf && Object.hasOwn(fields, field.mobileOf)) continue
      expanded[key] = field
      const mobileKey = mobileMediaKey(key)
      if (field?.mobile && field.type === 'media' && !Object.hasOwn(fields, mobileKey)) {
         expanded[mobileKey] = mobileMediaField(key, field) as T
      } else if (field?.mobile && fields[mobileKey]?.mobileOf === key) {
         expanded[mobileKey] = fields[mobileKey]
      } else if (!field && removed(key) && !Object.hasOwn(fields, mobileKey)) {
         expanded[mobileKey] = null as T
      }
   }
   return expanded
}

export function expandMobileMedia<T extends Record<string, unknown>>(config: T): T {
   for (const entry of Object.values(config) as CmsEntry[]) {
      if (!entry?.fields) continue
      const shared = entry.fields
      const hasMobile = (key: string) => !!shared[key]?.mobile && shared[key]?.type === 'media'
      entry.fields = withMobileMedia(shared)
      if (entry.overrides) {
         entry.overrides = Object.fromEntries(
            Object.entries(entry.overrides).map(([path, override]) => [
               path,
               withMobileMedia(override, hasMobile),
            ])
         )
      }
      if (entry.columns) {
         entry.columns = [
            ...new Set(
               entry.columns.flatMap((key) => (hasMobile(key) ? [key, mobileMediaKey(key)] : [key]))
            ),
         ]
      }
   }
   return config
}

export const CONTENT_TITLE_FIELD = 'title'

export const CONTENT_SLUG_FIELD = 'slug'

export const CONTENT_PUBLISHED_AT_FIELD = 'publishedAt'

export const CONTENT_BODY_FIELD = 'body'

export const CONTENT_SYSTEM_FIELDS = [
   'title',
   'slug',
   'publishedAt',
   'excerpt',
   'cover',
   'body',
   'seoTitle',
   'seoDescription',
   'seoImage',
   'seoNoindex',
] as const

export const CONTENT_NOINDEX_FIELD = 'seoNoindex'

export type CmsContentSystemField = (typeof CONTENT_SYSTEM_FIELDS)[number]

export const CONTENT_LIST_COLUMNS = ['title', 'status', 'publishedAt']

export function isContentEntry(entry: Pick<CmsEntry, 'kind'>): boolean {
   return entry.kind === 'content'
}

export function isCollectionKind(entry: Pick<CmsEntry, 'kind'>): boolean {
   return entry.kind === 'collection' || entry.kind === 'content'
}

function contentSystemFields(
   blocks: Record<string, BlockConfig>,
   labels: Record<string, string>,
   translatable: boolean
): Record<CmsContentSystemField, FieldConfig> {
   const label = (key: CmsContentSystemField, fallback: string) => labels[key] || fallback
   const localized = translatable ? { translatable: true } : {}
   return {
      title: { label: label('title', 'Title'), type: 'text', required: true, ...localized },
      slug: {
         label: label('slug', 'Slug'),
         type: 'slug',
         from: CONTENT_TITLE_FIELD,
         required: true,
         description: 'Filled from the title in the default language.',
      },
      publishedAt: {
         label: label('publishedAt', 'Published at'),
         type: 'datetime',
         description: 'Empty means now when you publish. A future date schedules the item.',
      },
      excerpt: {
         label: label('excerpt', 'Excerpt'),
         type: 'text',
         textarea: true,
         ...localized,
      },
      cover: { label: label('cover', 'Cover'), type: 'media', mediaType: 'image' },
      body: { label: label('body', 'Body'), type: 'blocks', blocks },
      seoTitle: { label: label('seoTitle', 'SEO title'), type: 'text', ...localized },
      seoDescription: {
         label: label('seoDescription', 'SEO description'),
         type: 'text',
         textarea: true,
         ...localized,
      },
      seoImage: { label: label('seoImage', 'SEO image'), type: 'media', mediaType: 'image' },
      seoNoindex: {
         label: label('seoNoindex', 'Hide from search engines'),
         type: 'boolean',
         description: 'Adds noindex to the page and leaves it out of the sitemap.',
      },
   }
}

function normalizeContentEntry(entry: CmsEntry, translatable: boolean): CmsEntry {
   if (entry.declared) return entry
   const declared = entry.fields ?? {}
   const system = contentSystemFields(entry.blocks ?? {}, entry.labels ?? {}, translatable)
   const extra = Object.fromEntries(
      Object.entries(declared).filter(([key]) => !Object.hasOwn(system, key))
   )
   const { body, seoTitle, seoDescription, seoImage, seoNoindex, ...head } = system
   return Object.assign(entry, {
      declared: {
         fields: Object.keys(declared),
         ...(entry.titleField !== undefined ? { titleField: entry.titleField } : {}),
         ...(entry.drafts !== undefined ? { drafts: entry.drafts } : {}),
      },
      titleField: CONTENT_TITLE_FIELD,
      drafts: true,
      fields: { ...head, ...extra, body, seoTitle, seoDescription, seoImage, seoNoindex },
      list: entry.list ?? { columns: [...CONTENT_LIST_COLUMNS] },
   })
}

export function normalizeContentEntries<T extends Record<string, unknown>>(
   config: T,
   i18n?: Pick<CmsI18n, 'locales'>
): T {
   const translatable = !!i18n?.locales.length
   for (const entry of Object.values(config) as CmsEntry[]) {
      if (entry?.kind === 'content') normalizeContentEntry(entry, translatable)
   }
   return config
}

function boundBlocksField(
   field: FieldConfig,
   depth: number,
   trail: ReadonlySet<object>
): FieldConfig {
   const blocks = field.blocks
   if (!blocks || typeof blocks !== 'object') return field
   const inner = new Set(trail).add(blocks)
   let changed = false
   const bounded: Record<string, BlockConfig> = {}
   for (const [name, block] of Object.entries(blocks)) {
      if (block && typeof block === 'object' && block.fields === undefined) block.fields = {}
      if (!block?.fields || typeof block.fields !== 'object') {
         bounded[name] = block
         continue
      }
      let fields: Record<string, FieldConfig> | null = null
      let dropped = false
      for (const [key, subfield] of Object.entries(block.fields)) {
         if (subfield?.type !== 'blocks' || !subfield.blocks) continue
         const cyclic = inner.has(subfield.blocks)
         if (depth >= MAX_BLOCKS_DEPTH) {
            if (cyclic) dropped = true
            continue
         }
         const next = boundBlocksField(subfield, depth + 1, inner)
         if (next === subfield) continue
         fields ??= { ...block.fields }
         fields[key] = next
      }
      if (dropped) {
         changed = true
         continue
      }
      if (fields) {
         changed = true
         bounded[name] = { ...block, fields }
      } else {
         bounded[name] = block
      }
   }
   return changed ? { ...field, blocks: bounded } : field
}

function boundFields<T extends FieldConfig | null>(fields: Record<string, T>): Record<string, T> {
   let next: Record<string, T> | null = null
   for (const [key, field] of Object.entries(fields)) {
      if (field?.type !== 'blocks') continue
      const bounded = boundBlocksField(field, 1, new Set())
      if (bounded === field) continue
      next ??= { ...fields }
      next[key] = bounded as T
   }
   return next ?? fields
}

export function boundBlockNesting<T extends Record<string, unknown>>(config: T): T {
   for (const entry of Object.values(config) as CmsEntry[]) {
      if (!entry?.fields || typeof entry.fields !== 'object') continue
      entry.fields = boundFields(entry.fields)
      if (entry.overrides && typeof entry.overrides === 'object') {
         entry.overrides = Object.fromEntries(
            Object.entries(entry.overrides).map(([path, override]) => [
               path,
               override && typeof override === 'object' ? boundFields(override) : override,
            ])
         )
      }
   }
   return config
}

export function normalizeCmsConfig<T extends Record<string, unknown>>(
   config: T,
   i18n?: Pick<CmsI18n, 'locales'>
): T {
   return boundBlockNesting(expandMobileMedia(normalizeContentEntries(config, i18n)))
}

export function slugSourceValue(
   source: FieldConfig | undefined,
   value: unknown,
   defaultLocale: string
): string | null {
   if (value == null) return null
   if (source && isTranslatableField(source) && typeof value === 'object') {
      return (value as Record<string, string>)[defaultLocale] ?? null
   }
   return typeof value === 'string' ? value : null
}

export function isScheduledContent(
   row: Record<string, unknown> | null | undefined,
   now: Date = new Date()
): boolean {
   if (!row || row.status !== 'published') return false
   const at = row[CONTENT_PUBLISHED_AT_FIELD]
   if (typeof at !== 'string' || !at) return false
   const time = new Date(at).getTime()
   return !Number.isNaN(time) && time > now.getTime()
}

export function resolveBlocksMedia(
   field: FieldConfig,
   value: unknown,
   resolve: (key: string) => unknown
): unknown {
   return mapBlocks(field, value, (item, block) => {
      if (!block) return item
      const resolved: Record<string, unknown> = { ...item }
      for (const [key, blockField] of Object.entries(block.fields)) {
         if (blockField.type !== 'media') continue
         const media = resolved[key]
         resolved[key] = typeof media === 'string' && media ? resolve(media) ?? null : null
      }
      return resolved
   })
}

export function entryTabs(entry: Pick<CmsEntry, 'tabs'>): CmsTab[] {
   return entry.tabs?.length ? entry.tabs : []
}

export function fieldTab(field: FieldConfig, tabs: CmsTab[]): string | undefined {
   const fallback = tabs[0]?.id
   if (!fallback) return undefined
   return tabs.some((tab) => tab.id === field.tab) ? field.tab : fallback
}

export function filledTabs(
   tabs: CmsTab[] | undefined,
   fields: Record<string, FieldConfig>
): CmsTab[] {
   const list = tabs?.length ? tabs : []
   const used = new Set(Object.values(fields).map((field) => fieldTab(field, list)))
   return list.filter((tab) => used.has(tab.id))
}

export function fieldsByTab(
   fields: Record<string, FieldConfig>,
   tabs: CmsTab[]
): Record<string, Record<string, FieldConfig>> {
   const grouped: Record<string, Record<string, FieldConfig>> = {}
   for (const tab of tabs) grouped[tab.id] = {}
   for (const [key, field] of Object.entries(fields)) {
      const id = fieldTab(field, tabs)
      if (!id) continue
      const bucket = grouped[id]
      if (bucket) bucket[key] = field
   }
   return grouped
}

export type CmsConfig = Record<string, CmsEntry>

export const PAGE_PATH_FIELD = 'path'

export function isPageEntry(entry: CmsEntry): boolean {
   return entry.kind === 'page'
}

export function pageSegments(path: string): string[] {
   return path.split('/').filter(Boolean)
}

export function pageKeyFromPath(path: string): string {
   const words = pageSegments(path).flatMap((segment) => segment.split('-'))
   if (!words.length) return 'home'
   return words
      .map((word, index) => (index === 0 ? word : word.charAt(0).toUpperCase() + word.slice(1)))
      .join('')
}

export function pageLabelFromPath(path: string): string {
   const last = pageSegments(path).pop()
   if (!last) return 'Home'
   return last
      .split('-')
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ')
}

export function pageParentPath(path: string): string | undefined {
   const segments = pageSegments(path)
   if (segments.length < 2) return undefined
   return `/${segments.slice(0, -1).join('/')}`
}

export function pageRoutes(entry: CmsEntry): CmsPageRoute[] {
   return entry.pages ?? []
}

export function pageRouteOf(entry: CmsEntry, key: string): CmsPageRoute | undefined {
   return pageRoutes(entry).find((route) => route.key === key)
}

export function pageOverrideFields(
   entry: CmsEntry,
   path: string
): Record<string, FieldConfig | null> {
   return entry.overrides?.[path] ?? {}
}

export function pageFields(entry: CmsEntry, path: string): Record<string, FieldConfig> {
   const fields: Record<string, FieldConfig> = { ...entry.fields }
   for (const [key, field] of Object.entries(pageOverrideFields(entry, path))) {
      if (field) fields[key] = field
      else delete fields[key]
   }
   return fields
}

export function pageAllFields(entry: CmsEntry): Record<string, FieldConfig> {
   const fields: Record<string, FieldConfig> = { ...entry.fields }
   for (const override of Object.values(entry.overrides ?? {})) {
      for (const [key, field] of Object.entries(override)) {
         if (field && !fields[key]) fields[key] = field
      }
   }
   return fields
}

export function pageColumnFields(entry: CmsEntry): Record<string, FieldConfig> {
   const fields: Record<string, FieldConfig> = {}
   for (const key of entry.columns ?? []) {
      const field = entry.fields[key]
      if (field) fields[key] = field
   }
   return fields
}

export function pageRowFields(entry: CmsEntry): Record<string, FieldConfig> {
   const columns = new Set(entry.columns ?? [])
   return Object.fromEntries(
      Object.entries(pageAllFields(entry)).filter(([key]) => !columns.has(key))
   )
}

export function pageFieldsTableName(name: string) {
   return `${name}_fields`
}

export function pageMediaTableName(name: string) {
   return `${name}_media`
}

type EntryLike = Pick<CmsEntry, 'fields'> & Partial<Pick<CmsEntry, 'kind' | 'overrides'>>

export function entryFieldsFor(entry: EntryLike, path?: string): Record<string, FieldConfig> {
   if (entry.kind !== 'page') return entry.fields
   return path ? pageFields(entry as CmsEntry, path) : pageAllFields(entry as CmsEntry)
}

export function typeName(name: string) {
   return name.replace(/(?:^|_)([a-z0-9])/gi, (_, c: string) => c.toUpperCase())
}

export function blocksTypePrefix(entryName: string, schemaPath: string | readonly string[]) {
   const segments = typeof schemaPath === 'string' ? schemaPath.split('.') : schemaPath
   return `${typeName(entryName)}${segments.map(typeName).join('')}`
}

export function blocksFieldTypeName(entryName: string, schemaPath: string | readonly string[]) {
   return `${blocksTypePrefix(entryName, schemaPath)}Block`
}

export function blockTypeName(
   entryName: string,
   schemaPath: string | readonly string[],
   blockName: string
) {
   return `${blocksTypePrefix(entryName, schemaPath)}${typeName(blockName)}`
}

interface FieldInputBase {
   label: string
   description?: string
   placeholder?: string
   required?: boolean
   private?: boolean
   tab?: string
   showIf?: CmsShowIf
}

export interface TextFieldInput extends FieldInputBase {
   type: 'text'
   textarea?: boolean
   translatable?: boolean
   default?: string
   min?: number
   max?: number
   unique?: boolean
   immutable?: boolean
}

export interface RichtextFieldInput extends FieldInputBase {
   type: 'richtext'
   translatable?: boolean
   default?: string
}

export interface NumberFieldInput extends FieldInputBase {
   type: 'number'
   integer?: boolean
   default?: number
   min?: number
   max?: number
   unique?: boolean
   immutable?: boolean
}

export interface BooleanFieldInput extends FieldInputBase {
   type: 'boolean'
   default?: boolean
   immutable?: boolean
}

export interface DateFieldInput extends FieldInputBase {
   type: 'date'
   default?: 'today' | (string & {})
   immutable?: boolean
}

export interface DateTimeFieldInput extends FieldInputBase {
   type: 'datetime'
   default?: 'now' | (string & {})
   immutable?: boolean
}

export interface EmailFieldInput extends FieldInputBase {
   type: 'email'
   default?: string
   unique?: boolean
   immutable?: boolean
}

export interface SlugFieldInput extends FieldInputBase {
   type: 'slug'
   from: string
   immutable?: boolean
}

export interface SelectFieldInput extends FieldInputBase {
   type: 'select'
   options: readonly SelectOptionInput[]
   multiple?: boolean
   default?: string | readonly string[]
   immutable?: boolean
}

export interface TagsFieldInput extends FieldInputBase {
   type: 'tags'
   max?: number
   suggestions?: boolean
   default?: readonly string[]
}

export interface JsonFieldInput extends FieldInputBase {
   type: 'json'
}

export interface MediaFieldInput extends FieldInputBase {
   type: 'media'
   mediaType?: MediaType | MediaType[]
   accept?: string[]
   translatable?: boolean
   mobile?: boolean
}

export interface RelationFieldInput extends FieldInputBase {
   type: 'relation'
   to: string
   cardinality?: 'many-to-one' | 'one-to-one' | 'many-to-many'
   onDelete?: 'set null' | 'cascade' | 'restrict'
   immutable?: boolean
}

export interface LinkFieldInput extends FieldInputBase {
   type: 'link'
   to?: readonly string[]
   external?: boolean
   withLabel?: boolean
   translatable?: boolean
}

type BlockField<T> = Omit<T, 'private' | 'tab' | 'default' | 'unique' | 'immutable'>

export interface NestedBlocksFieldInput extends Omit<FieldInputBase, 'private' | 'tab'> {
   type: 'blocks'
   blocks: Record<string, BlockInput>
   min?: number
   max?: number
}

export type BlockFieldInput =
   | BlockField<TextFieldInput>
   | BlockField<RichtextFieldInput>
   | BlockField<NumberFieldInput>
   | BlockField<BooleanFieldInput>
   | BlockField<DateFieldInput>
   | BlockField<DateTimeFieldInput>
   | BlockField<EmailFieldInput>
   | BlockField<SelectFieldInput>
   | BlockField<JsonFieldInput>
   | BlockField<LinkFieldInput>
   | Omit<BlockField<MediaFieldInput>, 'mobile'>
   | NestedBlocksFieldInput

export interface BlockInput {
   label: string
   component?: string
   icon?: string
   description?: string
   group?: string
   tags?: readonly string[]
   fields?: Record<string, BlockFieldInput>
   layout?: CmsLayoutBlock[]
   validate?: CmsBlockValidate
}

export interface BlocksFieldInput extends FieldInputBase {
   type: 'blocks'
   blocks: Record<string, BlockInput>
   min?: number
   max?: number
}

export type CmsFieldInput =
   | TextFieldInput
   | RichtextFieldInput
   | NumberFieldInput
   | BooleanFieldInput
   | DateFieldInput
   | DateTimeFieldInput
   | EmailFieldInput
   | SlugFieldInput
   | SelectFieldInput
   | TagsFieldInput
   | JsonFieldInput
   | MediaFieldInput
   | RelationFieldInput
   | LinkFieldInput
   | BlocksFieldInput

interface CmsEntryInputBase {
   id: string
   label: string
   icon?: string
   layout?: CmsLayoutBlock[]
   list?: CmsListInput
   drafts?: boolean
   tabs?: CmsTab[]
   fields: Record<string, CmsFieldInput>
   validate?: CmsValidate
}

export interface CmsCollectionInput extends CmsEntryInputBase {
   kind: 'collection'
   titleField: string
}

export interface CmsSingleInput extends CmsEntryInputBase {
   kind: 'single'
   titleField?: never
}

export interface CmsPageInput extends CmsEntryInputBase {
   kind: 'page'
   titleField?: never
   drafts?: never
   routes?: 'auto' | string[]
   include?: string[]
   exclude?: string[]
   order?: string[]
   labels?: Record<string, string>
   overrides?: Record<string, Record<string, CmsFieldInput | null>>
   columns?: string[]
}

export interface CmsContentInput {
   id: string
   label: string
   kind: 'content'
   icon?: string
   blocks: Record<string, BlockInput>
   fields?: Record<string, CmsFieldInput>
   labels?: Partial<Record<CmsContentSystemField, string>>
   tabs?: CmsTab[]
   layout?: CmsLayoutBlock[]
   list?: CmsListInput
   preview?: CmsPreviewOptions
   route?: string | Readonly<Record<string, string>>
   validate?: CmsValidate
   titleField?: never
   drafts?: never
}

export type CmsEntryInput = CmsCollectionInput | CmsSingleInput | CmsPageInput | CmsContentInput

export type CmsConfigInput = Record<string, CmsEntryInput>

export function defineCmsConfig<T extends CmsConfigInput>(config: T): T {
   return config
}

export function defineCmsBlocks<T extends Record<string, BlockInput>>(blocks: T): T {
   return blocks
}

export * from './block-paths'
export * from './conditions'
export * from './content-routes'
export * from './seo'
export * from './redirects'
export * from './layout'
export * from './media-focal'
export * from './users'
export * from './preview-links'
export * from './links'
export * from './markdown'
export * from './blocks-mdc'
export type {
   CmsAccess,
   CmsRole,
   CmsRoleInput,
   CmsRoleOption,
   CmsRoles,
   CmsRolesInput,
} from './roles'
