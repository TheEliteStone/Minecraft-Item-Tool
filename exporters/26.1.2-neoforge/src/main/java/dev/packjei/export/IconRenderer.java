package dev.packjei.export;

import net.minecraft.client.Minecraft;
import net.minecraft.world.item.ItemStack;

import java.nio.file.Path;

public final class IconRenderer {
    private IconRenderer() {}

    public static void writeItem(Minecraft minecraft, ItemStack stack, Path path) {
        // 26.1.2 replaced the old framebuffer item renderer. The desktop viewer
        // falls back to file-mode icons when a dump icon is missing.
    }
}
