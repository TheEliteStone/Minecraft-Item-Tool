package dev.packjei.export;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import mezz.jei.api.gui.builder.IIngredientAcceptor;
import mezz.jei.api.gui.builder.IRecipeLayoutBuilder;
import mezz.jei.api.gui.builder.IRecipeSlotBuilder;
import mezz.jei.api.gui.drawable.IDrawable;
import mezz.jei.api.gui.ingredient.IRecipeSlotRichTooltipCallback;
import mezz.jei.api.gui.ingredient.IRecipeSlotTooltipCallback;
import mezz.jei.api.gui.placement.HorizontalAlignment;
import mezz.jei.api.gui.placement.VerticalAlignment;
import mezz.jei.api.gui.widgets.ISlottedWidgetFactory;
import mezz.jei.api.ingredients.IIngredientRenderer;
import mezz.jei.api.ingredients.IIngredientType;
import mezz.jei.api.ingredients.ITypedIngredient;
import mezz.jei.api.recipe.RecipeIngredientRole;
import net.minecraft.nbt.CompoundTag;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.level.material.Fluid;
import net.minecraftforge.fluids.FluidStack;

import java.util.ArrayList;
import java.util.List;

public class CollectingLayout implements IRecipeLayoutBuilder {
    private final List<Slot> slots = new ArrayList<>();

    @Override
    public IRecipeSlotBuilder addSlot(RecipeIngredientRole role) {
        Slot slot = new Slot(role);
        slots.add(slot);
        return slot;
    }

    @Override
    public IRecipeSlotBuilder addSlot(RecipeIngredientRole role, int x, int y) {
        Slot slot = new Slot(role);
        slot.setPosition(x, y);
        slots.add(slot);
        return slot;
    }

    @Override
    public IRecipeSlotBuilder addSlotToWidget(RecipeIngredientRole role, ISlottedWidgetFactory<?> factory) {
        return addSlot(role);
    }

    @Override
    public IIngredientAcceptor<?> addInvisibleIngredients(RecipeIngredientRole role) {
        return addSlot(role);
    }

    @Override
    public void moveRecipeTransferButton(int x, int y) {}

    @Override
    public void setShapeless() {}

    @Override
    public void setShapeless(int x, int y) {}

    @Override
    public void createFocusLink(IIngredientAcceptor<?>... slots) {}

    public JsonObject toRecipe(String id, String category, String categoryName, List<String> catalysts) {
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
            JsonObject ingredient = DumpWriter.ingredient(slot.ids.get(0), slot.count);
            JsonArray alts = new JsonArray();
            slot.ids.forEach(alts::add);
            ingredient.add("alternatives", alts);
            JsonObject slotObj = new JsonObject();
            slotObj.addProperty("role", slot.role == RecipeIngredientRole.OUTPUT ? "output" : slot.role == RecipeIngredientRole.CATALYST ? "catalyst" : "input");
            slotObj.addProperty("x", slot.x);
            slotObj.addProperty("y", slot.y);
            slotObj.add("ingredient", ingredient);
            slotJson.add(slotObj);
            if (slot.role == RecipeIngredientRole.OUTPUT) outputs.add(ingredient);
            else if (slot.role == RecipeIngredientRole.CATALYST) catalystJson.add(ingredient);
            else inputs.add(ingredient);
        }
        json.add("inputs", inputs);
        json.add("outputs", outputs);
        json.add("catalysts", catalystJson);
        json.add("slots", slotJson);
        json.add("extras", new JsonObject());
        return json;
    }

    private static class Slot implements IRecipeSlotBuilder {
        final RecipeIngredientRole role;
        int x;
        int y;
        final List<String> ids = new ArrayList<>();
        int count = 1;

        Slot(RecipeIngredientRole role) {
            this.role = role;
        }

        @Override
        public IRecipeSlotBuilder setPosition(int x, int y) {
            this.x = x;
            this.y = y;
            return this;
        }

        @Override
        public IRecipeSlotBuilder setPosition(int x, int y, int width, int height, HorizontalAlignment horizontalAlignment, VerticalAlignment verticalAlignment) {
            return setPosition(x, y);
        }

        @Override
        public int getWidth() { return 16; }

        @Override
        public int getHeight() { return 16; }

        @Override
        public IRecipeSlotBuilder addItemStack(ItemStack stack) {
            if (!stack.isEmpty()) {
                ids.add(DumpWriter.itemId(stack));
                count = Math.max(count, stack.getCount());
            }
            return this;
        }

        @Override
        public IRecipeSlotBuilder addItemStacks(List<ItemStack> stacks) {
            stacks.forEach(this::addItemStack);
            return this;
        }

        @Override
        public IRecipeSlotBuilder addFluidStack(Fluid fluid) {
            return addFluidStack(fluid, 1000);
        }

        @Override
        public IRecipeSlotBuilder addFluidStack(Fluid fluid, long amount) {
            ids.add("fluid:" + fluid.builtInRegistryHolder().key().location());
            count = (int) Math.max(1, amount);
            return this;
        }

        @Override
        public IRecipeSlotBuilder addFluidStack(Fluid fluid, long amount, CompoundTag tag) {
            return addFluidStack(fluid, amount);
        }

        @Override
        public <I> IRecipeSlotBuilder addIngredient(IIngredientType<I> type, I ingredient) {
            if (ingredient instanceof ItemStack stack) return addItemStack(stack);
            if (ingredient instanceof FluidStack stack) return addFluidStack(stack.getFluid(), stack.getAmount());
            return this;
        }

        @Override
        public <I> IRecipeSlotBuilder addIngredients(IIngredientType<I> type, List<I> ingredients) {
            for (I ingredient : ingredients) addIngredient(type, ingredient);
            return this;
        }

        @Override
        public IRecipeSlotBuilder addIngredientsUnsafe(List<?> ingredients) {
            for (Object ingredient : ingredients) {
                if (ingredient instanceof ItemStack stack) addItemStack(stack);
            }
            return this;
        }

        @Override
        public IRecipeSlotBuilder addTypedIngredients(List<ITypedIngredient<?>> ingredients) {
            for (ITypedIngredient<?> ingredient : ingredients) {
                ingredient.getItemStack().ifPresent(this::addItemStack);
            }
            return this;
        }

        @Override
        public IRecipeSlotBuilder addOptionalTypedIngredients(List<java.util.Optional<ITypedIngredient<?>>> ingredients) {
            for (var ingredient : ingredients) ingredient.ifPresent(value -> value.getItemStack().ifPresent(this::addItemStack));
            return this;
        }

        @Override public IRecipeSlotBuilder setFluidRenderer(long capacity, boolean showCapacity, int width, int height) { return this; }
        @Override public IRecipeSlotBuilder setStandardSlotBackground() { return this; }
        @Override public IRecipeSlotBuilder setOutputSlotBackground() { return this; }
        @Override public IRecipeSlotBuilder setBackground(IDrawable drawable, int x, int y) { return this; }
        @Override public IRecipeSlotBuilder setOverlay(IDrawable drawable, int x, int y) { return this; }
        @Override public IRecipeSlotBuilder setSlotName(String slotName) { return this; }
        @Override public IRecipeSlotBuilder addTooltipCallback(IRecipeSlotTooltipCallback callback) { return this; }
        @Override public IRecipeSlotBuilder addRichTooltipCallback(IRecipeSlotRichTooltipCallback callback) { return this; }
        @Override public <T> IRecipeSlotBuilder setCustomRenderer(IIngredientType<T> type, IIngredientRenderer<T> renderer) { return this; }
    }
}
