package dev.packjei.export;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import mezz.jei.api.gui.drawable.IDrawable;
import mezz.jei.api.gui.ingredient.IRecipeSlotsView;
import mezz.jei.api.gui.placement.IPlaceable;
import mezz.jei.api.gui.widgets.IRecipeExtrasBuilder;
import mezz.jei.api.gui.widgets.IScrollBoxWidget;
import mezz.jei.api.gui.widgets.IScrollGridWidget;
import mezz.jei.api.gui.widgets.ITextWidget;
import mezz.jei.api.recipe.IFocusGroup;
import mezz.jei.api.recipe.category.IRecipeCategory;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.Font;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.network.chat.Component;
import net.minecraft.network.chat.FormattedText;
import net.minecraft.util.FormattedCharSequence;

import java.util.ArrayList;
import java.util.List;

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
        try {
            IDrawable background = category.getBackground();
            if (background != null) {
                width = Math.max(width, background.getWidth());
                height = Math.max(height, background.getHeight());
            }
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
        extras.info.forEach(line -> info.add(line));
        CapturingGuiGraphics graphics = CapturingGuiGraphics.tryCreate(minecraft);
        if (graphics != null) {
            try {
                @SuppressWarnings("unchecked")
                IRecipeCategory<Object> typed = (IRecipeCategory<Object>) category;
                typed.draw(recipe, EmptySlotsView.INSTANCE, graphics, 0, 0);
            } catch (Throwable ignored) {
            }
            graphics.texts.forEach(texts::add);
            graphics.lines.forEach(line -> info.add(line));
        }
        layout.add("texts", texts);
        return layout;
    }

    static final class CollectingExtras implements IRecipeExtrasBuilder {
        final List<JsonObject> texts = new ArrayList<>();
        final List<String> info = new ArrayList<>();

        @Override public mezz.jei.api.gui.ingredient.IRecipeSlotDrawablesView getRecipeSlots() {
            return List::of;
        }
        @Override public void addDrawable(IDrawable drawable, int xPos, int yPos) {}
        @Override public IPlaceable<?> addDrawable(IDrawable drawable) { return new DummyPlaceable(); }
        @Override public void addWidget(mezz.jei.api.gui.widgets.IRecipeWidget widget) {}
        @Override public void addSlottedWidget(mezz.jei.api.gui.widgets.ISlottedRecipeWidget widget, List<mezz.jei.api.gui.ingredient.IRecipeSlotDrawable> slots) {}
        @Override public void addInputHandler(mezz.jei.api.gui.inputs.IJeiInputHandler inputHandler) {}
        @Override public void addGuiEventListener(mezz.jei.api.gui.inputs.IJeiGuiEventListener guiEventListener) {}
        @Override public IScrollBoxWidget addScrollBoxWidget(int width, int height, int xPos, int yPos) { return null; }
        @Override public IScrollGridWidget addScrollGridWidget(List<mezz.jei.api.gui.ingredient.IRecipeSlotDrawable> slots, int columns, int visibleRows) { return null; }
        @Override public IPlaceable<?> addRecipeArrow() { return new DummyPlaceable(); }
        @Override public IPlaceable<?> addRecipePlusSign() { return new DummyPlaceable(); }
        @Override public IPlaceable<?> addAnimatedRecipeArrow(int ticksPerCycle) { return new DummyPlaceable(); }
        @Override public IPlaceable<?> addAnimatedRecipeFlame(int cookTime) {
            info.add("Cook time: " + cookTime + " t");
            return new DummyPlaceable();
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
        int x;
        int y;
        final int width;
        final int height;
        int color = 0xFF000000;

        CapturingText(List<FormattedText> text, int width, int height) {
            this.joined = text.stream().map(FormattedText::getString).reduce((a, b) -> a + " " + b).orElse("");
            this.width = width;
            this.height = height;
        }

        @Override public ITextWidget setPosition(int xPos, int yPos) {
            this.x = xPos;
            this.y = yPos;
            if (owner != null) {
                owner.addProperty("x", xPos);
                owner.addProperty("y", yPos);
            }
            return this;
        }
        @Override public ITextWidget setPosition(int areaX, int areaY, int areaWidth, int areaHeight, mezz.jei.api.gui.placement.HorizontalAlignment horizontalAlignment, mezz.jei.api.gui.placement.VerticalAlignment verticalAlignment) {
            return setPosition(areaX, areaY);
        }
        @Override public int getWidth() { return width; }
        @Override public int getHeight() { return height; }
        @Override public ITextWidget setFont(Font font) { return this; }
        @Override public ITextWidget setColor(int color) {
            this.color = color;
            if (owner != null) owner.addProperty("color", color);
            return this;
        }
        @Override public ITextWidget setLineSpacing(int spacing) { return this; }
        @Override public ITextWidget setShadow(boolean shadow) { return this; }
        @Override public ITextWidget setTextAlignment(mezz.jei.api.gui.placement.HorizontalAlignment horizontalAlignment) { return this; }
        @Override public ITextWidget setTextAlignment(mezz.jei.api.gui.placement.VerticalAlignment verticalAlignment) { return this; }
    }

    static final class DummyPlaceable implements IPlaceable<DummyPlaceable> {
        @Override public DummyPlaceable setPosition(int xPos, int yPos) { return this; }
        @Override public DummyPlaceable setPosition(int areaX, int areaY, int areaWidth, int areaHeight, mezz.jei.api.gui.placement.HorizontalAlignment horizontalAlignment, mezz.jei.api.gui.placement.VerticalAlignment verticalAlignment) { return this; }
        @Override public int getWidth() { return 16; }
        @Override public int getHeight() { return 16; }
    }

    static final class EmptySlotsView implements IRecipeSlotsView {
        static final EmptySlotsView INSTANCE = new EmptySlotsView();
        @Override public List<mezz.jei.api.gui.ingredient.IRecipeSlotView> getSlotViews() { return List.of(); }
    }

    static final class CapturingGuiGraphics extends GuiGraphics {
        final List<JsonObject> texts = new ArrayList<>();
        final List<String> lines = new ArrayList<>();

        private CapturingGuiGraphics(Minecraft minecraft) {
            super(minecraft, minecraft.renderBuffers().bufferSource());
        }

        static CapturingGuiGraphics tryCreate(Minecraft minecraft) {
            try {
                return new CapturingGuiGraphics(minecraft);
            } catch (Throwable t) {
                return null;
            }
        }

        private void record(int x, int y, String text, int color) {
            if (text == null || text.isBlank()) return;
            JsonObject json = new JsonObject();
            json.addProperty("x", x);
            json.addProperty("y", y);
            json.addProperty("text", text);
            json.addProperty("color", color);
            texts.add(json);
            if (!lines.contains(text)) lines.add(text);
        }

        @Override
        public int drawString(Font font, String text, int x, int y, int color) {
            record(x, y, text, color);
            return font.width(text == null ? "" : text);
        }

        @Override
        public int drawString(Font font, Component text, int x, int y, int color) {
            record(x, y, text == null ? "" : text.getString(), color);
            return font.width(text);
        }

        @Override
        public int drawString(Font font, FormattedCharSequence text, int x, int y, int color) {
            return super.drawString(font, text, x, y, color);
        }

        @Override
        public void drawCenteredString(Font font, String text, int x, int y, int color) {
            record(x, y, text, color);
        }

        @Override
        public void drawCenteredString(Font font, Component text, int x, int y, int color) {
            record(x, y, text == null ? "" : text.getString(), color);
        }
    }
}
