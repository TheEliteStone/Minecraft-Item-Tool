package dev.packjei.export;

import net.minecraftforge.api.distmarker.Dist;
import net.minecraftforge.common.MinecraftForge;
import net.minecraftforge.fml.common.Mod;
import net.minecraftforge.fml.loading.FMLEnvironment;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

@Mod(PackJeiExportMod.MOD_ID)
public class PackJeiExportMod {
    public static final String MOD_ID = "packjei_export";
    public static final Logger LOGGER = LoggerFactory.getLogger(MOD_ID);

    public PackJeiExportMod() {
        if (FMLEnvironment.dist == Dist.CLIENT) {
            MinecraftForge.EVENT_BUS.register(DumpScheduler.class);
        }
        LOGGER.info("PackJEI export loaded");
    }
}
