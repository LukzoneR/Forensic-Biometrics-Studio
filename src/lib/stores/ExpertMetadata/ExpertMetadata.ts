/* eslint-disable no-param-reassign */

import {
    CANVAS_ID,
    CanvasMetadata,
} from "@/components/pixi/canvas/hooks/useCanvasContext";
import {
    ExpertMetadataInput,
    ExpertMetadataValidationResult,
    TraceVerificationData,
    createVerificationHistoryEntry,
    sanitizeVerificationData,
    validateExpertMetadata,
} from "@/lib/expert-metadata";
import { _createExpertMetadataStore as createStore } from "./ExpertMetadata.store";

const useLeftStore = createStore(CANVAS_ID.LEFT);
const useRightStore = createStore(CANVAS_ID.RIGHT);

export interface SaveMetadataOptions {
    appendToHistory?: boolean;
    entryId?: string;
    recordedAt?: string;
}

class StoreClass {
    readonly id: CANVAS_ID;

    readonly use: typeof useLeftStore;

    constructor(id: CanvasMetadata["id"]) {
        this.id = id;
        this.use = id === CANVAS_ID.LEFT ? useLeftStore : useRightStore;
    }

    get state() {
        return this.use.getState();
    }

    readonly actions = {
        saveMetadata: (
            input: ExpertMetadataInput,
            options?: SaveMetadataOptions
        ): ExpertMetadataValidationResult => {
            const validation = validateExpertMetadata(input);
            if (!validation.valid) {
                return validation;
            }

            const shouldAppendToHistory = options?.appendToHistory ?? true;
            const historyEntry = shouldAppendToHistory
                ? createVerificationHistoryEntry(validation.data, {
                      id: options?.entryId,
                      recordedAt: options?.recordedAt,
                  })
                : null;

            this.state.set(draft => {
                draft.expertMetadata = validation.data;
                if (historyEntry !== null) {
                    draft.verificationHistory.push(historyEntry);
                }
                draft.metadataHash = crypto.randomUUID();
            });

            return validation;
        },

        removeHistoryEntry: (entryId: string) => {
            this.state.set(draft => {
                draft.verificationHistory = draft.verificationHistory.filter(
                    entry => entry.id !== entryId
                );
                draft.metadataHash = crypto.randomUUID();
            });
        },

        clearHistory: () => {
            this.state.set(draft => {
                draft.verificationHistory = [];
                draft.metadataHash = crypto.randomUUID();
            });
        },

        loadVerificationData: (
            data: Partial<TraceVerificationData> | null | undefined
        ): TraceVerificationData => {
            const sanitized = sanitizeVerificationData(data);

            this.state.set(draft => {
                draft.expertMetadata = sanitized.expertMetadata;
                draft.verificationHistory = sanitized.verificationHistory;
                draft.metadataHash = crypto.randomUUID();
            });

            return sanitized;
        },

        getVerificationData: (): TraceVerificationData => ({
            expertMetadata: this.state.expertMetadata
                ? { ...this.state.expertMetadata }
                : null,
            verificationHistory: this.state.verificationHistory.map(entry => ({
                ...entry,
            })),
        }),

        reset: () => {
            this.state.reset();
        },
    };
}

const LeftStore = new StoreClass(CANVAS_ID.LEFT);
const RightStore = new StoreClass(CANVAS_ID.RIGHT);

export const Store = (id: CanvasMetadata["id"]) => {
    switch (id) {
        case CANVAS_ID.LEFT:
            return LeftStore;
        case CANVAS_ID.RIGHT:
            return RightStore;
        default:
            throw new Error(id satisfies never);
    }
};

export { Store as ExpertMetadataStore };
export { StoreClass as ExpertMetadataStoreClass };
