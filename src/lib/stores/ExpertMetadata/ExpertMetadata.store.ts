import { devtools } from "zustand/middleware";
import { CanvasMetadata } from "@/components/pixi/canvas/hooks/useCanvasContext";
import { createWithEqualityFn } from "zustand/traditional";
import {
    ExpertMetadata,
    VerificationHistoryEntry,
} from "@/lib/expert-metadata";
import { Immer, produceCallback } from "../immer.helpers";

type State = {
    expertMetadata: ExpertMetadata | null;
    verificationHistory: VerificationHistoryEntry[];
    metadataHash: string;
};

const createInitialState = (): State => ({
    expertMetadata: null,
    verificationHistory: [],
    metadataHash: crypto.randomUUID(),
});

const createStore = (id: CanvasMetadata["id"]) =>
    createWithEqualityFn<Immer<State>>()(
        devtools(
            set => ({
                ...createInitialState(),
                set: callback => set(produceCallback(callback)),
                reset: () => set(createInitialState()),
            }),
            { name: `expert-metadata-${id}` }
        )
    );

export {
    createStore as _createExpertMetadataStore,
    type State as ExpertMetadataState,
};
