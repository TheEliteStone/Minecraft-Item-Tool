import type { ItemRecord, LookupMode, RecipeQueryResult, RecipeRecord, RecipeSlot } from '@shared/types'
import { isFluidIngredient, slotNotes, usesPixelLayout, voltageTier } from '@shared/recipe'
import { ItemIcon } from './ItemIcon'

export function RecipePanel(props: {
  lookup: RecipeQueryResult
  onCategory: (category: string) => void
  onPage: (page: number) => void
  onLookup: (id: string, mode: LookupMode) => void
  onHover: (item: ItemRecord | null) => void
}) {
  const category = props.lookup.categories.find((entry) => entry.id === props.lookup.category)
  return (
    <div className="recipe-panel">
      <div className="recipe-header">
        <ItemIcon id={props.lookup.item.id} item={props.lookup.item} onHover={props.onHover} onLookup={props.onLookup} />
        <div>
          <strong>{props.lookup.item.name}</strong>
          <div className="muted">{props.lookup.mode === 'recipes' ? 'Recipes' : 'Uses'}</div>
        </div>
        <div className="mode-switch">
          <button
            className={props.lookup.mode === 'recipes' ? 'active' : ''}
            onClick={() => props.onLookup(props.lookup.item.id, 'recipes')}
          >
            Recipes
          </button>
          <button
            className={props.lookup.mode === 'uses' ? 'active' : ''}
            onClick={() => props.onLookup(props.lookup.item.id, 'uses')}
          >
            Uses
          </button>
        </div>
      </div>
      <div className="recipe-nav">
        <div className="tabs">
          {props.lookup.categories.map((entry) => (
            <button
              key={entry.id}
              className={entry.id === props.lookup.category ? 'active' : ''}
              onClick={() => props.onCategory(entry.id)}
              title={entry.name}
            >
              <span>{entry.name}</span>
              <em>{entry.recipeCount}</em>
            </button>
          ))}
        </div>
        <div className="pager compact">
          <button className="ghost" onClick={() => props.onPage(Math.max(0, props.lookup.page - 1))} disabled={props.lookup.page <= 0}>
            &lt;
          </button>
          <span>
            {props.lookup.page + 1}/{props.lookup.pageCount}
          </span>
          <button
            className="ghost"
            onClick={() => props.onPage(Math.min(props.lookup.pageCount - 1, props.lookup.page + 1))}
            disabled={props.lookup.page >= props.lookup.pageCount - 1}
          >
            &gt;
          </button>
        </div>
      </div>
      {props.lookup.recipes.length ? (
        <div className="recipe-stack">
          {props.lookup.recipes.map((recipe) => (
            <RecipeLayout
              key={recipe.id}
              recipe={recipe}
              catalysts={category?.catalysts ?? []}
              onHover={props.onHover}
              onLookup={props.onLookup}
            />
          ))}
        </div>
      ) : (
        <div className="empty-inline">No recipes found for this item.</div>
      )}
    </div>
  )
}

function RecipeLayout(props: {
  recipe: RecipeRecord
  catalysts: string[]
  onHover: (item: ItemRecord | null) => void
  onLookup: (id: string, mode: LookupMode) => void
}) {
  const pixel = usesPixelLayout(props.recipe)
  const kind = pixel ? 'captured' : layoutKind(props.recipe)
  const catalysts = [...props.recipe.catalysts.map((entry) => entry.id), ...props.catalysts].filter(
    (id, index, list) => id && list.indexOf(id) === index
  )
  return (
    <div className={`layout jei ${kind}`}>
      <div className="layout-head">
        <div className="layout-title">{props.recipe.categoryName}</div>
        {props.recipe.extras.shapeless ? <span className="shapeless-mark" title="Shapeless recipe">Shapeless</span> : null}
      </div>
      <div className="layout-body">
        {catalysts.length > 0 && (
          <div className="catalyst-column" title="Recipe catalyst">
            {catalysts.slice(0, 8).map((id) => (
              <ItemIcon key={id} id={id} onHover={props.onHover} onLookup={props.onLookup} />
            ))}
          </div>
        )}
        <div className="layout-main">
          {pixel ? <CapturedLayout recipe={props.recipe} onHover={props.onHover} onLookup={props.onLookup} /> : null}
          {!pixel && kind === 'crafting' ? <CraftingGrid recipe={props.recipe} onHover={props.onHover} onLookup={props.onLookup} /> : null}
          {!pixel && kind === 'cooking' ? <CookingLayout recipe={props.recipe} onHover={props.onHover} onLookup={props.onLookup} /> : null}
          {!pixel && kind === 'stonecutting' ? <PairLayout recipe={props.recipe} onHover={props.onHover} onLookup={props.onLookup} /> : null}
          {!pixel && kind === 'smithing' ? <SmithingLayout recipe={props.recipe} onHover={props.onHover} onLookup={props.onLookup} /> : null}
          {!pixel && kind === 'inscriber' ? <InscriberLayout recipe={props.recipe} onHover={props.onHover} onLookup={props.onLookup} /> : null}
          {!pixel && kind === 'machine' ? <MachineLayout recipe={props.recipe} onHover={props.onHover} onLookup={props.onLookup} /> : null}
        </div>
      </div>
      <RecipeInfo recipe={props.recipe} />
    </div>
  )
}

function CapturedLayout(props: {
  recipe: RecipeRecord
  onHover: (item: ItemRecord | null) => void
  onLookup: (id: string, mode: LookupMode) => void
}) {
  const slots = props.recipe.slots.filter((slot) => slot.ingredient?.id)
  const bounds = layoutBounds(props.recipe, slots)
  const scale = 2
  return (
    <div
      className="captured-layout"
      style={{ width: Math.max(116, bounds.width) * scale, height: Math.max(54, bounds.height) * scale }}
    >
      {(props.recipe.layout?.texts ?? []).map((entry, index) => (
        <span
          key={`${entry.text}-${index}`}
          className="captured-text"
          style={{ left: entry.x * scale, top: entry.y * scale, color: cssColor(entry.color) }}
        >
          {entry.text}
        </span>
      ))}
      {slots.map((slot, index) => {
        const width = (slot.width ?? 16) * scale
        const height = (slot.height ?? 16) * scale
        return (
          <div
            key={`${slot.role}-${slot.x}-${slot.y}-${index}`}
            className={`captured-slot ${slot.role} ${slot.background ?? (slot.role === 'output' ? 'output' : 'standard')}`}
            style={{ left: slot.x * scale, top: slot.y * scale, width, height }}
          >
            <SlotIcon
              slot={slot}
              output={slot.role === 'output'}
              onHover={props.onHover}
              onLookup={props.onLookup}
            />
          </div>
        )
      })}
    </div>
  )
}

function CraftingGrid(props: {
  recipe: RecipeRecord
  onHover: (item: ItemRecord | null) => void
  onLookup: (id: string, mode: LookupMode) => void
}) {
  const cells = Array.from({ length: 9 }, (_, i) => {
    const x = i % 3
    const y = Math.floor(i / 3)
    return props.recipe.slots.find((slot) => slot.role === 'input' && slot.x === x && slot.y === y)
  })
  const outputSlot = props.recipe.slots.find((slot) => slot.role === 'output')
  const output = outputSlot?.ingredient ?? props.recipe.outputs[0]
  return (
    <div className="craft-grid">
      <div className="grid-n" style={{ gridTemplateColumns: 'repeat(3, 36px)' }}>
        {cells.map((slot, i) =>
          slot ? (
            <SlotIcon key={i} slot={slot} onHover={props.onHover} onLookup={props.onLookup} />
          ) : (
            <div key={i} className="slot empty" />
          )
        )}
      </div>
      <div className="progress-arrow" aria-hidden="true" />
      {output ? (
        <SlotIcon
          slot={outputSlot ?? { role: 'output', x: 4, y: 1, ingredient: output }}
          output
          onHover={props.onHover}
          onLookup={props.onLookup}
        />
      ) : (
        <div className="slot empty output" />
      )}
    </div>
  )
}

function CookingLayout(props: {
  recipe: RecipeRecord
  onHover: (item: ItemRecord | null) => void
  onLookup: (id: string, mode: LookupMode) => void
}) {
  const input = props.recipe.slots.find((slot) => slot.role === 'input') ?? fallbackSlot('input', props.recipe.inputs[0])
  const output = props.recipe.slots.find((slot) => slot.role === 'output') ?? fallbackSlot('output', props.recipe.outputs[0])
  return (
    <div className="cook-grid">
      <div className="cook-left">
        {input ? <SlotIcon slot={input} onHover={props.onHover} onLookup={props.onLookup} /> : <div className="slot empty" />}
        <div className="flame-meter" title="Fuel" />
        <div className="slot empty fuel" title="Fuel" />
      </div>
      <div className="progress-arrow wide" aria-hidden="true" />
      {output ? <SlotIcon slot={output} output onHover={props.onHover} onLookup={props.onLookup} /> : <div className="slot empty output" />}
    </div>
  )
}

function PairLayout(props: {
  recipe: RecipeRecord
  onHover: (item: ItemRecord | null) => void
  onLookup: (id: string, mode: LookupMode) => void
}) {
  const input = props.recipe.slots.find((slot) => slot.role === 'input') ?? fallbackSlot('input', props.recipe.inputs[0])
  const output = props.recipe.slots.find((slot) => slot.role === 'output') ?? fallbackSlot('output', props.recipe.outputs[0])
  return (
    <div className="pair-grid">
      {input ? <SlotIcon slot={input} onHover={props.onHover} onLookup={props.onLookup} /> : <div className="slot empty" />}
      <div className="progress-arrow" aria-hidden="true" />
      {output ? <SlotIcon slot={output} output onHover={props.onHover} onLookup={props.onLookup} /> : <div className="slot empty output" />}
    </div>
  )
}

function SmithingLayout(props: {
  recipe: RecipeRecord
  onHover: (item: ItemRecord | null) => void
  onLookup: (id: string, mode: LookupMode) => void
}) {
  const inputs = props.recipe.slots.filter((slot) => slot.role === 'input')
  const fallback = props.recipe.inputs.slice(0, 3).map((ingredient, x) => fallbackSlot('input', ingredient, x)!)
  const shown = inputs.length ? inputs : fallback
  const output = props.recipe.slots.find((slot) => slot.role === 'output') ?? fallbackSlot('output', props.recipe.outputs[0])
  return (
    <div className="pair-grid">
      <div className="smith-inputs">
        {Array.from({ length: 3 }, (_, i) =>
          shown[i] ? (
            <SlotIcon key={i} slot={shown[i]} onHover={props.onHover} onLookup={props.onLookup} />
          ) : (
            <div key={i} className="slot empty" />
          )
        )}
      </div>
      <div className="progress-arrow" aria-hidden="true" />
      {output ? <SlotIcon slot={output} output onHover={props.onHover} onLookup={props.onLookup} /> : <div className="slot empty output" />}
    </div>
  )
}

function InscriberLayout(props: {
  recipe: RecipeRecord
  onHover: (item: ItemRecord | null) => void
  onLookup: (id: string, mode: LookupMode) => void
}) {
  const output = props.recipe.slots.find((slot) => slot.role === 'output') ?? fallbackSlot('output', props.recipe.outputs[0])
  return (
    <div className="inscriber-grid">
      <div className="inscriber-inputs">
        {[0, 1, 2].map((y) => {
          const slot = props.recipe.slots.find((entry) => entry.role === 'input' && entry.y === y)
          return slot ? (
            <SlotIcon key={y} slot={slot} onHover={props.onHover} onLookup={props.onLookup} />
          ) : (
            <div key={y} className="slot empty" title={y === 0 ? 'Top' : y === 1 ? 'Middle' : 'Bottom'} />
          )
        })}
      </div>
      <div className="progress-bar" aria-hidden="true" />
      {output ? <SlotIcon slot={output} output onHover={props.onHover} onLookup={props.onLookup} /> : <div className="slot empty output" />}
    </div>
  )
}

function MachineLayout(props: {
  recipe: RecipeRecord
  onHover: (item: ItemRecord | null) => void
  onLookup: (id: string, mode: LookupMode) => void
}) {
  const inputSlots = slotsOrFallback(props.recipe, 'input')
  const outputSlots = slotsOrFallback(props.recipe, 'output')
  const itemsIn = inputSlots.filter((slot) => !isFluidIngredient(slot.ingredient))
  const fluidsIn = inputSlots.filter((slot) => isFluidIngredient(slot.ingredient))
  const itemsOut = outputSlots.filter((slot) => !isFluidIngredient(slot.ingredient))
  const fluidsOut = outputSlots.filter((slot) => isFluidIngredient(slot.ingredient))
  return (
    <div className="machine-grid">
      <div className="machine-side">
        {chunk(itemsIn, 3).map((row, y) => (
          <div key={`in-${y}`} className="slot-row">
            {row.map((slot, i) => (
              <SlotIcon key={`${slot.ingredient.id}-${i}`} slot={slot} onHover={props.onHover} onLookup={props.onLookup} />
            ))}
          </div>
        ))}
        {fluidsIn.length ? (
          <div className="slot-row">
            {fluidsIn.map((slot, i) => (
              <SlotIcon key={`${slot.ingredient.id}-f-${i}`} slot={slot} onHover={props.onHover} onLookup={props.onLookup} />
            ))}
          </div>
        ) : null}
      </div>
      <div className="progress-arrow wide" aria-hidden="true" />
      <div className="machine-side">
        {chunk(itemsOut, 3).map((row, y) => (
          <div key={`out-${y}`} className="slot-row">
            {row.map((slot, i) => (
              <SlotIcon
                key={`${slot.ingredient.id}-${i}`}
                slot={slot}
                output
                onHover={props.onHover}
                onLookup={props.onLookup}
              />
            ))}
          </div>
        ))}
        {fluidsOut.length ? (
          <div className="slot-row">
            {fluidsOut.map((slot, i) => (
              <SlotIcon
                key={`${slot.ingredient.id}-f-${i}`}
                slot={slot}
                output
                onHover={props.onHover}
                onLookup={props.onLookup}
              />
            ))}
          </div>
        ) : null}
      </div>
    </div>
  )
}

function RecipeInfo(props: { recipe: RecipeRecord }) {
  const extras = props.recipe.extras
  const lines: string[] = []
  const cookTime = Number(extras.cookTime ?? extras.duration ?? 0)
  const eu = Number(extras.eu ?? extras.eut ?? 0)
  const energy = Number(extras.energy ?? 0)
  const total = Number(extras.totalEu ?? (cookTime && eu ? cookTime * eu : 0))
  const tier = String(extras.voltageTier ?? extras.tier ?? voltageTier(eu) ?? '')
  if (tier) lines.push(tier)
  if (eu) lines.push(`${eu} EU/t`)
  if (total) lines.push(`Total: ${total.toLocaleString()} EU`)
  if (energy) lines.push(`Energy: ${energy.toLocaleString()} RF`)
  if (cookTime) {
    const seconds = cookTime / 20
    lines.push(`Duration: ${cookTime} t (${seconds >= 10 ? Math.round(seconds) : seconds.toFixed(1)} s)`)
  }
  if (extras.experience) lines.push(`${extras.experience} XP`)
  if (extras.heat) lines.push(`Heat: ${String(extras.heat)}`)
  if (extras.coilTemp || extras.temperature) lines.push(`Coil: ${extras.coilTemp ?? extras.temperature} K`)
  if (extras.rpm) lines.push(`${extras.rpm} RPM`)
  if (extras.stress) lines.push(`Stress: ${extras.stress}`)
  if (extras.speed) lines.push(`Speed: ${extras.speed}`)
  if (extras.loops) lines.push(`Loops: ${extras.loops}`)
  if (extras.circuit) lines.push(`Circuit: ${extras.circuit}`)
  if (extras.cleanroom) lines.push(`Cleanroom: ${String(extras.cleanroom)}`)
  if (extras.dimension) lines.push(`Dimension: ${String(extras.dimension)}`)
  if (extras.conditions) lines.push(String(extras.conditions))
  if (extras.mode) lines.push(String(extras.mode))
  for (const line of props.recipe.info ?? []) {
    if (line && !lines.includes(line)) lines.push(line)
  }
  if (!lines.length) return null
  return (
    <div className="recipe-info">
      {tier ? <span className={`voltage-badge tier-${tier.toLowerCase()}`}>{tier}</span> : null}
      {lines.filter((line) => line !== tier).map((line) => (
        <span key={line}>{line}</span>
      ))}
    </div>
  )
}

function SlotIcon(props: {
  slot: RecipeSlot
  output?: boolean
  onHover: (item: ItemRecord | null) => void
  onLookup: (id: string, mode: LookupMode) => void
}) {
  const ingredient = props.slot.ingredient
  const fluid = isFluidIngredient(ingredient)
  const chance = props.slot.chance ?? ingredient.chance
  const amount = ingredient.amount ?? ingredient.count
  return (
    <div className={`slot-wrap ${props.output ? 'output' : ''} ${fluid ? 'fluid' : ''}`}>
      <ItemIcon
        id={ingredient.id}
        count={fluid ? undefined : ingredient.count}
        alternatives={ingredient.alternatives}
        notes={slotNotes(props.slot)}
        onHover={props.onHover}
        onLookup={props.onLookup}
      />
      {fluid ? <em className="mb-badge">{formatAmount(amount)}</em> : null}
      {fluid ? <span className="fluid-bar" style={{ height: `${fluidFill(props.slot)}%` }} /> : null}
      {chance != null && chance < 1 ? <em className="chance">{Math.round((chance <= 1 ? chance : chance / 100) * 100)}%</em> : null}
    </div>
  )
}

function layoutKind(recipe: RecipeRecord): 'crafting' | 'cooking' | 'stonecutting' | 'smithing' | 'inscriber' | 'machine' {
  const category = recipe.category.toLowerCase()
  if (
    (category.includes('crafting') || category.includes('shaped') || category.includes('shapeless')) &&
    !category.includes('mechanical')
  ) {
    return 'crafting'
  }
  if (
    category.includes('smelt') ||
    category.includes('blast') ||
    category.includes('smok') ||
    category.includes('campfire')
  ) {
    return 'cooking'
  }
  if (category.includes('stonecut') || category.includes('block_cutter')) return 'stonecutting'
  if (category.includes('smith')) return 'smithing'
  if (category.includes('inscriber')) return 'inscriber'
  return 'machine'
}

function layoutBounds(recipe: RecipeRecord, slots: RecipeSlot[]): { width: number; height: number } {
  const width = recipe.layout?.width ?? Math.max(116, ...slots.map((slot) => slot.x + (slot.width ?? 16) + 4), 0)
  const height = recipe.layout?.height ?? Math.max(54, ...slots.map((slot) => slot.y + (slot.height ?? 16) + 4), 0)
  return { width, height }
}

function slotsOrFallback(recipe: RecipeRecord, role: 'input' | 'output'): RecipeSlot[] {
  const slots = recipe.slots.filter((slot) => slot.role === role)
  if (slots.length) return slots
  const ingredients = role === 'input' ? recipe.inputs : recipe.outputs
  return ingredients.map((ingredient, i) => ({
    role,
    x: role === 'input' ? i % 3 : 4,
    y: role === 'input' ? Math.floor(i / 3) : i,
    ingredient
  }))
}

function fallbackSlot(role: RecipeSlot['role'], ingredient: RecipeRecord['inputs'][number] | undefined, x = 0): RecipeSlot | null {
  return ingredient ? { role, x, y: 0, ingredient } : null
}

function chunk<T>(values: T[], size: number): T[][] {
  const rows: T[][] = []
  for (let i = 0; i < values.length; i += size) rows.push(values.slice(i, i + size))
  return rows.length ? rows : [[]]
}

function formatAmount(amount: number): string {
  if (amount >= 1000 && amount % 1000 === 0) return `${amount / 1000}B`
  if (amount >= 1000) return `${(amount / 1000).toFixed(1)}B`
  return `${amount}`
}

function fluidFill(slot: RecipeSlot): number {
  const amount = slot.ingredient.amount ?? slot.ingredient.count
  const capacity = slot.capacity ?? slot.ingredient.capacity ?? Math.max(amount, 1000)
  return Math.max(12, Math.min(100, Math.round((amount / capacity) * 100)))
}

function cssColor(color?: number): string | undefined {
  if (color == null) return undefined
  return `#${(color & 0xffffff).toString(16).padStart(6, '0')}`
}
