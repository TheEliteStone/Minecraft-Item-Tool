package dev.packjei.export;

import net.minecraft.client.Minecraft;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.level.material.Fluid;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.nio.file.Path;

public final class IconRenderer {
    private IconRenderer() {}

    public static void writeItem(Minecraft minecraft, ItemStack stack, Path path) {
        // 26.1.2 replaced the old framebuffer item renderer. The desktop viewer
        // falls back to file-mode icons when a dump icon is missing.
    }

    public static void writeFluid(Minecraft minecraft, Fluid fluid, Path path) {
        try {
            int color = 0xFF3F76E4;
            try {
                Object extensions = Class.forName("net.neoforged.neoforge.client.extensions.common.IClientFluidTypeExtensions")
                    .getMethod("of", Fluid.class)
                    .invoke(null, fluid);
                Object tint = extensions.getClass().getMethod("getTintColor").invoke(extensions);
                if (tint instanceof Integer value) color = value | 0xFF000000;
            } catch (Throwable ignored) {
            }
            BufferedImage image = new BufferedImage(16, 16, BufferedImage.TYPE_INT_ARGB);
            int r = (color >> 16) & 0xFF;
            int g = (color >> 8) & 0xFF;
            int b = color & 0xFF;
            for (int y = 0; y < 16; y++) {
                for (int x = 0; x < 16; x++) {
                    int shade = ((x + y) % 4 == 0) ? 18 : 0;
                    int pixel = 0xFF000000 | (Math.min(255, r + shade) << 16) | (Math.min(255, g + shade) << 8) | Math.min(255, b + shade);
                    image.setRGB(x, y, pixel);
                }
            }
            ImageIO.write(image, "png", path.toFile());
        } catch (Throwable t) {
            PackJeiExportMod.LOGGER.debug("Fluid icon render failed for {}", fluid, t);
        }
    }
}
