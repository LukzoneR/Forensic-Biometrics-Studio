import "jest";
import { CANVAS_ID } from "../../src/components/pixi/canvas/hooks/useCanvasContext";
import {
    EXPERT_METADATA_ERROR,
    ExpertMetadataStore,
    isValidAnalysisDate,
    isValidConfidenceLevel,
    MAX_EXPERT_ID_LENGTH,
    MAX_NOTE_LENGTH,
    normalizeConfidenceLevel,
    validateExpertMetadata,
} from "../../src/lib/stores/ExpertMetadata";
import { ConfidenceLevel } from "../../src/lib/ansi-nist-itl/InterpolMinutiaeTypes";

const MOCK_ANALYSIS_DATE = "2026-12-14";

describe("expertMetadataValidation", () => {
    it("validates confidence levels strictly in the 1-5 integer range", () => {
        expect(isValidConfidenceLevel(1)).toBe(true);
        expect(isValidConfidenceLevel(5)).toBe(true);
        expect(isValidConfidenceLevel(0)).toBe(false);
        expect(isValidConfidenceLevel(6)).toBe(false);
        expect(isValidConfidenceLevel(3.5)).toBe(false);
        expect(isValidConfidenceLevel("3")).toBe(false);
    });

    it("normalizes out-of-range or non-numeric confidence levels safely", () => {
        expect(normalizeConfidenceLevel(0)).toBe(1);
        expect(normalizeConfidenceLevel(9)).toBe(5);
        expect(normalizeConfidenceLevel("4")).toBe(4);
        expect(normalizeConfidenceLevel("invalid", 2)).toBe(2);
    });

    it("validates real calendar YYYY-MM-DD analysis dates", () => {
        expect(isValidAnalysisDate(MOCK_ANALYSIS_DATE)).toBe(true);
        expect(isValidAnalysisDate("2024-02-29")).toBe(true);
        expect(isValidAnalysisDate("2026-02-30")).toBe(false);
        expect(isValidAnalysisDate("14-12-2026")).toBe(false);
        expect(isValidAnalysisDate("")).toBe(false);
    });

    it("returns structured validation errors for invalid expert metadata fields", () => {
        const result = validateExpertMetadata({
            expertId: "   ",
            analysisDate: "2026-02-30",
            confidenceLevel: 7 as ConfidenceLevel,
            note: "a".repeat(MAX_NOTE_LENGTH + 1),
        });

        expect(result.isValid).toBe(false);
        expect(result.errors).toEqual({
            expertId: EXPERT_METADATA_ERROR.EXPERT_ID_REQUIRED,
            analysisDate: EXPERT_METADATA_ERROR.ANALYSIS_DATE_INVALID,
            confidenceLevel: EXPERT_METADATA_ERROR.CONFIDENCE_LEVEL_INVALID,
            note: EXPERT_METADATA_ERROR.NOTE_TOO_LONG,
        });

        const tooLongIdResult = validateExpertMetadata({
            expertId: "x".repeat(MAX_EXPERT_ID_LENGTH + 1),
            analysisDate: MOCK_ANALYSIS_DATE,
            confidenceLevel: 4,
            note: "ok",
        });

        expect(tooLongIdResult.isValid).toBe(false);
        expect(tooLongIdResult.errors.expertId).toBe(
            EXPERT_METADATA_ERROR.EXPERT_ID_TOO_LONG
        );
    });
});

describe("ExpertMetadataStore", () => {
    beforeEach(() => {
        ExpertMetadataStore(CANVAS_ID.LEFT).actions.metadata.reset();
        ExpertMetadataStore(CANVAS_ID.RIGHT).actions.metadata.reset();
    });

    it("isolates expert metadata state per canvas", () => {
        ExpertMetadataStore(CANVAS_ID.LEFT).actions.metadata.updateFields({
            expertId: "Expert Left",
            confidenceLevel: 5,
        });

        expect(
            ExpertMetadataStore(CANVAS_ID.LEFT).state.metadata.expertId
        ).toBe("Expert Left");
        expect(
            ExpertMetadataStore(CANVAS_ID.RIGHT).state.metadata.expertId
        ).toBe("");
    });

    it("rejects recording verification when validation fails and stores field errors", () => {
        const store = ExpertMetadataStore(CANVAS_ID.LEFT);
        store.actions.metadata.updateFields({
            expertId: "",
            analysisDate: "",
        });

        const result = store.actions.metadata.saveAndRecordVerification();

        expect(result.ok).toBe(false);
        if (!result.ok) {
            expect(result.errors.expertId).toBe(
                EXPERT_METADATA_ERROR.EXPERT_ID_REQUIRED
            );
            expect(result.errors.analysisDate).toBe(
                EXPERT_METADATA_ERROR.ANALYSIS_DATE_REQUIRED
            );
        }
        expect(store.state.metadata.verificationHistory).toHaveLength(0);
    });

    it("records verification history entries and supports entry deletion and export", () => {
        const store = ExpertMetadataStore(CANVAS_ID.LEFT);
        expect(store.actions.metadata.getForExport()).toBeUndefined();

        store.actions.metadata.updateFields({
            expertId: "  Dr. Jan Kowalski  ",
            analysisDate: MOCK_ANALYSIS_DATE,
            confidenceLevel: 4,
            note: "  Matched 12 minutiae points.  ",
        });

        const recordResult = store.actions.metadata.saveAndRecordVerification();

        expect(recordResult.ok).toBe(true);
        expect(store.state.isDirty).toBe(false);
        expect(store.state.metadata.expertId).toBe("Dr. Jan Kowalski");
        expect(store.state.metadata.note).toBe("Matched 12 minutiae points.");
        expect(store.state.metadata.verificationHistory).toHaveLength(1);

        const exported = store.actions.metadata.getForExport();
        expect(exported).toBeDefined();
        expect(exported?.verificationHistory).toHaveLength(1);

        const entryId = store.state.metadata.verificationHistory[0]?.id ?? "";
        store.actions.metadata.removeHistoryEntry(entryId);
        expect(store.state.metadata.verificationHistory).toHaveLength(0);
    });
});
