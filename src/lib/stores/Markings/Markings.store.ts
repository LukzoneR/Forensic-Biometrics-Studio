import { devtools } from "zustand/middleware";
import { CanvasMetadata } from "@/components/pixi/canvas/hooks/useCanvasContext";
import { createWithEqualityFn } from "zustand/traditional";
// eslint-disable-next-line import/no-cycle
import { MarkingClass } from "@/lib/markings/MarkingClass";
import { createDefaultExpertMetadata } from "@/lib/expert-metadata/expertMetadataService";
import {
    ExpertMetadata,
    VerificationHistoryEntry,
} from "@/lib/types/expertMetadata";
import { Immer, produceCallback } from "../immer.helpers";

export type Calibration = {
    pixelsPerUnit: number;
    unit: string;
};

type State = {
    markingsHash: string;
    markings: MarkingClass[];
    selectedMarkingLabel: MarkingClass["label"] | null;
    temporaryMarking: MarkingClass | null;
    calibration: Calibration;
    expertMetadata: ExpertMetadata;
    verificationHistory: VerificationHistoryEntry[];
    set: (callback: (state: State) => void) => void;
};

const createInitialState = (): State => ({
    markingsHash: crypto.randomUUID(),
    temporaryMarking: null,
    selectedMarkingLabel: null,
    markings: [],
    calibration: {
        pixelsPerUnit: 1,
        unit: "px",
    },
    expertMetadata: createDefaultExpertMetadata(),
    verificationHistory: [],
    set: () => {},
});

const createStore = (id: CanvasMetadata["id"]) =>
    createWithEqualityFn<Immer<State>>()(
        devtools(
            set => ({
                ...createInitialState(),
                set: callback => set(produceCallback(callback)),
                reset: () => set(createInitialState()),
            }),
            { name: id }
        )
    );

export { createStore as _createMarkingsStore, type State as MarkingsState };
