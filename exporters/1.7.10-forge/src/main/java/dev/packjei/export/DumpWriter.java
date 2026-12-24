package dev.packjei.export;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import net.minecraft.client.Minecraft;
import net.minecraft.item.Item;
import net.minecraft.item.ItemStack;
import net.minecraft.item.crafting.CraftingManager;
import net.minecraft.item.crafting.FurnaceRecipes;
import net.minecraft.item.crafting.IRecipe;

import java.io.BufferedWriter;
import java.io.File;
import java.io.FileWriter;
import java.nio.charset.Charset;
import java.nio.file.Files;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

public final class DumpWriter {
    private static final Gson GSON = new GsonBuilder().disableHtmlEscaping().create();

    private DumpWriter() {}

    public static void dump(Minecraft mc) throws Exception {
        File root = new File(mc.mcDataDir, "packjei-dump");
        File icons = new File(root, "icons");
        icons.mkdirs();

        List<JsonObject> items = new ArrayList<JsonObject>();
        for (Object raw : Item.itemRegistry) {
            if (!(raw instanceof Item)) continue;
            Item item = (Item) raw;
            List<ItemStack> stacks = new ArrayList<ItemStack>();
            item.getSubItems(item, item.getCreativeTab(), stacks);
            if (stacks.isEmpty()) stacks.add(new ItemStack(item));
            for (ItemStack stack : stacks) {
                if (stack == null) continue;
                String id = itemId(stack);
                JsonObject json = new JsonObject();
                json.addProperty("id", id);
                json.addProperty("name", stack.getDisplayName());
                json.addProperty("mod", id.contains(":") ? id.split(":")[0] : "minecraft");
                json.add("tooltip", new JsonArray());
                json.add("tags", new JsonArray());
                json.addProperty("kind", "item");
                items.add(json);
            }
        }
        dumpFluids(items, icons);
        Files.write(new File(root, "items.json").toPath(), GSON.toJson(items).getBytes(Charset.forName("UTF-8")));

        int recipeCount = 0;
        BufferedWriter writer = new BufferedWriter(new FileWriter(new File(root, "recipes.jsonl")));
        for (Object raw : CraftingManager.getInstance().getRecipeList()) {
            if (!(raw instanceof IRecipe)) continue;
            IRecipe recipe = (IRecipe) raw;
            ItemStack output = recipe.getRecipeOutput();
            if (output == null) continue;
            JsonObject json = recipeJson("crafting/" + recipeCount, "minecraft:crafting", "Crafting", new JsonArray(), ingredient(itemId(output), output.stackSize));
            writer.write(GSON.toJson(json));
            writer.newLine();
            recipeCount++;
        }
        Map<?, ?> smelting = FurnaceRecipes.smelting().getSmeltingList();
        for (Map.Entry<?, ?> entry : smelting.entrySet()) {
            if (!(entry.getKey() instanceof ItemStack) || !(entry.getValue() instanceof ItemStack)) continue;
            ItemStack input = (ItemStack) entry.getKey();
            ItemStack output = (ItemStack) entry.getValue();
            JsonArray inputs = new JsonArray();
            inputs.add(ingredient(itemId(input), input.stackSize));
            JsonObject json = recipeJson("smelting/" + recipeCount, "minecraft:smelting", "Smelting", inputs, ingredient(itemId(output), output.stackSize));
            writer.write(GSON.toJson(json));
            writer.newLine();
            recipeCount++;
        }
        recipeCount = dumpNei(writer, recipeCount);
        writer.close();

        JsonObject manifest = new JsonObject();
        manifest.addProperty("packName", mc.mcDataDir.getName());
        manifest.addProperty("minecraftVersion", "1.7.10");
        manifest.addProperty("loader", "forge");
        manifest.addProperty("itemCount", items.size());
        manifest.addProperty("recipeCount", recipeCount);
        manifest.addProperty("dumpedAt", Long.toString(System.currentTimeMillis()));
        Files.write(new File(root, "manifest.json").toPath(), GSON.toJson(manifest).getBytes(Charset.forName("UTF-8")));
    }

    private static JsonObject recipeJson(String id, String category, String categoryName, JsonArray inputs, JsonObject output) {
        JsonObject json = new JsonObject();
        json.addProperty("id", id);
        json.addProperty("category", category);
        json.addProperty("categoryName", categoryName);
        json.add("inputs", inputs);
        JsonArray outputs = new JsonArray();
        outputs.add(output);
        json.add("outputs", outputs);
        json.add("catalysts", new JsonArray());
        json.add("slots", new JsonArray());
        json.add("extras", new JsonObject());
        return json;
    }

    private static int dumpNei(BufferedWriter writer, int recipeCount) {
        try {
            Class<?> gui = Class.forName("codechicken.nei.recipe.GuiCraftingRecipe");
            Field field = gui.getField("craftinghandlers");
            List<?> handlers = (List<?>) field.get(null);
            for (Object handler : handlers) {
                String categoryName = String.valueOf(handler.getClass().getMethod("getRecipeName").invoke(handler));
                String categoryId = "nei:" + handler.getClass().getName();
                Method numRecipes = handler.getClass().getMethod("numRecipes");
                Method getResult = handler.getClass().getMethod("getResultStack", int.class);
                Method getIngredients = handler.getClass().getMethod("getIngredientStacks", int.class);
                Method getOtherStacks = null;
                try {
                    getOtherStacks = handler.getClass().getMethod("getOtherStacks", int.class);
                } catch (Throwable ignored) {
                }
                int width = 166;
                int height = 65;
                try {
                    Object background = handler.getClass().getMethod("getBackground").invoke(handler);
                    if (background != null) {
                        try {
                            width = background.getClass().getField("width").getInt(background);
                            height = background.getClass().getField("height").getInt(background);
                        } catch (Throwable ignored) {
                        }
                    }
                } catch (Throwable ignored) {
                }
                int num = (Integer) numRecipes.invoke(handler);
                for (int i = 0; i < num; i++) {
                    Object result = getResult.invoke(handler, i);
                    ItemStack output = positionedStack(result);
                    if (output == null) continue;
                    JsonArray inputs = new JsonArray();
                    JsonArray slots = new JsonArray();
                    Object rawInputs = getIngredients.invoke(handler, i);
                    if (rawInputs instanceof List) {
                        for (Object raw : (List<?>) rawInputs) {
                            ItemStack input = positionedStack(raw);
                            if (input == null) continue;
                            JsonObject ingredient = ingredient(itemId(input), input.stackSize);
                            inputs.add(ingredient);
                            slots.add(slotJson("input", raw, ingredient));
                        }
                    }
                    JsonObject outputIngredient = ingredient(itemId(output), output.stackSize);
                    slots.add(slotJson("output", result, outputIngredient));
                    JsonArray catalysts = new JsonArray();
                    if (getOtherStacks != null) {
                        Object rawOthers = getOtherStacks.invoke(handler, i);
                        if (rawOthers instanceof List) {
                            for (Object raw : (List<?>) rawOthers) {
                                ItemStack other = positionedStack(raw);
                                if (other == null) continue;
                                JsonObject ingredient = ingredient(itemId(other), other.stackSize);
                                ingredient.addProperty("notConsumed", true);
                                catalysts.add(ingredient);
                                JsonObject slot = slotJson("catalyst", raw, ingredient);
                                slot.addProperty("notConsumed", true);
                                slots.add(slot);
                            }
                        }
                    }
                    JsonObject json = recipeJson("nei/" + recipeCount, categoryId, categoryName, inputs, outputIngredient);
                    json.add("catalysts", catalysts);
                    json.add("slots", slots);
                    JsonObject extras = RecipeInfoExtractor.extract(handler);
                    json.add("extras", extras);
                    JsonObject layout = new JsonObject();
                    layout.addProperty("width", width);
                    layout.addProperty("height", height);
                    json.add("layout", layout);
                    JsonArray info = new JsonArray();
                    for (String line : RecipeInfoExtractor.infoLines(extras)) info.add(new com.google.gson.JsonPrimitive(line));
                    json.add("info", info);
                    writer.write(GSON.toJson(json));
                    writer.newLine();
                    recipeCount++;
                }
            }
        } catch (Throwable ignored) {
            // NEI is optional at compile time; skip if the runtime API is unavailable.
        }
        return recipeCount;
    }

    private static ItemStack positionedStack(Object raw) {
        if (raw == null) return null;
        try {
            Field item = raw.getClass().getField("item");
            Object value = item.get(raw);
            return value instanceof ItemStack ? (ItemStack) value : null;
        } catch (Throwable ignored) {
            return raw instanceof ItemStack ? (ItemStack) raw : null;
        }
    }

    private static JsonObject slotJson(String role, Object raw, JsonObject ingredient) {
        JsonObject slot = new JsonObject();
        slot.addProperty("role", role);
        int x = 0;
        int y = 0;
        try {
            x = raw.getClass().getField("relx").getInt(raw);
            y = raw.getClass().getField("rely").getInt(raw);
        } catch (Throwable ignored) {
        }
        slot.addProperty("x", x);
        slot.addProperty("y", y);
        slot.addProperty("width", 16);
        slot.addProperty("height", 16);
        slot.add("ingredient", ingredient);
        return slot;
    }

    private static void dumpFluids(List<JsonObject> items, File icons) {
        try {
            Class<?> registry = Class.forName("net.minecraftforge.fluids.FluidRegistry");
            Object fluids = registry.getMethod("getRegisteredFluids").invoke(null);
            if (!(fluids instanceof java.util.Map)) return;
            for (Object value : ((java.util.Map<?, ?>) fluids).values()) {
                if (value == null) continue;
                String name = String.valueOf(value.getClass().getMethod("getName").invoke(value));
                String id = "fluid:" + name;
                JsonObject json = new JsonObject();
                json.addProperty("id", id);
                Object localized = value.getClass().getMethod("getLocalizedName").invoke(value);
                json.addProperty("name", localized == null ? name : String.valueOf(localized));
                json.addProperty("mod", name.contains(":") ? name.split(":")[0] : "minecraft");
                json.add("tooltip", new JsonArray());
                json.add("tags", new JsonArray());
                json.addProperty("kind", "fluid");
                items.add(json);
                writeFluidIcon(value, new File(icons, id.replaceAll("[^a-zA-Z0-9._-]+", "_") + ".png"));
            }
        } catch (Throwable ignored) {
        }
    }

    private static void writeFluidIcon(Object fluid, File path) {
        try {
            int color = 0xFF3F76E4;
            try {
                Object tint = fluid.getClass().getMethod("getColor").invoke(fluid);
                if (tint instanceof Integer) color = ((Integer) tint) | 0xFF000000;
            } catch (Throwable ignored) {
            }
            java.awt.image.BufferedImage image = new java.awt.image.BufferedImage(16, 16, java.awt.image.BufferedImage.TYPE_INT_ARGB);
            for (int y = 0; y < 16; y++) {
                for (int x = 0; x < 16; x++) image.setRGB(x, y, color);
            }
            javax.imageio.ImageIO.write(image, "png", path);
        } catch (Throwable ignored) {
        }
    }

    static String itemId(ItemStack stack) {
        Object name = Item.itemRegistry.getNameForObject(stack.getItem());
        String id = name == null ? "unknown" : name.toString();
        if (stack.getItemDamage() != 0) id = id + ":" + stack.getItemDamage();
        if (stack.hasTagCompound()) id = id + "#" + Integer.toHexString(stack.getTagCompound().hashCode());
        return id;
    }

    static JsonObject ingredient(String id, int count) {
        JsonObject json = new JsonObject();
        json.addProperty("id", id);
        json.addProperty("count", count);
        return json;
    }
}
