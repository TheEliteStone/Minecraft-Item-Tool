import { existsSync, readdirSync } from 'fs'
import { join } from 'path'
import type { IndexProgress, Ingredient, ItemRecord, PackInstance, RecipeRecord, RecipeSlot } from '../shared/types'
import { createEmptyIndex, insertItem, insertRecipe, PackIndex, rebuildCategories } from './db'
import { vanillaClientJar } from './paths'
import { AssetSource, folderSource, jarSource, zipOrFolderSource } from './sources'

interface TextureRef {
  sourceId: string
  path: string
}

interface ModelJson {
  parent?: string
  textures?: Record<string, string>
  elements?: unknown[]
  display?: Record<string, unknown>
  gui_light?: string
}

interface ItemDef {
  model?: {
    type?: string
    model?: string | { type?: string; model?: string }
    base?: string
    models?: Array<{ model?: string | { type?: string; model?: string } }>
    fallback?: { model?: string | { type?: string; model?: string } }
    on_false?: { model?: string | { type?: string; model?: string } }
  }
}

export interface IndexAssets {
  textures: Map<string, TextureRef>
  models: Map<string, ModelJson>
  itemModels: Map<string, string>
  sources: Map<string, AssetSource>
}

export async function indexFromFiles(
  instance: PackInstance,
  dbPath: string,
  onProgress: (progress: IndexProgress) => void
): Promise<{ index: PackIndex; assets: IndexAssets }> {
  const index = await createEmptyIndex(dbPath)
  const assets: IndexAssets = {
    textures: new Map(),
    models: new Map(),
    itemModels: new Map(),
    sources: new Map()
  }
  const lang = new Map<string, string>()
  const tags = new Map<string, string[]>()
  const recipes: RecipeRecord[] = []
  const discovered = new Set<string>()

  const sources = await collectSources(instance, onProgress)
  let done = 0
  for (const source of sources) {
    assets.sources.set(source.id, source)
    onProgress({
      instanceId: instance.id,
      phase: 'scan',
      current: done,
      total: sources.length,
      message: `Scanning ${source.id}`
    })
    await scanSource(source, instance.minecraftVersion, lang, tags, recipes, discovered, assets)
    done += 1
  }

  onProgress({
    instanceId: instance.id,
    phase: 'items',
    current: 0,
    total: discovered.size,
    message: 'Building item list'
  })

  const items = buildItems(discovered, lang, tags, assets)
  index.db.run('BEGIN')
  for (const item of items) insertItem(index, item)
  for (const recipe of recipes) {
    resolveRecipeTags(recipe, tags)
    insertRecipe(index, recipe)
    for (const ingredient of [...recipe.inputs, ...recipe.outputs, ...recipe.catalysts]) {
      if (!ingredient.id.startsWith('#') && !index.getItem(ingredient.id)) {
        insertItem(index, itemFromId(ingredient.id, lang, tags))
      }
    }
  }
  rebuildCategories(index)
  index.db.run('COMMIT')
  index.setMeta('mode', 'partial')
  index.setMeta('instanceId', instance.id)
  index.setMeta('indexedAt', new Date().toISOString())
  index.setMeta('minecraftVersion', instance.minecraftVersion)
  index.save()
  persistAssetMaps(index, assets)
  return { index, assets }
}

async function collectSources(
  instance: PackInstance,
  onProgress: (progress: IndexProgress) => void
): Promise<AssetSource[]> {
  const sources: AssetSource[] = []
  for (const candidate of vanillaClientJar(instance.minecraftVersion)) {
    if (existsSync(candidate)) {
      sources.push(await jarSource(candidate))
      break
    }
  }
  const modsDir = join(instance.gamePath, 'mods')
  if (existsSync(modsDir)) {
    const jars = readdirSync(modsDir).filter((name) => name.toLowerCase().endsWith('.jar'))
    let i = 0
    for (const jar of jars) {
      onProgress({
        instanceId: instance.id,
        phase: 'open',
        current: i,
        total: jars.length,
        message: `Opening ${jar}`
      })
      try {
        sources.push(await jarSource(join(modsDir, jar)))
      } catch {
        // skip unreadable jars
      }
      i += 1
    }
  }
  for (const folder of ['kubejs', 'resourcepacks', 'datapacks', 'global_packs']) {
    const root = join(instance.gamePath, folder)
    if (!existsSync(root)) continue
    if (folder === 'kubejs') {
      sources.push(folderSource(root))
      continue
    }
    for (const name of readdirSync(root)) {
      const source = await zipOrFolderSource(join(root, name))
      if (source) sources.push(source)
    }
  }
  return sources
}

async function scanSource(
  source: AssetSource,
  version: string,
  lang: Map<string, string>,
  tags: Map<string, string[]>,
  recipes: RecipeRecord[],
  discovered: Set<string>,
  assets: IndexAssets
): Promise<void> {
  for (const path of source.list('assets/', '.json')) {
    if (path.includes('/lang/en_us.json') || path.includes('/lang/en_US.json')) {
      const json = await readJson<Record<string, unknown>>(source, path)
      if (json) {
        for (const [key, value] of Object.entries(json)) lang.set(key, langText(value))
      }
    }
    const modelMatch = path.match(/^assets\/([^/]+)\/models\/(.+)\.json$/)
    if (modelMatch) {
      const json = await readJson<ModelJson>(source, path)
      if (json) assets.models.set(`${modelMatch[1]}:${modelMatch[2]}`, json)
      const itemMatch = path.match(/^assets\/([^/]+)\/models\/item\/(.+)\.json$/)
      if (itemMatch) {
        const id = `${itemMatch[1]}:${itemMatch[2]}`
        discovered.add(id)
        assets.itemModels.set(id, `${itemMatch[1]}:item/${itemMatch[2]}`)
      }
    }
    const itemDefMatch = path.match(/^assets\/([^/]+)\/items\/(.+)\.json$/)
    if (itemDefMatch) {
      const json = await readJson<ItemDef>(source, path)
      const id = `${itemDefMatch[1]}:${itemDefMatch[2]}`
      discovered.add(id)
      const model = resolveItemDef(json)
      if (model) assets.itemModels.set(id, stripMinecraft(model))
    }
  }
  for (const path of source.list('assets/', '.lang')) {
    const buf = await source.read(path)
    if (!buf) continue
    for (const line of buf.toString('utf8').split(/\r?\n/)) {
      const idx = line.indexOf('=')
      if (idx > 0) lang.set(line.slice(0, idx), line.slice(idx + 1))
    }
  }
  for (const path of source.list('assets/', '.png')) {
    const match = path.match(/^assets\/([^/]+)\/textures\/(.+)\.png$/)
    if (match) assets.textures.set(`${match[1]}:${match[2]}`, { sourceId: source.id, path })
  }
  if (version.startsWith('1.7')) {
    for (const path of source.list('assets/', '.png')) {
      const itemTex = path.match(/^assets\/([^/]+)\/textures\/items\/(.+)\.png$/)
      if (itemTex) discovered.add(`${itemTex[1]}:${itemTex[2]}`)
    }
  }

  for (const path of source.list('data/', '.json')) {
    const tagMatch = path.match(/^data\/([^/]+)\/tags\/(items?|blocks|fluids)\/(.+)\.json$/)
    if (tagMatch) {
      const json = await readJson<{ values?: Array<string | { id?: string }>; replace?: boolean }>(source, path)
      const tagId = `${tagMatch[1]}:${tagMatch[3]}`
      const values = (json?.values ?? [])
        .map((value) => (typeof value === 'string' ? value : value.id || ''))
        .filter(Boolean)
      const existing = json?.replace ? [] : tags.get(tagId) ?? []
      tags.set(tagId, [...existing, ...values])
    }
    const recipeMatch = path.match(/^data\/([^/]+)\/recipes?\/(.+)\.json$/)
    if (recipeMatch) {
      const json = await readJson<Record<string, unknown>>(source, path)
      if (!json) continue
      const recipe = parseRecipe(`${recipeMatch[1]}:${recipeMatch[2]}`, json, tags)
      if (recipe) {
        recipes.push(recipe)
        for (const ingredient of [...recipe.inputs, ...recipe.outputs]) discovered.add(bareId(ingredient.id))
      }
    }
  }

  for (const [key] of lang) {
    const item = key.match(/^(?:item|block)\.([^.]+)\.(.+)$/)
    if (item) discovered.add(`${item[1]}:${item[2].replace(/\./g, '_')}`)
    const fluid = key.match(/^fluid\.([^.]+)\.(.+)$/)
    if (fluid) discovered.add(`fluid:${fluid[1]}:${fluid[2].replace(/\./g, '_')}`)
  }
}

function modelId(value: unknown): string | null {
  if (typeof value === 'string' && value) return value
  if (value && typeof value === 'object' && 'model' in value) return modelId((value as { model?: unknown }).model)
  return null
}

function resolveItemDef(def: ItemDef | null): string | null {
  if (!def?.model) return null
  return (
    modelId(def.model.model) ||
    modelId(def.model.models?.[0]?.model) ||
    modelId(def.model.fallback?.model) ||
    modelId(def.model.on_false?.model) ||
    modelId(def.model.base)
  )
}

function buildItems(
  discovered: Set<string>,
  lang: Map<string, string>,
  tags: Map<string, string[]>,
  assets: IndexAssets
): ItemRecord[] {
  const tagIndex = invertTags(tags)
  const items: ItemRecord[] = []
  for (const raw of discovered) {
    if (!raw || raw.startsWith('#')) continue
    const id = raw.includes(':') ? raw : `minecraft:${raw}`
    if (!assets.itemModels.has(bareId(id)) && !langHasItem(lang, bareId(id)) && !id.startsWith('fluid:')) {
      // keep recipe-only ids too
    }
    items.push(itemFromId(id, lang, tags, tagIndex))
  }
  return items.sort((a, b) => String(a.mod).localeCompare(String(b.mod)) || String(a.name).localeCompare(String(b.name)))
}

function itemFromId(
  id: string,
  lang: Map<string, string>,
  tags: Map<string, string[]>,
  tagIndex = invertTags(tags)
): ItemRecord {
  const kind = id.startsWith('fluid:') ? 'fluid' : 'item'
  const bare = bareId(id)
  const [mod, path] = splitId(bare)
  const dotted = path.replace(/\//g, '.')
  const name =
    lang.get(`item.${mod}.${dotted}`) ||
    lang.get(`block.${mod}.${dotted}`) ||
    lang.get(`item.${mod}.${path}`) ||
    lang.get(`block.${mod}.${path}`) ||
    lang.get(`${mod}.${path}.name`) ||
    lang.get(`fluid.${mod}.${dotted}`) ||
    prettyName(path)
  return {
    id,
    name,
    mod,
    tooltip: [bare],
    tags: tagIndex.get(bare) ?? tagIndex.get(id) ?? [],
    kind
  }
}

function langHasItem(lang: Map<string, string>, id: string): boolean {
  const [mod, path] = splitId(id)
  return lang.has(`item.${mod}.${path}`) || lang.has(`block.${mod}.${path}`)
}

function invertTags(tags: Map<string, string[]>): Map<string, string[]> {
  const out = new Map<string, string[]>()
  for (const [tag, values] of tags) {
    for (const value of expandTagValues(values, tags, new Set())) {
      const list = out.get(value) ?? []
      list.push(tag)
      out.set(value, list)
    }
  }
  return out
}

function expandTagValues(values: string[], tags: Map<string, string[]>, seen: Set<string>): string[] {
  const out: string[] = []
  for (const value of values) {
    if (value.startsWith('#')) {
      const nested = value.slice(1)
      if (seen.has(nested)) continue
      seen.add(nested)
      out.push(...expandTagValues(tags.get(nested) ?? [], tags, seen))
    } else {
      out.push(value.replace(/^fluid:/, ''))
    }
  }
  return out
}

function parseRecipe(
  id: string,
  json: Record<string, unknown>,
  tags: Map<string, string[]>
): RecipeRecord | null {
  const type = String(json.type ?? 'unknown')
  if (type.includes('conditional')) return conditionalRecipe(id, json, tags)
  if (type.includes('crafting_shaped') || (Array.isArray(json.pattern) && json.key && typeof json.key === 'object')) {
    return shapedRecipe(id, type, json, tags)
  }
  if (type.includes('crafting_shapeless') || type.includes('shapeless')) return shapelessRecipe(id, type, json, tags)
  if (
    type.includes('smelting') ||
    type.includes('blasting') ||
    type.includes('smoking') ||
    type.includes('campfire')
  ) {
    return cookingRecipe(id, type, json, tags)
  }
  if (type.includes('stonecutting') || type.includes('block_cutter')) return stonecuttingRecipe(id, type, json, tags)
  if (type.includes('smithing')) return smithingRecipe(id, type, json, tags)
  if (type.includes('inscriber')) return inscriberRecipe(id, type, json, tags)
  return genericRecipe(id, type, json, tags)
}

function conditionalRecipe(
  id: string,
  json: Record<string, unknown>,
  tags: Map<string, string[]>
): RecipeRecord | null {
  const entries = Array.isArray(json.recipes) ? json.recipes : []
  for (const entry of entries) {
    if (!entry || typeof entry !== 'object') continue
    const inner = (entry as { recipe?: Record<string, unknown> }).recipe
    if (!inner) continue
    const parsed = parseRecipe(id, inner, tags)
    if (parsed) return parsed
  }
  return null
}

function shapedRecipe(
  id: string,
  type: string,
  json: Record<string, unknown>,
  tags: Map<string, string[]>
): RecipeRecord {
  const pattern = (json.pattern as string[]) ?? []
  const key = (json.key as Record<string, unknown>) ?? {}
  const slots: RecipeSlot[] = []
  const inputs: Ingredient[] = []
  pattern.forEach((row, y) => {
    ;[...row].forEach((symbol, x) => {
      if (symbol === ' ') return
      const ingredient = parseIngredient(key[symbol], tags)
      if (!ingredient) return
      inputs.push(ingredient)
      slots.push({ role: 'input', x, y, ingredient })
    })
  })
  const output = parseResult(json.result ?? json.output, tags)
  if (output) slots.push({ role: 'output', x: 4, y: 1, ingredient: output })
  return recipe(id, type, 'Crafting', inputs, output ? [output] : [], catalystsFor(type, 'Crafting'), slots, {})
}

function shapelessRecipe(
  id: string,
  type: string,
  json: Record<string, unknown>,
  tags: Map<string, string[]>
): RecipeRecord {
  const ingredients = ((json.ingredients as unknown[]) ?? []).map((value) => parseIngredient(value, tags)).filter(Boolean) as Ingredient[]
  const output = parseResult(json.result ?? json.output, tags)
  const slots: RecipeSlot[] = ingredients.map((ingredient, i) => ({
    role: 'input',
    x: i % 3,
    y: Math.floor(i / 3),
    ingredient
  }))
  if (output) slots.push({ role: 'output', x: 4, y: 1, ingredient: output })
  return recipe(id, type, 'Crafting', ingredients, output ? [output] : [], catalystsFor(type, 'Crafting'), slots, {
    shapeless: true
  })
}

function cookingRecipe(
  id: string,
  type: string,
  json: Record<string, unknown>,
  tags: Map<string, string[]>
): RecipeRecord {
  const input = parseIngredient(json.ingredient, tags)
  const output = parseResult(json.result ?? json.output, tags)
  const slots: RecipeSlot[] = []
  if (input) slots.push({ role: 'input', x: 0, y: 0, ingredient: input })
  if (output) slots.push({ role: 'output', x: 3, y: 0, ingredient: output })
  const name = type.includes('blast')
    ? 'Blasting'
    : type.includes('smok')
      ? 'Smoking'
      : type.includes('campfire')
        ? 'Campfire'
        : 'Smelting'
  return recipe(id, type, name, input ? [input] : [], output ? [output] : [], catalystsFor(type, name), slots, {
    cookTime: Number(json.cookingtime ?? json.cookingTime ?? 200),
    experience: Number(json.experience ?? 0)
  })
}

function stonecuttingRecipe(
  id: string,
  type: string,
  json: Record<string, unknown>,
  tags: Map<string, string[]>
): RecipeRecord {
  const input = parseIngredient(json.ingredient, tags)
  const output = parseResult(json.result ?? json.output, tags)
  if (output && json.count != null) output.count = Number(json.count) || output.count
  const slots: RecipeSlot[] = []
  if (input) slots.push({ role: 'input', x: 0, y: 0, ingredient: input })
  if (output) slots.push({ role: 'output', x: 3, y: 0, ingredient: output })
  return recipe(id, type, 'Stonecutting', input ? [input] : [], output ? [output] : [], catalystsFor(type, 'Stonecutting'), slots, {})
}

function smithingRecipe(
  id: string,
  type: string,
  json: Record<string, unknown>,
  tags: Map<string, string[]>
): RecipeRecord {
  const inputs = [json.template, json.base, json.addition, json.ingredient]
    .map((value) => parseIngredient(value, tags))
    .filter(Boolean) as Ingredient[]
  const output = parseResult(json.result ?? json.output, tags)
  const slots: RecipeSlot[] = inputs.map((ingredient, x) => ({ role: 'input', x, y: 0, ingredient }))
  if (output) slots.push({ role: 'output', x: 4, y: 0, ingredient: output })
  return recipe(id, type, 'Smithing', inputs, output ? [output] : [], catalystsFor(type, 'Smithing'), slots, {})
}

function inscriberRecipe(
  id: string,
  type: string,
  json: Record<string, unknown>,
  tags: Map<string, string[]>
): RecipeRecord {
  const ingredients = (json.ingredients as Record<string, unknown>) ?? {}
  const ordered = [ingredients.top, ingredients.middle, ingredients.bottom]
    .map((value) => parseIngredient(value, tags))
  const inputs = ordered.filter(Boolean) as Ingredient[]
  const output = parseResult(json.result ?? json.output, tags)
  const slots: RecipeSlot[] = ordered.flatMap((ingredient, y) =>
    ingredient ? [{ role: 'input' as const, x: 0, y, ingredient }] : []
  )
  if (output) slots.push({ role: 'output', x: 3, y: 1, ingredient: output })
  return recipe(id, type, 'Inscriber', inputs, output ? [output] : [], catalystsFor(type, 'Inscriber'), slots, {
    mode: String(json.mode ?? 'inscribe')
  })
}

function genericRecipe(
  id: string,
  type: string,
  json: Record<string, unknown>,
  tags: Map<string, string[]>
): RecipeRecord {
  const collected = collectIngredients(
    json,
    [
      'ingredients',
      'ingredient',
      'input',
      'inputs',
      'itemInputs',
      'fluidInputs',
      'inputFluids',
      'fluid_ingredients',
      'additives',
      'material'
    ],
    tags
  )
  const catalysts = [
    ...catalystsFor(type, prettyCategory(type)),
    ...collected.filter((ingredient) => isReusableTool(ingredient.id))
  ]
  const inputs = collected.filter((ingredient) => !isReusableTool(ingredient.id))
  const outputs = collectResults(json, tags)
  const slots: RecipeSlot[] = [
    ...inputs.map((ingredient, i) => ({ role: 'input' as const, x: i % 3, y: Math.floor(i / 3), ingredient })),
    ...outputs.map((ingredient, i) => ({ role: 'output' as const, x: 4, y: i, ingredient }))
  ]
  return recipe(id, type, prettyCategory(type), inputs, outputs, uniqueCatalysts(catalysts), slots, recipeExtras(json))
}

function recipe(
  id: string,
  category: string,
  categoryName: string,
  inputs: Ingredient[],
  outputs: Ingredient[],
  catalysts: Ingredient[],
  slots: RecipeSlot[],
  extras: Record<string, string | number | boolean>
): RecipeRecord {
  return { id, category, categoryName, inputs, outputs, catalysts, slots, extras }
}

function collectIngredients(json: Record<string, unknown>, keys: string[], tags: Map<string, string[]>): Ingredient[] {
  const out: Ingredient[] = []
  for (const key of keys) {
    collectIngredientValue(json[key], tags, out)
  }
  return out
}

function collectIngredientValue(value: unknown, tags: Map<string, string[]>, out: Ingredient[]): void {
  if (!value) return
  if (Array.isArray(value)) {
    for (const entry of value) collectIngredientValue(entry, tags, out)
    return
  }
  const ingredient = parseIngredient(value, tags)
  if (ingredient) {
    out.push(ingredient)
    return
  }
  if (typeof value === 'object') {
    for (const nested of Object.values(value as Record<string, unknown>)) {
      collectIngredientValue(nested, tags, out)
    }
  }
}

function recipeExtras(json: Record<string, unknown>): Record<string, string | number | boolean> {
  const extras: Record<string, string | number | boolean> = {}
  const duration = json.duration ?? json.time ?? json.processingTime ?? json.cookingtime ?? json.cookingTime
  const eu = json.eu ?? json.EUt ?? json.eut
  const energy = json.energy ?? json.power ?? json.rf
  if (duration != null) extras.duration = Number(duration)
  if (eu != null) extras.eu = Number(eu)
  if (energy != null && eu == null) extras.energy = Number(energy)
  if (json.experience != null) extras.experience = Number(json.experience)
  if (typeof json.heatRequirement === 'string') extras.heat = json.heatRequirement
  if (typeof json.material === 'number') extras.material = json.material
  if (duration != null && eu != null) extras.totalEu = Number(duration) * Number(eu)
  return extras
}

function collectResults(json: Record<string, unknown>, tags: Map<string, string[]>): Ingredient[] {
  const out: Ingredient[] = []
  for (const key of ['result', 'results', 'output', 'outputs']) {
    collectResultValue(json[key], tags, out)
  }
  return out
}

function parseIngredient(value: unknown, tags: Map<string, string[]>): Ingredient | null {
  if (!value) return null
  if (typeof value === 'string') return ingredientFromId(value, 1, tags)
  if (Array.isArray(value)) {
    const alts = value.map((entry) => parseIngredient(entry, tags)).filter(Boolean) as Ingredient[]
    if (!alts.length) return null
    return { ...alts[0], alternatives: unique([alts[0].id, ...alts.flatMap((alt) => alt.alternatives ?? [alt.id])]) }
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>
    const count = Number(obj.count ?? obj.amount ?? 1)
    if (typeof obj.item === 'string') return ingredientFromId(obj.item, count, tags)
    if (typeof obj.id === 'string') return ingredientFromId(obj.id, count, tags)
    if (typeof obj.tag === 'string') return ingredientFromId(`#${obj.tag}`, count, tags)
    if (typeof obj.fluid === 'string') return ingredientFromId(`fluid:${obj.fluid}`, Number(obj.amount ?? 1000), tags)
    if (obj.ingredient) return parseIngredient(obj.ingredient, tags)
    if (typeof obj.type === 'string' && obj.type.includes('difference') && obj.base) {
      return differenceIngredient(obj, tags)
    }
    if (obj.base) return parseIngredient(obj.base, tags)
    if (typeof obj.type === 'string' && obj.type.includes('crop_component')) {
      return cropComponentIngredient(obj, tags)
    }
  }
  return null
}

function differenceIngredient(obj: Record<string, unknown>, tags: Map<string, string[]>): Ingredient | null {
  const base = parseIngredient(obj.base, tags)
  if (!base) return null
  const subtracted = parseIngredient(obj.subtracted, tags)
  const blocked = new Set([subtracted?.id, ...(subtracted?.alternatives ?? [])].filter(Boolean) as string[])
  const alternatives = (base.alternatives ?? [base.id]).filter((id) => !blocked.has(id))
  if (!alternatives.length) return base
  return { ...base, id: alternatives[0], alternatives }
}

function cropComponentIngredient(obj: Record<string, unknown>, tags: Map<string, string[]>): Ingredient | null {
  const crop = String(obj.crop ?? '')
  const component = String(obj.component ?? '')
  const path = crop.split(':')[1]
  if (!path) return null
  if (component === 'essence') return ingredientFromId(`mysticalagriculture:${path}_essence`, 1, tags)
  if (component === 'seed') return ingredientFromId(`mysticalagriculture:${path}_seeds`, 1, tags)
  return null
}

function collectResultValue(value: unknown, tags: Map<string, string[]>, out: Ingredient[]): void {
  if (!value) return
  if (Array.isArray(value)) {
    for (const entry of value) collectResultValue(entry, tags, out)
    return
  }
  const ingredient = parseResult(value, tags)
  if (ingredient) {
    out.push(ingredient)
    return
  }
  if (typeof value === 'object') {
    for (const nested of Object.values(value as Record<string, unknown>)) {
      collectResultValue(nested, tags, out)
    }
  }
}

function parseResult(value: unknown, tags: Map<string, string[]>): Ingredient | null {
  if (!value) return null
  if (typeof value === 'string') return ingredientFromId(value, 1, tags)
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>
    const count = Number(obj.count ?? obj.amount ?? 1)
    if (typeof obj.item === 'string') return withChance(ingredientFromId(obj.item, count, tags), obj)
    if (typeof obj.id === 'string') return withChance(ingredientFromId(obj.id, count, tags), obj)
    if (typeof obj.fluid === 'string') {
      return withChance(ingredientFromId(`fluid:${obj.fluid}`, Number(obj.amount ?? 1000), tags), obj)
    }
  }
  return null
}

function withChance(ingredient: Ingredient, obj: Record<string, unknown>): Ingredient {
  if (obj.chance != null) ingredient.chance = Number(obj.chance)
  return ingredient
}

function isReusableTool(id: string): boolean {
  return /(?:^|:)(?:press_.+_die|.+_die|mold)$/.test(id) || id.includes('press_') && id.endsWith('_die')
}

function uniqueCatalysts(catalysts: Ingredient[]): Ingredient[] {
  const seen = new Set<string>()
  return catalysts.filter((entry) => {
    if (!entry.id || seen.has(entry.id)) return false
    seen.add(entry.id)
    return true
  })
}

function catalystsFor(type: string, categoryName: string): Ingredient[] {
  const key = `${type} ${categoryName}`.toLowerCase()
  const ids: string[] = []
  if (key.includes('crafting') || key.includes('shaped') || key.includes('shapeless')) ids.push('minecraft:crafting_table')
  else if (key.includes('blast')) ids.push('minecraft:blast_furnace')
  else if (key.includes('smok')) ids.push('minecraft:smoker')
  else if (key.includes('campfire')) ids.push('minecraft:campfire')
  else if (key.includes('smelt')) ids.push('minecraft:furnace')
  else if (key.includes('stonecut') || key.includes('block_cutter')) ids.push('minecraft:stonecutter')
  else if (key.includes('smith')) ids.push('minecraft:smithing_table')
  else if (key.includes('inscriber')) ids.push('ae2:inscriber')
  else if (key.includes('milling')) ids.push('create:millstone')
  else if (key.includes('crushing')) ids.push('create:crushing_wheel')
  else if (key.includes('mixing')) ids.push('create:mechanical_mixer', 'create:basin')
  else if (key.includes('compacting') || key.includes('packing')) ids.push('create:mechanical_press', 'create:basin')
  else if (key.includes('pressing')) ids.push('create:mechanical_press')
  else if (key.includes('press')) ids.push('thermal:machine_press')
  else if (key.includes('enrich')) ids.push('mekanism:enrichment_chamber')
  else if (key.includes('saw')) ids.push('mekanism:precision_sawmill')
  return ids.map((id) => ({ id, count: 1 }))
}

function ingredientFromId(raw: string, count: number, tags: Map<string, string[]>): Ingredient {
  if (raw.startsWith('#')) {
    const tag = raw.slice(1)
    const values = expandTagValues(tags.get(tag) ?? [], tags, new Set([tag]))
    const id = values[0] || raw
    return { id, count, alternatives: values.length ? values : [raw] }
  }
  return { id: raw, count, kind: raw.startsWith('fluid:') ? 'fluid' : 'item' }
}

function resolveRecipeTags(recipe: RecipeRecord, tags: Map<string, string[]>): void {
  const fix = (ingredient: Ingredient): void => {
    if (ingredient.id.startsWith('#')) {
      const resolved = ingredientFromId(ingredient.id, ingredient.count, tags)
      ingredient.id = resolved.id
      ingredient.alternatives = resolved.alternatives
    }
  }
  recipe.inputs.forEach(fix)
  recipe.outputs.forEach(fix)
  recipe.catalysts.forEach(fix)
  recipe.slots.forEach((slot) => fix(slot.ingredient))
}

async function readJson<T>(source: AssetSource, path: string): Promise<T | null> {
  const buf = await source.read(path)
  if (!buf) return null
  try {
    return JSON.parse(buf.toString('utf8')) as T
  } catch {
    return null
  }
}

function persistAssetMaps(index: PackIndex, assets: IndexAssets): void {
  index.setMeta('itemModels', JSON.stringify([...assets.itemModels.entries()]))
  index.setMeta(
    'textures',
    JSON.stringify([...assets.textures.entries()].map(([key, value]) => [key, value.sourceId, value.path]))
  )
}

export function restoreAssetMaps(index: PackIndex, sources: Map<string, AssetSource>): IndexAssets {
  const itemModels = new Map<string, string>(safeMeta(index, 'itemModels'))
  const textureRows = safeMeta<[string, string, string][]>(index, 'textures')
  const textures = new Map<string, TextureRef>()
  for (const [key, sourceId, path] of textureRows) textures.set(key, { sourceId, path })
  return { textures, models: new Map(), itemModels, sources }
}

function safeMeta<T>(index: PackIndex, key: string): T {
  try {
    return JSON.parse(index.meta(key) || '[]') as T
  } catch {
    return [] as T
  }
}

export function bareId(id: string): string {
  return id.replace(/^fluid:/, '')
}

function splitId(id: string): [string, string] {
  const idx = id.indexOf(':')
  if (idx < 0) return ['minecraft', id]
  return [id.slice(0, idx), id.slice(idx + 1)]
}

function prettyName(path: string): string {
  return path
    .split(/[\/_]/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

function langText(value: unknown): string {
  if (typeof value === 'string') return value
  if (value && typeof value === 'object' && 'translate' in value) return String((value as { translate: unknown }).translate)
  return String(value ?? '')
}

function prettyCategory(type: string): string {
  const name = type.split(':').pop() || type
  return prettyName(name)
}

function stripMinecraft(id: string): string {
  const value = String(id ?? '')
  return value.includes(':') ? value : `minecraft:${value}`
}

function unique(values: string[]): string[] {
  return [...new Set(values)]
}

export function closeAssets(assets: IndexAssets): void {
  for (const source of assets.sources.values()) source.close()
}
