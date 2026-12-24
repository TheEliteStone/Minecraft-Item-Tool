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
}
