package dev.packjei.export;

import com.google.gson.JsonObject;

import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

public final class RecipeInfoExtractor {
    private RecipeInfoExtractor() {}

    public static JsonObject extract(Object recipe) {
        JsonObject extras = new JsonObject();
        Object value = unwrap(recipe);
        if (value == null) return extras;
        putNumber(extras, "duration", firstNumber(value, "duration", "getDuration", "getProcessingDuration", "cookingTime", "cookTime", "time"));
        putNumber(extras, "eu", firstNumber(value, "eut", "EUt", "eu", "getEUt", "getEu", "euPerTick"));
        putNumber(extras, "energy", firstNumber(value, "energy", "getEnergy", "rf", "power"));
        putNumber(extras, "experience", firstNumber(value, "experience", "getExperience"));
        putNumber(extras, "rpm", firstNumber(value, "rpm", "getRpm"));
        putNumber(extras, "stress", firstNumber(value, "stress", "getStress"));
        putNumber(extras, "loops", firstNumber(value, "loops", "getLoops"));
        putNumber(extras, "temperature", firstNumber(value, "temperature", "getTemperature", "coilTemperature", "blastFurnaceTemperature"));
        putNumber(extras, "circuit", firstNumber(value, "circuit", "programmedCircuit", "getCircuit"));
        String heat = firstString(value, "heatRequirement", "getRequiredHeat", "requiredHeat", "heat");
        if (heat != null) extras.addProperty("heat", prettyHeat(heat));
        String cleanroom = firstString(value, "cleanroom", "getCleanroom", "cleanroomCondition");
        if (cleanroom != null) extras.addProperty("cleanroom", cleanroom);
        String dimension = firstString(value, "dimension", "getDimension");
        if (dimension != null) extras.addProperty("dimension", dimension);
        String conditions = firstString(value, "conditions", "recipeConditions", "getConditions");
        if (conditions != null) extras.addProperty("conditions", conditions);
        if (extras.has("duration") && extras.has("eu")) {
            extras.addProperty("totalEu", extras.get("duration").getAsLong() * extras.get("eu").getAsLong());
        }
        if (extras.has("eu")) {
            extras.addProperty("voltageTier", voltageTier(extras.get("eu").getAsLong()));
        }
        captureSteps(value, extras);
        return extras;
    }

    public static List<String> infoLines(JsonObject extras) {
        List<String> lines = new ArrayList<>();
        if (extras.has("voltageTier")) lines.add(extras.get("voltageTier").getAsString());
        if (extras.has("eu")) lines.add(extras.get("eu").getAsLong() + " EU/t");
        if (extras.has("totalEu")) lines.add("Total: " + extras.get("totalEu").getAsLong() + " EU");
        if (extras.has("duration")) {
            long ticks = extras.get("duration").getAsLong();
            lines.add("Duration: " + ticks + " t (" + String.format(Locale.ROOT, "%.1f", ticks / 20.0) + " s)");
        }
        if (extras.has("heat")) lines.add("Heat: " + extras.get("heat").getAsString());
        if (extras.has("temperature")) lines.add("Coil: " + extras.get("temperature").getAsLong() + " K");
        if (extras.has("rpm")) lines.add(extras.get("rpm").getAsLong() + " RPM");
        if (extras.has("loops")) lines.add("Loops: " + extras.get("loops").getAsLong());
        if (extras.has("circuit")) lines.add("Circuit: " + extras.get("circuit").getAsLong());
        if (extras.has("cleanroom")) lines.add("Cleanroom: " + extras.get("cleanroom").getAsString());
        if (extras.has("dimension")) lines.add("Dimension: " + extras.get("dimension").getAsString());
        if (extras.has("conditions")) lines.add(extras.get("conditions").getAsString());
        return lines;
    }

    private static Object unwrap(Object recipe) {
        if (recipe == null) return null;
        Object value = invoke(recipe, "value");
        if (value != null) return value;
        Object inner = invoke(recipe, "getRecipe");
        return inner != null ? inner : recipe;
    }

    private static void captureSteps(Object recipe, JsonObject extras) {
        Object sequence = firstPresent(recipe, "sequence", "getSequence", "steps");
        if (sequence instanceof Iterable<?> iterable) {
            int steps = 0;
            for (Object ignored : iterable) steps++;
            if (steps > 0) extras.addProperty("sequencedSteps", steps);
        }
    }

    private static void putNumber(JsonObject extras, String key, Number value) {
        if (value != null) extras.addProperty(key, value);
    }

    private static Number firstNumber(Object target, String... names) {
        Object value = firstPresent(target, names);
        if (value instanceof Number number) return number;
        if (value instanceof Boolean) return null;
        if (value != null) {
            try {
                return Double.parseDouble(String.valueOf(value));
            } catch (NumberFormatException ignored) {
            }
        }
        return null;
    }

    private static String firstString(Object target, String... names) {
        Object value = firstPresent(target, names);
        if (value == null) return null;
        String text = String.valueOf(value);
        return text.isBlank() || "null".equals(text) ? null : text;
    }

    private static Object firstPresent(Object target, String... names) {
        for (String name : names) {
            Object value = invoke(target, name);
            if (value != null) return value;
            value = field(target, name);
            if (value != null) return value;
        }
        Object data = field(target, "data");
        if (data != null && data != target) {
            for (String name : names) {
                Object value = invoke(data, name);
                if (value != null) return value;
                value = field(data, name);
                if (value != null) return value;
            }
        }
        return null;
    }

    private static Object invoke(Object target, String name) {
        Class<?> type = target.getClass();
        while (type != null) {
            try {
                Method method = type.getDeclaredMethod(name);
                method.setAccessible(true);
                return method.invoke(target);
            } catch (Throwable ignored) {
            }
            type = type.getSuperclass();
        }
        return null;
    }

    private static Object field(Object target, String name) {
        Class<?> type = target.getClass();
        while (type != null) {
            try {
                Field field = type.getDeclaredField(name);
                field.setAccessible(true);
                return field.get(target);
            } catch (Throwable ignored) {
            }
            type = type.getSuperclass();
        }
        return null;
    }

    private static String prettyHeat(String heat) {
        String lower = heat.toLowerCase(Locale.ROOT);
        if (lower.contains("super")) return "Superheated";
        if (lower.contains("heat") || lower.contains("heated")) return "Heated";
        return heat;
    }

    static String voltageTier(long eu) {
        long[] limits = {8, 32, 128, 512, 2048, 8192, 32768, 131072, 524288, 2097152, 8388608, 33554432, 134217728, 536870912};
        String[] names = {"ULV", "LV", "MV", "HV", "EV", "IV", "LuV", "ZPM", "UV", "UHV", "UEV", "UIV", "UXV", "OpV"};
        for (int i = 0; i < limits.length; i++) {
            if (eu <= limits[i]) return names[i];
        }
        return "MAX";
    }
}
