import { devtools } from "zustand/middleware";
import { createWithEqualityFn } from "zustand/traditional";
import { CanvasMetadata } from "@/components/pixi/canvas/hooks/useCanvasContext";
import { ExpertMetadata } from "@/lib/ansi-nist-itl/InterpolMinutiaeTypes";
import { Immer, produceCallback } from "../immer.helpers";
import {
    createEmptyExpertMetadata,
    ExpertMetadataValidationErrors,
} from "./expertMetadataValidation";

type State = {
    metadata: ExpertMetadata;
    validationErrors: ExpertMetadataValidationErrors;
    isDirty: boolean;
    hasUserEdits: boolean;
    lastUpdatedAt: string | null;
};

const createInitialState = (): State => ({
    metadata: createEmptyExpertMetadata(),
    validationErrors: {},
    isDirty: false,
    hasUserEdits: false,
    lastUpdatedAt: null,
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
