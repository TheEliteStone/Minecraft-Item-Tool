package dev.packjei.export;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import com.mojang.datafixers.util.Either;
import mezz.jei.api.gui.builder.IIngredientAcceptor;
import mezz.jei.api.gui.builder.IRecipeLayoutBuilder;
import mezz.jei.api.gui.builder.IRecipeSlotBuilder;
import mezz.jei.api.gui.builder.ITooltipBuilder;
import mezz.jei.api.gui.drawable.IDrawable;
import mezz.jei.api.gui.drawable.TilingDirection;
import mezz.jei.api.gui.ingredient.IRecipeSlotRichTooltipCallback;
import mezz.jei.api.gui.ingredient.IRecipeSlotView;
import mezz.jei.api.gui.placement.HorizontalAlignment;
import mezz.jei.api.gui.placement.VerticalAlignment;
import mezz.jei.api.ingredients.IIngredientRenderer;
import mezz.jei.api.ingredients.IIngredientType;
import mezz.jei.api.ingredients.ITypedIngredient;
import mezz.jei.api.recipe.RecipeIngredientRole;
import mezz.jei.api.runtime.IJeiKeyMapping;
import net.minecraft.core.component.DataComponentPatch;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.network.chat.Component;
import net.minecraft.network.chat.FormattedText;
import net.minecraft.util.context.ContextMap;
import net.minecraft.world.inventory.tooltip.TooltipComponent;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.ItemStackTemplate;
import net.minecraft.world.item.crafting.Ingredient;
import net.minecraft.world.item.crafting.display.SlotDisplay;
import net.minecraft.world.level.ItemLike;
import net.minecraft.world.level.material.Fluid;
import net.neoforged.neoforge.fluids.FluidStack;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.stream.Stream;

public class CollectingLayout implements IRecipeLayoutBuilder {
    final List<Slot> slots = new ArrayList<>();
    boolean shapeless;

    @Override
    public IRecipeSlotBuilder addSlot(RecipeIngredientRole role) {
        Slot slot = new Slot(role, true);
        slots.add(slot);
        return slot;
    }

    @Override
    public IIngredientAcceptor<?> addInvisibleIngredients(RecipeIngredientRole role) {
        Slot slot = new Slot(role, false);
        slots.add(slot);
        return slot;
    }

    @Override public void moveRecipeTransferButton(int x, int y) {}
    @Override public void setShapeless() { shapeless = true; }
    @Override public void setShapeless(int x, int y) { shapeless = true; }
    @Override public void createFocusLink(IIngredientAcceptor<?>... slots) {}
    @Override public void createFocusLink(Collection<? extends IIngredientAcceptor<?>> slots) {}

    public void captureTooltips() {
        for (Slot slot : slots) slot.captureTooltips();
    }

    public JsonObject toRecipe(String id, String category, String categoryName, List<String> catalysts, JsonObject extras, JsonObject layout, JsonArray info) {
        JsonObject json = new JsonObject();
        json.addProperty("id", id);
        json.addProperty("category", category);
        json.addProperty("categoryName", categoryName);
        JsonArray inputs = new JsonArray();
        JsonArray outputs = new JsonArray();
        JsonArray catalystJson = DumpWriter.catalystArray(catalysts);
        JsonArray slotJson = new JsonArray();
        for (Slot slot : slots) {
            if (slot.ids.isEmpty()) continue;
            JsonObject ingredient = slot.toIngredient();
            if (slot.visible) {
                JsonObject slotObj = new JsonObject();
                slotObj.addProperty("role", slot.roleName());
                slotObj.addProperty("x", slot.x);
                slotObj.addProperty("y", slot.y);
                slotObj.addProperty("width", slot.width);
                slotObj.addProperty("height", slot.height);
                slotObj.addProperty("background", slot.background);
                if (!slot.tooltip.isEmpty()) slotObj.add("tooltip", DumpWriter.stringArray(slot.tooltip));
                if (slot.chance != null) slotObj.addProperty("chance", slot.chance);
                if (slot.notConsumed) slotObj.addProperty("notConsumed", true);
                if (slot.capacity > 0) slotObj.addProperty("capacity", slot.capacity);
                slotObj.add("ingredient", ingredient);
                slotJson.add(slotObj);
            }
            if (slot.role == RecipeIngredientRole.OUTPUT) outputs.add(ingredient);
            else if (slot.role == RecipeIngredientRole.CRAFTING_STATION || slot.role == RecipeIngredientRole.RENDER_ONLY) catalystJson.add(ingredient);
            else inputs.add(ingredient);
        }
        json.add("inputs", inputs);
        json.add("outputs", outputs);
        json.add("catalysts", catalystJson);
        json.add("slots", slotJson);
        if (shapeless) extras.addProperty("shapeless", true);
        json.add("extras", extras);
        json.add("layout", layout);
        json.add("info", info);
        return json;
    }

    static class Slot implements IRecipeSlotBuilder {
        final RecipeIngredientRole role;
        final boolean visible;
        int x;
        int y;
        int width = 16;
        int height = 16;
        final List<String> ids = new ArrayList<>();
        int count = 1;
        boolean fluid;
        Double chance;
        boolean notConsumed;
        long capacity;
        boolean showCapacity;
        String background = "standard";
        String slotName;
        final List<String> tooltip = new ArrayList<>();
        final List<IRecipeSlotRichTooltipCallback> richCallbacks = new ArrayList<>();

        Slot(RecipeIngredientRole role, boolean visible) {
            this.role = role;
            this.visible = visible;
            if (role == RecipeIngredientRole.OUTPUT) background = "output";
            if (role == RecipeIngredientRole.CRAFTING_STATION) notConsumed = true;
        }

        String roleName() {
            if (role == RecipeIngredientRole.OUTPUT) return "output";
            if (role == RecipeIngredientRole.CRAFTING_STATION || role == RecipeIngredientRole.RENDER_ONLY) return "catalyst";
            return "input";
        }

        JsonObject toIngredient() {
            JsonObject ingredient = DumpWriter.ingredient(ids.get(0), count);
            JsonArray alts = new JsonArray();
            ids.forEach(alts::add);
            ingredient.add("alternatives", alts);
            ingredient.addProperty("kind", fluid || ids.get(0).startsWith("fluid:") ? "fluid" : "item");
            if (fluid || ids.get(0).startsWith("fluid:")) ingredient.addProperty("amount", count);
            if (chance != null) ingredient.addProperty("chance", chance);
            if (notConsumed) ingredient.addProperty("notConsumed", true);
            if (capacity > 0) ingredient.addProperty("capacity", capacity);
            if (!tooltip.isEmpty()) ingredient.add("tooltip", DumpWriter.stringArray(tooltip));
            return ingredient;
        }

        void captureTooltips() {
            DummySlotView view = new DummySlotView(this);
            CollectingTooltip collector = new CollectingTooltip();
            for (IRecipeSlotRichTooltipCallback callback : richCallbacks) {
                try { callback.onRichTooltip(view, collector); } catch (Throwable ignored) {}
            }
            tooltip.addAll(collector.lines);
            if (notConsumed) tooltip.add("Not consumed");
            if (fluid || ids.stream().anyMatch(id -> id.startsWith("fluid:"))) {
                tooltip.add(count + " mB");
                if (showCapacity && capacity > 0) tooltip.add("Capacity: " + capacity + " mB");
            }
        }

        @Override public IRecipeSlotBuilder setPosition(int x, int y) { this.x = x; this.y = y; return this; }
        @Override public IRecipeSlotBuilder setPosition(int x, int y, int width, int height, HorizontalAlignment horizontalAlignment, VerticalAlignment verticalAlignment) { return setPosition(x, y); }
        @Override public int getWidth() { return width; }
        @Override public int getHeight() { return height; }

        public void acceptItemStack(ItemStack stack) {
            if (stack != null && !stack.isEmpty()) {
                ids.add(DumpWriter.itemId(stack));
                count = Math.max(count, stack.getCount());
                fluid = false;
            }
        }

        void addFluid(Fluid fluid, long amount) {
            ids.add("fluid:" + BuiltInRegistries.FLUID.getKey(fluid));
            count = (int) Math.max(1, amount);
            this.fluid = true;
        }

        @Override public IRecipeSlotBuilder add(SlotDisplay slotDisplay) { return this; }
        @Override public <I> IRecipeSlotBuilder add(IIngredientType<I> ingredientType, SlotDisplay slotDisplay) { return this; }
        @Override public IRecipeSlotBuilder add(ItemStack itemStack) { acceptItemStack(itemStack); return this; }
        @Override public IRecipeSlotBuilder add(ItemLike itemLike) { acceptItemStack(new ItemStack(itemLike)); return this; }
        @Override public IRecipeSlotBuilder add(ItemStackTemplate itemStackTemplate) {
            try { acceptItemStack(itemStackTemplate.create()); } catch (Throwable ignored) {}
            return this;
        }
        @Override public IRecipeSlotBuilder add(Fluid fluid) { return add(fluid, 1000); }
        @Override public IRecipeSlotBuilder add(Fluid fluid, long amount) { addFluid(fluid, amount); return this; }
        @Override public IRecipeSlotBuilder add(Fluid fluid, long amount, DataComponentPatch component) { return add(fluid, amount); }
        @Override public IRecipeSlotBuilder add(Ingredient ingredient) {
            try {
                for (ItemStack stack : ingredient.items().map(holder -> new ItemStack(holder.value())).toList()) acceptItemStack(stack);
            } catch (Throwable ignored) {
            }
            return this;
        }
        @Override public <I> IRecipeSlotBuilder add(IIngredientType<I> ingredientType, Ingredient ingredient) { return add(ingredient); }
        @Override public <I> IRecipeSlotBuilder add(ITypedIngredient<I> typedIngredient) {
            typedIngredient.getItemStack().ifPresent(this::acceptItemStack);
            Object value = typedIngredient.getIngredient();
            if (value instanceof FluidStack stack) addFluid(stack.getFluid(), stack.getAmount());
            return this;
        }
        @Override public <I> IRecipeSlotBuilder add(IIngredientType<I> type, I ingredient) {
            if (ingredient instanceof ItemStack stack) acceptItemStack(stack);
            if (ingredient instanceof FluidStack stack) addFluid(stack.getFluid(), stack.getAmount());
            if (ingredient instanceof Fluid fluid) addFluid(fluid, 1000);
            return this;
        }
        @Override public <I> IRecipeSlotBuilder addIngredients(IIngredientType<I> type, List<I> ingredients) {
            for (I ingredient : ingredients) add(type, ingredient);
            return this;
        }
        @Override public IRecipeSlotBuilder addIngredientsUnsafe(List<?> ingredients) {
            for (Object ingredient : ingredients) {
                if (ingredient instanceof ItemStack stack) acceptItemStack(stack);
                else if (ingredient instanceof FluidStack stack) addFluid(stack.getFluid(), stack.getAmount());
            }
            return this;
        }
        @Override public IRecipeSlotBuilder addTypedIngredients(List<ITypedIngredient<?>> ingredients) {
            ingredients.forEach(this::add);
            return this;
        }
        @Override public IRecipeSlotBuilder addOptionalTypedIngredients(List<Optional<ITypedIngredient<?>>> ingredients) {
            for (Optional<ITypedIngredient<?>> ingredient : ingredients) ingredient.ifPresent(this::add);
            return this;
        }
        @Override public IRecipeSlotBuilder addItemStacks(List<ItemStack> itemStacks) {
            itemStacks.forEach(this::acceptItemStack);
            return this;
        }
        @Override public ContextMap getContextMap() { return ContextMap.EMPTY; }

        @Override public IRecipeSlotBuilder addRichTooltipCallback(IRecipeSlotRichTooltipCallback callback) { richCallbacks.add(callback); return this; }
        @Override public IRecipeSlotBuilder setSlotName(String slotName) { this.slotName = slotName; return this; }
        @Override public IRecipeSlotBuilder setStandardSlotBackground() { background = "standard"; return this; }
        @Override public IRecipeSlotBuilder setOutputSlotBackground() { background = "output"; return this; }
        @Override public IRecipeSlotBuilder setBackground(IDrawable background, int xOffset, int yOffset) { return this; }
        @Override public IRecipeSlotBuilder setHoverPadding(int paddingTop, int paddingBottom, int paddingLeft, int paddingRight) { return this; }
        @Override public IRecipeSlotBuilder setOverlay(IDrawable overlay, int xOffset, int yOffset) { return this; }
        @Override public IRecipeSlotBuilder setFluidRenderer(long capacity, boolean showCapacity, int width, int height) {
            this.capacity = capacity;
            this.showCapacity = showCapacity;
            this.width = Math.max(1, width);
            this.height = Math.max(1, height);
            return this;
        }
        @Override public IRecipeSlotBuilder setFluidRenderer(long capacity, boolean showCapacity, int width, int height, TilingDirection tilingDirection) {
            return setFluidRenderer(capacity, showCapacity, width, height);
        }
        @Override public <T> IRecipeSlotBuilder setCustomRenderer(IIngredientType<T> type, IIngredientRenderer<T> renderer) {
            if (renderer != null) {
                width = Math.max(width, renderer.getWidth());
                height = Math.max(height, renderer.getHeight());
            }
            return this;
        }
    }

    static final class DummySlotView implements IRecipeSlotView {
        private final Slot slot;
        DummySlotView(Slot slot) { this.slot = slot; }
        @Override public Stream<ITypedIngredient<?>> getAllIngredients() { return Stream.empty(); }
        @Override public List<ITypedIngredient<?>> getAllIngredientsList() { return List.of(); }
        @Override public Optional<ITypedIngredient<?>> getDisplayedIngredient() { return Optional.empty(); }
        @Override public Stream<ITypedIngredient<?>> getDisplayedIngredients() { return Stream.empty(); }
        @Override public Optional<net.minecraft.tags.TagKey<?>> getTagKey() { return Optional.empty(); }
        @Override public RecipeIngredientRole getRole() { return slot.role; }
        @Override public void drawHighlight(net.minecraft.client.gui.GuiGraphicsExtractor guiGraphics, int color) {}
        @Override public Optional<String> getSlotName() { return Optional.ofNullable(slot.slotName); }
    }

    static final class CollectingTooltip implements ITooltipBuilder {
        final List<String> lines = new ArrayList<>();
        @Override public void add(FormattedText component) { if (component != null) lines.add(component.getString()); }
        @Override public void addAll(Collection<? extends FormattedText> components) { components.forEach(this::add); }
        @Override public void add(TooltipComponent component) {}
        @Override public void addKeyUsageComponent(String translationKey, IJeiKeyMapping keyMapping) {}
        @Override public void setIngredient(ITypedIngredient<?> typedIngredient) {}
        @Override public void clearIngredient() {}
        @Override public List<Either<FormattedText, TooltipComponent>> getLines() { return List.of(); }
    }
}
