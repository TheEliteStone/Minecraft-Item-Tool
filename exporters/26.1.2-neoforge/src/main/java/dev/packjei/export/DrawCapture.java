package dev.packjei.export;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import mezz.jei.api.gui.drawable.IDrawable;
import mezz.jei.api.gui.ingredient.IRecipeSlotDrawable;
import mezz.jei.api.gui.ingredient.IRecipeSlotDrawablesView;
import mezz.jei.api.gui.ingredient.IRecipeSlotsView;
import mezz.jei.api.gui.inputs.IJeiGuiEventListener;
import mezz.jei.api.gui.inputs.IJeiInputHandler;
import mezz.jei.api.gui.placement.HorizontalAlignment;
import mezz.jei.api.gui.placement.IPlaceable;
import mezz.jei.api.gui.placement.VerticalAlignment;
import mezz.jei.api.gui.widgets.IButtonWidget;
import mezz.jei.api.gui.widgets.ICycleButtonWidget;
import mezz.jei.api.gui.widgets.IDrawableWidget;
import mezz.jei.api.gui.widgets.IRecipeExtrasBuilder;
import mezz.jei.api.gui.widgets.IRecipeWidget;
import mezz.jei.api.gui.widgets.IRecipeWidgetTooltipCallback;
import mezz.jei.api.gui.widgets.IScrollBoxWidget;
import mezz.jei.api.gui.widgets.IScrollGridWidget;
import mezz.jei.api.gui.widgets.ISlottedRecipeWidget;
import mezz.jei.api.gui.widgets.ITextWidget;
import mezz.jei.api.recipe.IFocusGroup;
import mezz.jei.api.recipe.category.IRecipeCategory;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.Font;
import net.minecraft.network.chat.FormattedText;
import net.minecraft.world.inventory.tooltip.TooltipComponent;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.function.Consumer;

public final class DrawCapture {
    private DrawCapture() {}

    public static JsonObject capture(Minecraft minecraft, IRecipeCategory<?> category, Object recipe, IFocusGroup focuses, JsonArray info) {
        JsonObject layout = new JsonObject();
        int width = 116;
        int height = 54;
        try {
            width = Math.max(1, category.getWidth());
            height = Math.max(1, category.getHeight());
        } catch (Throwable ignored) {
        }
        layout.addProperty("width", width);
        layout.addProperty("height", height);
        JsonArray texts = new JsonArray();
        CollectingExtras extras = new CollectingExtras();
        try {
            @SuppressWarnings("unchecked")
            IRecipeCategory<Object> typed = (IRecipeCategory<Object>) category;
            typed.createRecipeExtras(extras, recipe, focuses);
        } catch (Throwable ignored) {
        }
        extras.texts.forEach(texts::add);
        extras.info.forEach(info::add);
        layout.add("texts", texts);
        return layout;
    }

    static final class CollectingExtras implements IRecipeExtrasBuilder {
        final List<JsonObject> texts = new ArrayList<>();
        final List<String> info = new ArrayList<>();

        @Override public IRecipeSlotDrawablesView getRecipeSlots() { return List::of; }
        @Override public void addDrawable(IDrawable drawable, int xPos, int yPos) {}
        @Override public IPlaceable<?> addDrawable(IDrawable drawable) { return new DummyPlaceable(); }
        @Override public IDrawableWidget addDrawableWidget(IDrawable drawable) { return new DummyDrawable(); }
        @Override public IDrawableWidget addTooltipArea(int xPos, int yPos, int width, int height) { return new DummyDrawable(); }
        @Override public IButtonWidget<?> addButton(int width, int height, Runnable onPress) { return null; }
        @Override public <T> ICycleButtonWidget<T> addCycleButton(List<T> values, T initialValue, int width, int height, Consumer<T> onValueChanged) { return null; }
        @Override public void addWidget(IRecipeWidget widget) {}
        @Override public void addSlottedWidget(ISlottedRecipeWidget widget, List<IRecipeSlotDrawable> slots) {}
        @Override public void addInputHandler(IJeiInputHandler inputHandler) {}
        @Override public void addGuiEventListener(IJeiGuiEventListener guiEventListener) {}
        @Override public IScrollBoxWidget addScrollBoxWidget(int width, int height, int xPos, int yPos) { return null; }
        @Override public IScrollGridWidget addScrollGridWidget(List<IRecipeSlotDrawable> slots, int columns, int visibleRows) { return null; }
        @Override public IPlaceable<?> addRecipeArrow() { return new DummyPlaceable(); }
        @Override public IDrawableWidget addRecipeArrowWidget() { return new DummyDrawable(); }
        @Override public IPlaceable<?> addRecipePlusSign() { return new DummyPlaceable(); }
        @Override public IDrawableWidget addRecipePlusSignWidget() { return new DummyDrawable(); }
        @Override public IPlaceable<?> addAnimatedRecipeArrow(int ticksPerCycle) { return new DummyPlaceable(); }
        @Override public IDrawableWidget addAnimatedRecipeArrowWidget(int ticksPerCycle) { return new DummyDrawable(); }
        @Override public IPlaceable<?> addAnimatedRecipeFlame(int cookTime) {
            info.add("Cook time: " + cookTime + " t");
            return new DummyPlaceable();
        }
        @Override public IDrawableWidget addAnimatedRecipeFlameWidget(int cookTime) {
            info.add("Cook time: " + cookTime + " t");
            return new DummyDrawable();
        }
        @Override public ITextWidget addText(List<FormattedText> text, int maxWidth, int maxHeight) {
            CapturingText widget = new CapturingText(text, maxWidth, maxHeight);
            JsonObject json = new JsonObject();
            json.addProperty("x", 0);
            json.addProperty("y", 0);
            json.addProperty("text", widget.joined);
            texts.add(json);
            info.add(widget.joined);
            widget.owner = json;
            return widget;
        }
    }

    static final class CapturingText implements ITextWidget {
        final String joined;
        JsonObject owner;
        final int width;
        final int height;

        CapturingText(List<FormattedText> text, int width, int height) {
            this.joined = text.stream().map(FormattedText::getString).reduce((a, b) -> a + " " + b).orElse("");
            this.width = width;
            this.height = height;
        }

        @Override public ITextWidget setFont(Font font) { return this; }
        @Override public ITextWidget setColor(int color) {
            if (owner != null) owner.addProperty("color", color);
            return this;
        }
        @Override public ITextWidget setLineSpacing(int spacing) { return this; }
        @Override public ITextWidget setShadow(boolean shadow) { return this; }
        @Override public ITextWidget setTextAlignment(HorizontalAlignment horizontalAlignment) { return this; }
        @Override public ITextWidget setTextAlignment(VerticalAlignment verticalAlignment) { return this; }
        @Override public ITextWidget setPosition(int xPos, int yPos) {
            if (owner != null) {
                owner.addProperty("x", xPos);
                owner.addProperty("y", yPos);
            }
            return this;
        }
        @Override public ITextWidget setPosition(int areaX, int areaY, int areaWidth, int areaHeight, HorizontalAlignment horizontalAlignment, VerticalAlignment verticalAlignment) {
            return setPosition(areaX, areaY);
        }
        @Override public int getWidth() { return width; }
        @Override public int getHeight() { return height; }
        @Override public ITextWidget setTooltip(FormattedText tooltip) { return this; }
        @Override public ITextWidget setTooltip(Collection<? extends FormattedText> tooltip) { return this; }
        @Override public ITextWidget setTooltip(TooltipComponent tooltip) { return this; }
        @Override public ITextWidget setTooltip(IRecipeWidgetTooltipCallback tooltipCallback) { return this; }
    }

    static final class DummyPlaceable implements IPlaceable<DummyPlaceable> {
        @Override public DummyPlaceable setPosition(int xPos, int yPos) { return this; }
        @Override public DummyPlaceable setPosition(int areaX, int areaY, int areaWidth, int areaHeight, HorizontalAlignment horizontalAlignment, VerticalAlignment verticalAlignment) { return this; }
        @Override public int getWidth() { return 16; }
        @Override public int getHeight() { return 16; }
    }

    static final class DummyDrawable implements IDrawableWidget {
        @Override public IDrawableWidget setPosition(int xPos, int yPos) { return this; }
        @Override public IDrawableWidget setPosition(int areaX, int areaY, int areaWidth, int areaHeight, HorizontalAlignment horizontalAlignment, VerticalAlignment verticalAlignment) { return this; }
        @Override public int getWidth() { return 16; }
        @Override public int getHeight() { return 16; }
        @Override public IDrawableWidget setTooltip(FormattedText tooltip) { return this; }
        @Override public IDrawableWidget setTooltip(Collection<? extends FormattedText> tooltip) { return this; }
        @Override public IDrawableWidget setTooltip(TooltipComponent tooltip) { return this; }
        @Override public IDrawableWidget setTooltip(IRecipeWidgetTooltipCallback tooltipCallback) { return this; }
    }

    static final class EmptySlotsView implements IRecipeSlotsView {
        static final EmptySlotsView INSTANCE = new EmptySlotsView();
        @Override public List<mezz.jei.api.gui.ingredient.IRecipeSlotView> getSlotViews() { return List.of(); }
    }
}
