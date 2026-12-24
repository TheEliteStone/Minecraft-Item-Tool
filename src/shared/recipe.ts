import type { Ingredient, RecipeRecord, RecipeSlot } from './types'

export function isFluidIngredient(ingredient: Ingredient): boolean {
  return ingredient.kind === 'fluid' || ingredient.id.startsWith('fluid:')
}

export function usesPixelLayout(recipe: RecipeRecord): boolean {
  if (recipe.layout && recipe.layout.width > 0 && recipe.layout.height > 0) return true
  return recipe.slots.some((slot) => (slot.width ?? 0) >= 8 || slot.x >= 8 || slot.y >= 8)
}

export function slotNotes(slot: RecipeSlot): string[] {
  const notes = [...(slot.tooltip ?? []), ...(slot.ingredient.tooltip ?? [])]
  const chance = slot.chance ?? slot.ingredient.chance
  if (slot.notConsumed || slot.ingredient.notConsumed) notes.push('Not consumed')
  if (chance != null && chance < 1) notes.push(`${formatChance(chance)} chance`)
  if (isFluidIngredient(slot.ingredient)) {
    const amount = slot.ingredient.amount ?? slot.ingredient.count
    notes.push(`${amount.toLocaleString()} mB`)
    const capacity = slot.capacity ?? slot.ingredient.capacity
    if (capacity) notes.push(`Capacity: ${capacity.toLocaleString()} mB`)
  }
  return unique(notes.filter(Boolean))
}

export function normalizeIngredient(raw: Ingredient | undefined | null): Ingredient | null {
  if (!raw || !raw.id) return null
  const kind = raw.kind ?? (raw.id.startsWith('fluid:') ? 'fluid' : 'item')
  const count = Number(raw.count ?? raw.amount ?? 1) || 1
  const ingredient: Ingredient = {
    id: raw.id,
    count,
    kind
  }
  if (raw.alternatives?.length) ingredient.alternatives = raw.alternatives
  if (raw.chance != null) ingredient.chance = Number(raw.chance)
  if (raw.amount != null) ingredient.amount = Number(raw.amount)
  else if (kind === 'fluid') ingredient.amount = count
  if (raw.tooltip?.length) ingredient.tooltip = raw.tooltip
  if (raw.notConsumed) ingredient.notConsumed = true
  if (raw.capacity != null) ingredient.capacity = Number(raw.capacity)
  return ingredient
}

export function normalizeRecipe(raw: RecipeRecord): RecipeRecord {
  const inputs = (raw.inputs ?? []).map(normalizeIngredient).filter(Boolean) as Ingredient[]
  const outputs = (raw.outputs ?? []).map(normalizeIngredient).filter(Boolean) as Ingredient[]
  const catalysts = (raw.catalysts ?? []).map(normalizeIngredient).filter(Boolean) as Ingredient[]
  const slots = (raw.slots ?? [])
    .map((slot) => {
      const ingredient = normalizeIngredient(slot.ingredient)
      if (!ingredient) return null
      const next: RecipeSlot = {
        role: slot.role === 'output' || slot.role === 'catalyst' ? slot.role : 'input',
        x: Number(slot.x ?? 0),
        y: Number(slot.y ?? 0),
        ingredient
      }
      if (slot.width != null) next.width = Number(slot.width)
      if (slot.height != null) next.height = Number(slot.height)
      if (slot.tooltip?.length) next.tooltip = slot.tooltip
      if (slot.chance != null) next.chance = Number(slot.chance)
      else if (ingredient.chance != null) next.chance = ingredient.chance
      if (slot.notConsumed || ingredient.notConsumed) next.notConsumed = true
      if (slot.capacity != null) next.capacity = Number(slot.capacity)
      else if (ingredient.capacity != null) next.capacity = ingredient.capacity
      if (slot.background) next.background = slot.background
      return next
    })
    .filter(Boolean) as RecipeSlot[]
  const recipe: RecipeRecord = {
    id: raw.id,
    category: raw.category,
    categoryName: raw.categoryName,
    inputs,
    outputs,
    catalysts,
    slots,
    extras: raw.extras ?? {}
  }
  if (raw.layout) recipe.layout = raw.layout
  if (raw.info?.length) recipe.info = raw.info
  return recipe
}

export function voltageTier(eu: number): string | null {
  if (!eu) return null
  const tiers: Array<[number, string]> = [
    [8, 'ULV'],
    [32, 'LV'],
    [128, 'MV'],
    [512, 'HV'],
    [2048, 'EV'],
    [8192, 'IV'],
    [32768, 'LuV'],
    [131072, 'ZPM'],
    [524288, 'UV'],
    [2097152, 'UHV'],
    [8388608, 'UEV'],
    [33554432, 'UIV'],
    [134217728, 'UXV'],
    [536870912, 'OpV']
  ]
  for (const [limit, name] of tiers) {
    if (eu <= limit) return name
  }
  return 'MAX'
}

function formatChance(chance: number): string {
  const percent = chance <= 1 ? chance * 100 : chance
  return `${percent >= 10 ? Math.round(percent) : percent.toFixed(1)}%`
}

function unique(values: string[]): string[] {
  return [...new Set(values)]
}
