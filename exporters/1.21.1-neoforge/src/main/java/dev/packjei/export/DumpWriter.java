package dev.packjei.export;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import mezz.jei.api.ingredients.IIngredientSupplier;
import mezz.jei.api.ingredients.ITypedIngredient;
import mezz.jei.api.recipe.IRecipeManager;
import mezz.jei.api.recipe.RecipeIngredientRole;
import mezz.jei.api.recipe.category.IRecipeCategory;
import mezz.jei.api.runtime.IJeiRuntime;
import net.minecraft.client.Minecraft;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.network.chat.Component;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.TooltipFlag;
import net.minecraft.world.level.material.Fluid;
import net.neoforged.neoforge.fluids.FluidStack;

import java.io.BufferedWriter;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

public final class DumpWriter {
    private static final Gson GSON = new GsonBuilder().disableHtmlEscaping().create();

    private DumpWriter() {}

    public static void dump(Minecraft minecraft, IJeiRuntime runtime) throws Exception {
        Path root = minecraft.gameDirectory.toPath().resolve("packjei-dump");
        Path icons = root.resolve("icons");
        Files.createDirectories(icons);

        List<JsonObject> items = new ArrayList<>();
        Set<String> seen = new LinkedHashSet<>();
        for (ItemStack stack : runtime.getIngredientManager().getAllItemStacks()) {
            if (stack.isEmpty()) continue;
            String id = itemId(stack);
            if (!seen.add(id)) continue;
            items.add(itemJson(minecraft, stack, id));
            IconRenderer.writeItem(minecraft, stack, icons.resolve(safe(id) + ".png"));
        }
        for (Fluid fluid : BuiltInRegistries.FLUID) {
            FluidStack stack = new FluidStack(fluid, 1000);
            if (stack.isEmpty()) continue;
            String id = "fluid:" + BuiltInRegistries.FLUID.getKey(fluid);
            if (!seen.add(id)) continue;
            JsonObject json = new JsonObject();
            json.addProperty("id", id);
            json.addProperty("name", stack.getHoverName().getString());
            json.addProperty("mod", BuiltInRegistries.FLUID.getKey(fluid).getNamespace());
            json.add("tooltip", new JsonArray());
            json.add("tags", new JsonArray());
            json.addProperty("kind", "fluid");
            items.add(json);
        }

        Files.writeString(root.resolve("items.json"), GSON.toJson(items), StandardCharsets.UTF_8);

        IRecipeManager recipes = runtime.getRecipeManager();
        int recipeCount = 0;
        try (BufferedWriter writer = Files.newBufferedWriter(root.resolve("recipes.jsonl"), StandardCharsets.UTF_8)) {
            for (IRecipeCategory<?> category : recipes.createRecipeCategoryLookup().includeHidden().get().toList()) {
                recipeCount += dumpCategory(writer, recipes, category);
            }
        }

        JsonObject manifest = new JsonObject();
        manifest.addProperty("packName", minecraft.gameDirectory.getName());
        manifest.addProperty("minecraftVersion", "1.21.1");
        manifest.addProperty("loader", "neoforge");
        manifest.addProperty("itemCount", items.size());
        manifest.addProperty("recipeCount", recipeCount);
        manifest.addProperty("dumpedAt", Instant.now().toString());
        Files.writeString(root.resolve("manifest.json"), GSON.toJson(manifest), StandardCharsets.UTF_8);
        PackJeiExportMod.LOGGER.info("PackJEI dump wrote {} items and {} recipes", items.size(), recipeCount);
    }

    private static <T> int dumpCategory(BufferedWriter writer, IRecipeManager manager, IRecipeCategory<T> category) throws Exception {
        int count = 0;
        List<T> list = manager.createRecipeLookup(category.getRecipeType()).includeHidden().get().toList();
        String categoryId = category.getRecipeType().getUid().toString();
        String categoryName = category.getTitle().getString();
        List<String> catalysts = manager.createRecipeCatalystLookup(category.getRecipeType()).includeHidden().getItemStack()
            .map(DumpWriter::itemId)
            .toList();
        for (T recipe : list) {
            try {
                IIngredientSupplier supplier = manager.getRecipeIngredients(category, recipe);
                JsonObject json = new JsonObject();
                json.addProperty("id", categoryId + "/" + count);
                json.addProperty("category", categoryId);
                json.addProperty("categoryName", categoryName);
                JsonArray inputs = ingredients(supplier.getIngredients(RecipeIngredientRole.INPUT));
                JsonArray outputs = ingredients(supplier.getIngredients(RecipeIngredientRole.OUTPUT));
                JsonArray catalystJson = catalystArray(catalysts);
                for (var typed : supplier.getIngredients(RecipeIngredientRole.CATALYST)) {
                    JsonObject ingredient = typedIngredient(typed);
                    if (ingredient != null) catalystJson.add(ingredient);
                }
                json.add("inputs", inputs);
                json.add("outputs", outputs);
                json.add("catalysts", catalystJson);
                json.add("slots", slots(inputs, outputs));
                json.add("extras", new JsonObject());
                writer.write(GSON.toJson(json));
                writer.newLine();
                count++;
            } catch (Throwable t) {
                PackJeiExportMod.LOGGER.debug("Skipped recipe in {}", categoryId, t);
            }
        }
        return count;
    }

    private static JsonArray ingredients(List<ITypedIngredient<?>> typed) {
        JsonArray array = new JsonArray();
        for (ITypedIngredient<?> ingredient : typed) {
            JsonObject json = typedIngredient(ingredient);
            if (json != null) array.add(json);
        }
        return array;
    }

    private static JsonObject typedIngredient(ITypedIngredient<?> typed) {
        if (typed.getItemStack().isPresent()) {
            ItemStack stack = typed.getItemStack().get();
            if (stack.isEmpty()) return null;
            return ingredient(itemId(stack), stack.getCount());
        }
        Object value = typed.getIngredient();
        if (value instanceof FluidStack fluid && !fluid.isEmpty()) {
            return ingredient("fluid:" + BuiltInRegistries.FLUID.getKey(fluid.getFluid()), fluid.getAmount());
        }
        return null;
    }

    private static JsonArray slots(JsonArray inputs, JsonArray outputs) {
        JsonArray slots = new JsonArray();
        for (int i = 0; i < inputs.size(); i++) {
            JsonObject slot = new JsonObject();
            slot.addProperty("role", "input");
            slot.addProperty("x", i % 3);
            slot.addProperty("y", i / 3);
            slot.add("ingredient", inputs.get(i));
            slots.add(slot);
        }
        for (int i = 0; i < outputs.size(); i++) {
            JsonObject slot = new JsonObject();
            slot.addProperty("role", "output");
            slot.addProperty("x", 4);
            slot.addProperty("y", i);
            slot.add("ingredient", outputs.get(i));
            slots.add(slot);
        }
        return slots;
    }

    private static JsonObject itemJson(Minecraft minecraft, ItemStack stack, String id) {
        JsonObject json = new JsonObject();
        json.addProperty("id", id);
        json.addProperty("name", stack.getHoverName().getString());
        json.addProperty("mod", BuiltInRegistries.ITEM.getKey(stack.getItem()).getNamespace());
        JsonArray tooltip = new JsonArray();
        try {
            for (Component line : stack.getTooltipLines(Item.TooltipContext.of(minecraft.level), minecraft.player, TooltipFlag.NORMAL)) {
                tooltip.add(line.getString());
            }
        } catch (Throwable ignored) {
            tooltip.add(id);
        }
        json.add("tooltip", tooltip);
        JsonArray tags = new JsonArray();
        stack.getTags().forEach(tag -> tags.add(tag.location().toString()));
        json.add("tags", tags);
        json.addProperty("kind", "item");
        return json;
    }

    static String itemId(ItemStack stack) {
        String id = BuiltInRegistries.ITEM.getKey(stack.getItem()).toString();
        if (!stack.getComponentsPatch().isEmpty()) {
            id = id + "#" + Integer.toHexString(stack.getComponentsPatch().hashCode());
        }
        return id;
    }

    static JsonObject ingredient(String id, int count) {
        JsonObject json = new JsonObject();
        json.addProperty("id", id);
        json.addProperty("count", count);
        return json;
    }

    static JsonArray catalystArray(List<String> catalysts) {
        JsonArray array = new JsonArray();
        for (String id : catalysts) {
            array.add(ingredient(id, 1));
        }
        return array;
    }

    static String safe(String id) {
        return id.replaceAll("[^a-zA-Z0-9._-]+", "_");
    }
}
