import type { DisplayObjectEvents, utils } from "pixi.js";
import type { FitEvent } from "@/components/pixi/canvas/utils/fit-viewport";

declare global {
    namespace GlobalMixins {
        interface Sprite {
            path?: string | null;
            hash?: string;
        }
    }
}

declare module "pixi-viewport" {
    interface Viewport {
        emit(event: "moved", eventData: FitEvent): boolean;
        emit<T extends utils.EventEmitter.EventNames<DisplayObjectEvents>>(
            event: T,
            ...args: utils.EventEmitter.EventArgs<DisplayObjectEvents, T>
        ): boolean;
    }
}
