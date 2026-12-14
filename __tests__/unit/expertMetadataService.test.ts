import "jest";
import {
    appendVerificationEntry,
    clearVerificationHistory,
    createDefaultExpertMetadata,
    createVerificationHistoryEntry,
    isValidIsoDate,
    normalizeConfidenceLevel,
    removeVerificationEntry,
    validateExpertMetadata,
} from "../../src/lib/expert-metadata/expertMetadataService";

describe("expertMetadataService", () => {
    it("validates valid expert metadata input", () => {
        const result = validateExpertMetadata({
            expertIdentifier: "EXP-101",
            analysisDate: "2026-12-14",
            confidenceLevel: 4,
            note: "Clear bifurcation pattern.",
        });

        expect(result.isValid).toBe(true);
        expect(result.errors).toEqual({});
    });

    it("rejects missing identifier, invalid date, and out-of-range confidence", () => {
        const result = validateExpertMetadata({
            expertIdentifier: "   ",
            analysisDate: "2026-02-30",
            confidenceLevel: 6,
            note: "",
        });

        expect(result.isValid).toBe(false);
        expect(result.errors.expertIdentifier).toBeDefined();
        expect(result.errors.analysisDate).toBeDefined();
        expect(result.errors.confidenceLevel).toBeDefined();
    });

    it("validates ISO dates accurately including calendar boundaries", () => {
        expect(isValidIsoDate("2024-02-29")).toBe(true);
        expect(isValidIsoDate("2025-02-29")).toBe(false);
        expect(isValidIsoDate("14-12-2026")).toBe(false);
    });

    it("normalizes confidence levels into [1, 5]", () => {
        expect(normalizeConfidenceLevel(0)).toBe(1);
        expect(normalizeConfidenceLevel(10)).toBe(5);
        expect(normalizeConfidenceLevel("4")).toBe(4);
        expect(normalizeConfidenceLevel("not-a-number")).toBe(3);
    });

    it("manages verification history immutably", () => {
        const initial = createDefaultExpertMetadata();
        const entry1 = createVerificationHistoryEntry(
            {
                expertIdentifier: "EXP-1",
                analysisDate: "2026-12-10",
                confidenceLevel: 3,
                note: "First pass",
            },
            "2026-12-10T10:00:00.000Z"
        );
        const entry2 = createVerificationHistoryEntry(
            {
                expertIdentifier: "EXP-2",
                analysisDate: "2026-12-14",
                confidenceLevel: 5,
                note: "Second pass",
            },
            "2026-12-14T15:00:00.000Z"
        );

        const withOne = appendVerificationEntry(initial, entry1);
        const withTwo = appendVerificationEntry(withOne, entry2);
        expect(withTwo.verificationHistory.map(e => e.id)).toEqual([
            entry2.id,
            entry1.id,
        ]);

        const afterRemove = removeVerificationEntry(withTwo, entry2.id);
        expect(afterRemove.verificationHistory.map(e => e.id)).toEqual([
            entry1.id,
        ]);

        const cleared = clearVerificationHistory(afterRemove);
        expect(cleared.verificationHistory).toEqual([]);
    });
});
