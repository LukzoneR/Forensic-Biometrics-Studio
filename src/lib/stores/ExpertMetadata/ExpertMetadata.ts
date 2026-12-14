/* eslint-disable no-param-reassign */

import {
    CANVAS_ID,
    CanvasMetadata,
} from "@/components/pixi/canvas/hooks/useCanvasContext";
import {
    ExpertMetadata,
    ExpertMetadataFields,
    VerificationHistoryEntry,
} from "@/lib/ansi-nist-itl/InterpolMinutiaeTypes";
import { _createExpertMetadataStore as createStore } from "./ExpertMetadata.store";
import {
    createEmptyExpertMetadata,
    createVerificationHistoryEntry,
    ExpertMetadataValidationErrors,
    ExpertMetadataValidationResult,
    hasMeaningfulExpertMetadata,
    sanitizeExpertMetadata,
    validateExpertMetadata,
} from "./expertMetadataValidation";

export type RecordVerificationResult =
    | {
          ok: true;
          entry: VerificationHistoryEntry;
      }
    | {
          ok: false;
          errors: ExpertMetadataValidationErrors;
      };

const useLeftStore = createStore(CANVAS_ID.LEFT);
const useRightStore = createStore(CANVAS_ID.RIGHT);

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
        metadata: {
            updateFields: (partial: Partial<ExpertMetadataFields>) => {
                this.state.set(draft => {
                    if (partial.expertId !== undefined) {
                        draft.metadata.expertId = partial.expertId;
                        delete draft.validationErrors.expertId;
                    }
                    if (partial.analysisDate !== undefined) {
                        draft.metadata.analysisDate = partial.analysisDate;
                        delete draft.validationErrors.analysisDate;
                    }
                    if (partial.confidenceLevel !== undefined) {
                        draft.metadata.confidenceLevel =
                            partial.confidenceLevel;
                        delete draft.validationErrors.confidenceLevel;
                    }
                    if (partial.note !== undefined) {
                        draft.metadata.note = partial.note;
                        delete draft.validationErrors.note;
                    }
                    draft.isDirty = true;
                    draft.hasUserEdits = true;
                });
            },

            validate: (): ExpertMetadataValidationResult => {
                const current = this.state.metadata;
                const result = validateExpertMetadata({
                    expertId: current.expertId,
                    analysisDate: current.analysisDate,
                    confidenceLevel: current.confidenceLevel,
                    note: current.note,
                });

                this.state.set(draft => {
                    draft.validationErrors = result.errors;
                });

                return result;
            },

            saveAndRecordVerification: (
                overrideFields?: Partial<ExpertMetadataFields>
            ): RecordVerificationResult => {
                const current = this.state.metadata;
                const candidate: ExpertMetadataFields = {
                    expertId: overrideFields?.expertId ?? current.expertId,
                    analysisDate:
                        overrideFields?.analysisDate ?? current.analysisDate,
                    confidenceLevel:
                        overrideFields?.confidenceLevel ??
                        current.confidenceLevel,
                    note: overrideFields?.note ?? current.note,
                };

                const validation = validateExpertMetadata(candidate);
                if (!validation.isValid) {
                    this.state.set(draft => {
                        draft.validationErrors = validation.errors;
                    });
                    return {
                        ok: false,
                        errors: validation.errors,
                    };
                }

                const entry = createVerificationHistoryEntry(candidate);
                const timestamp = entry.recordedAt;

                this.state.set(draft => {
                    draft.metadata.expertId = entry.expertId;
                    draft.metadata.analysisDate = entry.analysisDate;
                    draft.metadata.confidenceLevel = entry.confidenceLevel;
                    draft.metadata.note = entry.note;
                    draft.metadata.verificationHistory.push(entry);
                    draft.validationErrors = {};
                    draft.isDirty = false;
                    draft.hasUserEdits = true;
                    draft.lastUpdatedAt = timestamp;
                });

                return {
                    ok: true,
                    entry,
                };
            },

            setMetadata: (rawMetadata: Partial<ExpertMetadata>) => {
                const sanitized = sanitizeExpertMetadata(rawMetadata);
                this.state.set(draft => {
                    draft.metadata = sanitized;
                    draft.validationErrors = {};
                    draft.isDirty = false;
                    draft.hasUserEdits = hasMeaningfulExpertMetadata(sanitized);
                    draft.lastUpdatedAt = new Date().toISOString();
                });
            },

            removeHistoryEntry: (entryId: string) => {
                this.state.set(draft => {
                    draft.metadata.verificationHistory =
                        draft.metadata.verificationHistory.filter(
                            entry => entry.id !== entryId
                        );
                    draft.isDirty = true;
                    draft.hasUserEdits = true;
                });
            },

            clearHistory: () => {
                this.state.set(draft => {
                    draft.metadata.verificationHistory = [];
                    draft.isDirty = true;
                    draft.hasUserEdits = true;
                });
            },

            reset: () => {
                this.state.set(draft => {
                    draft.metadata = createEmptyExpertMetadata();
                    draft.validationErrors = {};
                    draft.isDirty = false;
                    draft.hasUserEdits = false;
                    draft.lastUpdatedAt = null;
                });
            },

            getForExport: (): ExpertMetadata | undefined => {
                const { metadata, hasUserEdits } = this.state;
                if (!hasUserEdits && !hasMeaningfulExpertMetadata(metadata)) {
                    return undefined;
                }
                return sanitizeExpertMetadata(metadata);
            },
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
