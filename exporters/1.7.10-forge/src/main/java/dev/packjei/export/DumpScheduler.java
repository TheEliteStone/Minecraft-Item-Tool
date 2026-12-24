package dev.packjei.export;

import cpw.mods.fml.common.eventhandler.SubscribeEvent;
import cpw.mods.fml.common.gameevent.TickEvent;
import net.minecraft.client.Minecraft;

import java.io.File;

public class DumpScheduler {
    private int ticks;
    private boolean dumped;

    @SubscribeEvent
    public void onTick(TickEvent.ClientTickEvent event) {
        if (event.phase != TickEvent.Phase.END || dumped) return;
        Minecraft mc = Minecraft.getMinecraft();
        if (mc.theWorld == null || mc.thePlayer == null) return;
        File flag = new File(mc.mcDataDir, "packjei-dump.flag");
        if (!flag.exists()) return;
        ticks++;
        if (ticks < 80) return;
        dumped = true;
        try {
            DumpWriter.dump(mc);
            flag.delete();
        } catch (Exception e) {
            e.printStackTrace();
        }
    }
}
