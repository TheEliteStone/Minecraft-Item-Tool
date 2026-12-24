package dev.packjei.export;

import net.neoforged.api.distmarker.Dist;
import net.neoforged.bus.api.IEventBus;
import net.neoforged.fml.common.Mod;
import net.neoforged.neoforge.common.NeoForge;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

@Mod(value = PackJeiExportMod.MOD_ID, dist = Dist.CLIENT)
public class PackJeiExportMod {
    public static final String MOD_ID = "packjei_export";
    public static final Logger LOGGER = LoggerFactory.getLogger(MOD_ID);

    public PackJeiExportMod(IEventBus modBus) {
        NeoForge.EVENT_BUS.register(DumpScheduler.class);
        LOGGER.info("PackJEI export loaded");
    }
}
