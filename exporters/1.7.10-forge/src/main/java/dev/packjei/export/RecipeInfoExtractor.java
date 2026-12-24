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
        if (recipe == null) return extras;
        putNumber(extras, "duration", firstNumber(recipe, "duration", "getDuration", "recipeTime", "mDuration"));
        putNumber(extras, "eu", firstNumber(recipe, "eut", "EUt", "eu", "getEUt", "mEUt"));
        putNumber(extras, "energy", firstNumber(recipe, "energy", "getEnergy", "rf"));
        putNumber(extras, "temperature", firstNumber(recipe, "temperature", "mTemperature"));
        putNumber(extras, "circuit", firstNumber(recipe, "circuit", "programmedCircuit"));
        if (extras.has("duration") && extras.has("eu")) {
            extras.addProperty("totalEu", extras.get("duration").getAsLong() * extras.get("eu").getAsLong());
        }
        if (extras.has("eu")) extras.addProperty("voltageTier", voltageTier(extras.get("eu").getAsLong()));
        return extras;
    }

    public static List<String> infoLines(JsonObject extras) {
        List<String> lines = new ArrayList<String>();
        if (extras.has("voltageTier")) lines.add(extras.get("voltageTier").getAsString());
        if (extras.has("eu")) lines.add(extras.get("eu").getAsLong() + " EU/t");
        if (extras.has("totalEu")) lines.add("Total: " + extras.get("totalEu").getAsLong() + " EU");
        if (extras.has("duration")) {
            long ticks = extras.get("duration").getAsLong();
            lines.add("Duration: " + ticks + " t (" + String.format(Locale.ROOT, "%.1f", ticks / 20.0) + " s)");
        }
        if (extras.has("temperature")) lines.add("Coil: " + extras.get("temperature").getAsLong() + " K");
        if (extras.has("circuit")) lines.add("Circuit: " + extras.get("circuit").getAsLong());
        return lines;
    }

    private static void putNumber(JsonObject extras, String key, Number value) {
        if (value != null) extras.addProperty(key, value);
    }

    private static Number firstNumber(Object target, String... names) {
        for (String name : names) {
            Object value = invoke(target, name);
            if (value == null) value = field(target, name);
            if (value instanceof Number) return (Number) value;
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

    static String voltageTier(long eu) {
        long[] limits = {8, 32, 128, 512, 2048, 8192, 32768, 131072, 524288, 2097152};
        String[] names = {"ULV", "LV", "MV", "HV", "EV", "IV", "LuV", "ZPM", "UV", "UHV"};
        for (int i = 0; i < limits.length; i++) {
            if (eu <= limits[i]) return names[i];
        }
        return "MAX";
    }
}
