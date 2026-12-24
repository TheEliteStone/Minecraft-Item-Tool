package dev.packjei.export;

import com.mojang.blaze3d.pipeline.TextureTarget;
import com.mojang.blaze3d.platform.Lighting;
import com.mojang.blaze3d.platform.NativeImage;
import com.mojang.blaze3d.systems.RenderSystem;
import com.mojang.blaze3d.vertex.PoseStack;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.level.material.Fluid;
import net.neoforged.neoforge.client.extensions.common.IClientFluidTypeExtensions;

import java.nio.file.Path;

public final class IconRenderer {
    private IconRenderer() {}

    public static void writeItem(Minecraft minecraft, ItemStack stack, Path path) {
        try {
            TextureTarget target = new TextureTarget(16, 16, true, Minecraft.ON_OSX);
            target.setClearColor(0, 0, 0, 0);
            target.clear(Minecraft.ON_OSX);
            target.bindWrite(true);
            RenderSystem.viewport(0, 0, 16, 16);
            PoseStack pose = new PoseStack();
            pose.translate(0, 0, 100);
            MultiBufferSource.BufferSource buffers = minecraft.renderBuffers().bufferSource();
            Lighting.setupFor3DItems();
            GuiGraphics graphics = new GuiGraphics(minecraft, buffers);
            graphics.renderItem(stack, 0, 0);
            graphics.flush();
            NativeImage image = new NativeImage(16, 16, false);
            RenderSystem.bindTexture(target.getColorTextureId());
            image.downloadTexture(0, false);
            image.flipY();
            image.writeToFile(path);
            image.close();
            target.destroyBuffers();
            minecraft.getMainRenderTarget().bindWrite(true);
        } catch (Throwable t) {
            PackJeiExportMod.LOGGER.debug("Icon render failed for {}", stack, t);
        }
    }

    public static void writeFluid(Minecraft minecraft, Fluid fluid, Path path) {
        try {
            int color = 0xFF3F76E4;
            try {
                color = IClientFluidTypeExtensions.of(fluid).getTintColor() | 0xFF000000;
            } catch (Throwable ignored) {
            }
            NativeImage image = new NativeImage(16, 16, false);
            int r = (color >> 16) & 0xFF;
            int g = (color >> 8) & 0xFF;
            int b = color & 0xFF;
            for (int y = 0; y < 16; y++) {
                for (int x = 0; x < 16; x++) {
                    int shade = ((x + y) % 4 == 0) ? 18 : 0;
                    int pixel = 0xFF000000 | (Math.min(255, r + shade) << 16) | (Math.min(255, g + shade) << 8) | Math.min(255, b + shade);
                    image.setPixelRGBA(x, y, toAbgr(pixel));
                }
            }
            image.writeToFile(path);
            image.close();
        } catch (Throwable t) {
            PackJeiExportMod.LOGGER.debug("Fluid icon render failed for {}", fluid, t);
        }
    }

    private static int toAbgr(int argb) {
        int a = (argb >> 24) & 0xFF;
        int r = (argb >> 16) & 0xFF;
        int g = (argb >> 8) & 0xFF;
        int b = argb & 0xFF;
        return (a << 24) | (b << 16) | (g << 8) | r;
    }
}
