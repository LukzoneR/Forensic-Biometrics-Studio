import "jest";
import {
    MAX_EXPERT_NAME_LENGTH,
    MAX_NOTE_LENGTH,
    normalizeConfidenceLevel,
    validateExpertMetadata,
} from "../../src/lib/expert-metadata/expertMetadataService";
import { MarkingsStore } from "../../src/lib/stores/Markings";
import { CANVAS_ID } from "../../src/components/pixi/canvas/hooks/useCanvasContext";

describe("expertMetadataService", () => {
    it("validates required expertName and valid date when recording verification", () => {
        const invalid = validateExpertMetadata(
            {
                expertName: "   ",
                analysisDate: "2026-02-31",
                confidenceLevel: 3,
                note: "",
            },
            { requireExpertName: true }
        );

        expect(invalid.isValid).toBe(false);
        expect(invalid.errors.expertName).toBe("EXPERT_NAME_REQUIRED");
        expect(invalid.errors.analysisDate).toBe("ANALYSIS_DATE_INVALID");
    });

    it("rejects out-of-range confidence levels and overly long strings", () => {
        const invalid = validateExpertMetadata({
            expertName: "a".repeat(MAX_EXPERT_NAME_LENGTH + 1),
            analysisDate: "2026-12-14",
            // @ts-expect-error testing runtime validation for out-of-range value
            confidenceLevel: 6,
            note: "n".repeat(MAX_NOTE_LENGTH + 1),
        });

        expect(invalid.isValid).toBe(false);
        expect(invalid.errors.expertName).toBe("EXPERT_NAME_TOO_LONG");
        expect(invalid.errors.confidenceLevel).toBe(
            "CONFIDENCE_LEVEL_OUT_OF_RANGE"
        );
        expect(invalid.errors.note).toBe("NOTE_TOO_LONG");
    });

    it("normalizes arbitrary values into valid 1-5 confidence levels", () => {
        expect(normalizeConfidenceLevel(0)).toBe(1);
        expect(normalizeConfidenceLevel(10)).toBe(5);
        expect(normalizeConfidenceLevel("4")).toBe(4);
        expect(normalizeConfidenceLevel("invalid", 2)).toBe(2);
    });
});

describe("MarkingsStore expertMetadata actions", () => {
    beforeEach(() => {
        MarkingsStore(CANVAS_ID.LEFT).actions.expertMetadata.reset();
    });

    it("updates metadata and records verification history entries", () => {
        const store = MarkingsStore(CANVAS_ID.LEFT);

        const updateResult = store.actions.expertMetadata.update({
            expertName: "EXP-101",
            analysisDate: "2026-12-14",
            confidenceLevel: 4,
            note: "12 matching minutiae",
        });

        expect(updateResult.isValid).toBe(true);
        expect(store.state.expertMetadata.expertName).toBe("EXP-101");
        expect(store.state.expertMetadata.confidenceLevel).toBe(4);

        const recordResult = store.actions.expertMetadata.recordVerification();
        expect(recordResult.validation.isValid).toBe(true);
        expect(recordResult.entry).not.toBeNull();
        expect(store.state.verificationHistory).toHaveLength(1);
        expect(store.state.verificationHistory[0]?.expertName).toBe("EXP-101");

        if (recordResult.entry) {
            store.actions.expertMetadata.removeHistoryEntry(
                recordResult.entry.id
            );
        }
        expect(store.state.verificationHistory).toHaveLength(0);
    });

    it("prevents recording verification when expertName is empty", () => {
        const store = MarkingsStore(CANVAS_ID.LEFT);

        const result = store.actions.expertMetadata.recordVerification();
        expect(result.validation.isValid).toBe(false);
        expect(result.validation.errors.expertName).toBe(
            "EXPERT_NAME_REQUIRED"
        );
        expect(result.entry).toBeNull();
        expect(store.state.verificationHistory).toHaveLength(0);
    });
});
