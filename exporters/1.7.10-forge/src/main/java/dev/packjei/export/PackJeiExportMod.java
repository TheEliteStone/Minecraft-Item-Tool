package dev.packjei.export;

import cpw.mods.fml.common.Mod;
import cpw.mods.fml.common.event.FMLInitializationEvent;
import cpw.mods.fml.common.FMLCommonHandler;
import net.minecraftforge.common.MinecraftForge;

@Mod(modid = PackJeiExportMod.MODID, name = "PackJEI Export", version = "0.1.0")
public class PackJeiExportMod {
    public static final String MODID = "packjei_export";

    @Mod.EventHandler
    public void init(FMLInitializationEvent event) {
        DumpScheduler scheduler = new DumpScheduler();
        FMLCommonHandler.instance().bus().register(scheduler);
        MinecraftForge.EVENT_BUS.register(scheduler);
    }
}
