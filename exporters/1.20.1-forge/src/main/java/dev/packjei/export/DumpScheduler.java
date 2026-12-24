package dev.packjei.export;

import net.minecraft.client.Minecraft;
import net.minecraftforge.client.event.ClientPlayerNetworkEvent;
import net.minecraftforge.event.TickEvent;
import net.minecraftforge.eventbus.api.SubscribeEvent;

import java.nio.file.Files;
import java.nio.file.Path;

public final class DumpScheduler {
    private static int ticks;
    private static boolean dumped;

    private DumpScheduler() {}

    @SubscribeEvent
    public static void onLogin(ClientPlayerNetworkEvent.LoggingIn event) {
        ticks = 0;
        dumped = false;
    }

    @SubscribeEvent
    public static void onTick(TickEvent.ClientTickEvent event) {
        if (event.phase != TickEvent.Phase.END || dumped || PackJeiExportPlugin.runtime == null) {
            return;
        }
        Minecraft minecraft = Minecraft.getInstance();
        if (minecraft.level == null || minecraft.player == null) {
            return;
        }
        Path flag = minecraft.gameDirectory.toPath().resolve("packjei-dump.flag");
        if (!Files.exists(flag)) {
            return;
        }
        ticks++;
        if (ticks < 80) {
            return;
        }
        dumped = true;
        try {
            DumpWriter.dump(minecraft, PackJeiExportPlugin.runtime);
            Files.deleteIfExists(flag);
        } catch (Exception e) {
            PackJeiExportMod.LOGGER.error("PackJEI dump failed", e);
        }
    }
}
