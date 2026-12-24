import type { ItemRecord, LookupMode, RecipeQueryResult, RecipeRecord } from '@shared/types'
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
  const kind = layoutKind(props.recipe)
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
          {kind === 'crafting' ? <CraftingGrid recipe={props.recipe} onHover={props.onHover} onLookup={props.onLookup} /> : null}
          {kind === 'cooking' ? <CookingLayout recipe={props.recipe} onHover={props.onHover} onLookup={props.onLookup} /> : null}
          {kind === 'stonecutting' ? <PairLayout recipe={props.recipe} onHover={props.onHover} onLookup={props.onLookup} /> : null}
          {kind === 'smithing' ? <SmithingLayout recipe={props.recipe} onHover={props.onHover} onLookup={props.onLookup} /> : null}
          {kind === 'inscriber' ? <InscriberLayout recipe={props.recipe} onHover={props.onHover} onLookup={props.onLookup} /> : null}
          {kind === 'machine' ? <MachineLayout recipe={props.recipe} onHover={props.onHover} onLookup={props.onLookup} /> : null}
        </div>
      </div>
      <RecipeInfo recipe={props.recipe} />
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
  const output = props.recipe.slots.find((slot) => slot.role === 'output')?.ingredient ?? props.recipe.outputs[0]
  return (
    <div className="craft-grid">
      <div className="grid-n" style={{ gridTemplateColumns: 'repeat(3, 36px)' }}>
        {cells.map((slot, i) =>
          slot ? (
            <SlotIcon key={i} ingredient={slot.ingredient} onHover={props.onHover} onLookup={props.onLookup} />
          ) : (
            <div key={i} className="slot empty" />
          )
        )}
      </div>
      <div className="progress-arrow" aria-hidden="true" />
      {output ? (
        <SlotIcon ingredient={output} output onHover={props.onHover} onLookup={props.onLookup} />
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
  const input = props.recipe.inputs[0]
  const output = props.recipe.outputs[0]
  return (
    <div className="cook-grid">
      <div className="cook-left">
        {input ? <SlotIcon ingredient={input} onHover={props.onHover} onLookup={props.onLookup} /> : <div className="slot empty" />}
        <div className="flame-meter" title="Fuel" />
        <div className="slot empty fuel" title="Fuel" />
      </div>
      <div className="progress-arrow wide" aria-hidden="true" />
      {output ? <SlotIcon ingredient={output} output onHover={props.onHover} onLookup={props.onLookup} /> : <div className="slot empty output" />}
    </div>
  )
}

function PairLayout(props: {
  recipe: RecipeRecord
  onHover: (item: ItemRecord | null) => void
  onLookup: (id: string, mode: LookupMode) => void
}) {
  const input = props.recipe.inputs[0]
  const output = props.recipe.outputs[0]
  return (
    <div className="pair-grid">
      {input ? <SlotIcon ingredient={input} onHover={props.onHover} onLookup={props.onLookup} /> : <div className="slot empty" />}
      <div className="progress-arrow" aria-hidden="true" />
      {output ? <SlotIcon ingredient={output} output onHover={props.onHover} onLookup={props.onLookup} /> : <div className="slot empty output" />}
    </div>
  )
}

function SmithingLayout(props: {
  recipe: RecipeRecord
  onHover: (item: ItemRecord | null) => void
  onLookup: (id: string, mode: LookupMode) => void
}) {
  const inputs = props.recipe.inputs.slice(0, 3)
  const output = props.recipe.outputs[0]
  return (
    <div className="pair-grid">
      <div className="smith-inputs">
        {Array.from({ length: 3 }, (_, i) =>
          inputs[i] ? (
            <SlotIcon key={i} ingredient={inputs[i]} onHover={props.onHover} onLookup={props.onLookup} />
          ) : (
            <div key={i} className="slot empty" />
          )
        )}
      </div>
      <div className="progress-arrow" aria-hidden="true" />
      {output ? <SlotIcon ingredient={output} output onHover={props.onHover} onLookup={props.onLookup} /> : <div className="slot empty output" />}
    </div>
  )
}

function InscriberLayout(props: {
  recipe: RecipeRecord
  onHover: (item: ItemRecord | null) => void
  onLookup: (id: string, mode: LookupMode) => void
}) {
  const output = props.recipe.outputs[0]
  return (
    <div className="inscriber-grid">
      <div className="inscriber-inputs">
        {[0, 1, 2].map((y) => {
          const slot = props.recipe.slots.find((entry) => entry.role === 'input' && entry.y === y)
          return slot ? (
            <SlotIcon key={y} ingredient={slot.ingredient} onHover={props.onHover} onLookup={props.onLookup} />
          ) : (
            <div key={y} className="slot empty" title={y === 0 ? 'Top' : y === 1 ? 'Middle' : 'Bottom'} />
          )
        })}
      </div>
      <div className="progress-bar" aria-hidden="true" />
      {output ? <SlotIcon ingredient={output} output onHover={props.onHover} onLookup={props.onLookup} /> : <div className="slot empty output" />}
    </div>
  )
}

function MachineLayout(props: {
  recipe: RecipeRecord
  onHover: (item: ItemRecord | null) => void
  onLookup: (id: string, mode: LookupMode) => void
}) {
  const itemsIn = props.recipe.inputs.filter((entry) => entry.kind !== 'fluid' && !entry.id.startsWith('fluid:'))
  const fluidsIn = props.recipe.inputs.filter((entry) => entry.kind === 'fluid' || entry.id.startsWith('fluid:'))
  const itemsOut = props.recipe.outputs.filter((entry) => entry.kind !== 'fluid' && !entry.id.startsWith('fluid:'))
  const fluidsOut = props.recipe.outputs.filter((entry) => entry.kind === 'fluid' || entry.id.startsWith('fluid:'))
  return (
    <div className="machine-grid">
      <div className="machine-side">
        {chunk(itemsIn, 3).map((row, y) => (
          <div key={`in-${y}`} className="slot-row">
            {row.map((input, i) => (
              <SlotIcon key={`${input.id}-${i}`} ingredient={input} onHover={props.onHover} onLookup={props.onLookup} />
            ))}
          </div>
        ))}
        {fluidsIn.length ? (
          <div className="slot-row">
            {fluidsIn.map((input, i) => (
              <SlotIcon key={`${input.id}-f-${i}`} ingredient={input} fluid onHover={props.onHover} onLookup={props.onLookup} />
            ))}
          </div>
        ) : null}
      </div>
      <div className="progress-arrow wide" aria-hidden="true" />
      <div className="machine-side">
        {chunk(itemsOut, 3).map((row, y) => (
          <div key={`out-${y}`} className="slot-row">
            {row.map((output, i) => (
              <SlotIcon
                key={`${output.id}-${i}`}
                ingredient={output}
                output
                onHover={props.onHover}
                onLookup={props.onLookup}
              />
            ))}
          </div>
        ))}
        {fluidsOut.length ? (
          <div className="slot-row">
            {fluidsOut.map((output, i) => (
              <SlotIcon
                key={`${output.id}-f-${i}`}
                ingredient={output}
                output
                fluid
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
  const lines: string[] = []
  const cookTime = Number(props.recipe.extras.cookTime ?? props.recipe.extras.duration ?? 0)
  const eu = Number(props.recipe.extras.eu ?? 0)
  const energy = Number(props.recipe.extras.energy ?? 0)
  const total = Number(props.recipe.extras.totalEu ?? (cookTime && eu ? cookTime * eu : 0))
  if (total) lines.push(`Total: ${total.toLocaleString()} EU`)
  if (eu) lines.push(`Usage: ${eu} EU/t`)
  if (energy) lines.push(`Energy: ${energy.toLocaleString()} RF`)
  if (cookTime) lines.push(eu || energy ? `Duration: ${formatDuration(cookTime)}` : `${Math.max(1, Math.round(cookTime / 20))} seconds`)
  if (props.recipe.extras.experience) lines.push(`${props.recipe.extras.experience} XP`)
  if (props.recipe.extras.heat) lines.push(`Heat: ${String(props.recipe.extras.heat)}`)
  if (props.recipe.extras.mode) lines.push(String(props.recipe.extras.mode))
  if (!lines.length) return null
  return (
    <div className="recipe-info">
      {lines.map((line) => (
        <span key={line}>{line}</span>
      ))}
    </div>
  )
}

function SlotIcon(props: {
  ingredient: { id: string; count: number; alternatives?: string[]; kind?: string; chance?: number }
  output?: boolean
  fluid?: boolean
  onHover: (item: ItemRecord | null) => void
  onLookup: (id: string, mode: LookupMode) => void
}) {
  const chance = props.ingredient.chance
  return (
    <div className={`slot-wrap ${props.output ? 'output' : ''} ${props.fluid ? 'fluid' : ''}`}>
      <ItemIcon
        id={props.ingredient.id}
        count={props.ingredient.count}
        alternatives={props.ingredient.alternatives}
        onHover={props.onHover}
        onLookup={props.onLookup}
      />
      {chance != null && chance < 1 ? <em className="chance">{Math.round(chance * 100)}%</em> : null}
    </div>
  )
}

function layoutKind(recipe: RecipeRecord): 'crafting' | 'cooking' | 'stonecutting' | 'smithing' | 'inscriber' | 'machine' {
  const category = recipe.category.toLowerCase()
  if (category.includes('crafting') || category.includes('shaped') || category.includes('shapeless') || category.includes('mechanical_crafting')) {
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

function chunk<T>(values: T[], size: number): T[][] {
  const rows: T[][] = []
  for (let i = 0; i < values.length; i += size) rows.push(values.slice(i, i + size))
  return rows.length ? rows : [[]]
}

function formatDuration(ticks: number): string {
  if (ticks < 20) return `${ticks} t`
  const seconds = ticks / 20
  return seconds >= 10 ? `${Math.round(seconds)} s` : `${seconds.toFixed(1)} s`
}
