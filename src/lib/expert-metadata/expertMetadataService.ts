import {
    ConfidenceLevel,
    ExpertMetadata,
    ExpertMetadataInput,
    ExpertMetadataValidationErrors,
    ExpertMetadataValidationResult,
    VerificationHistoryEntry,
} from "@/lib/types/types";

export const MIN_CONFIDENCE_LEVEL: ConfidenceLevel = 1;
export const MAX_CONFIDENCE_LEVEL: ConfidenceLevel = 5;
export const DEFAULT_CONFIDENCE_LEVEL: ConfidenceLevel = 3;
export const CONFIDENCE_LEVELS: readonly ConfidenceLevel[] = [1, 2, 3, 4, 5];

export const MAX_EXPERT_IDENTIFIER_LENGTH = 120;
export const MAX_NOTE_LENGTH = 2000;

const ISO_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

export function getTodayIsoDate(): string {
    return new Date().toISOString().split("T")[0] ?? "";
}

export function createDefaultExpertMetadata(): ExpertMetadata {
    return {
        expertIdentifier: "",
        analysisDate: getTodayIsoDate(),
        confidenceLevel: DEFAULT_CONFIDENCE_LEVEL,
        note: "",
        verificationHistory: [],
    };
}

export function isValidConfidenceLevel(
    value: unknown
): value is ConfidenceLevel {
    return (
        typeof value === "number" &&
        Number.isInteger(value) &&
        value >= MIN_CONFIDENCE_LEVEL &&
        value <= MAX_CONFIDENCE_LEVEL
    );
}

export function normalizeConfidenceLevel(value: unknown): ConfidenceLevel {
    const parsed = typeof value === "string" ? Number(value) : value;
    if (typeof parsed !== "number" || !Number.isFinite(parsed)) {
        return DEFAULT_CONFIDENCE_LEVEL;
    }

    const rounded = Math.round(parsed);
    if (rounded < MIN_CONFIDENCE_LEVEL) return MIN_CONFIDENCE_LEVEL;
    if (rounded > MAX_CONFIDENCE_LEVEL) return MAX_CONFIDENCE_LEVEL;
    return rounded as ConfidenceLevel;
}

export function isValidIsoDate(dateStr: string): boolean {
    const match = ISO_DATE_REGEX.exec(dateStr.trim());
    if (!match) return false;

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);

    const date = new Date(Date.UTC(year, month - 1, day));
    return (
        date.getUTCFullYear() === year &&
        date.getUTCMonth() === month - 1 &&
        date.getUTCDate() === day
    );
}

export function validateExpertMetadata(
    input: ExpertMetadataInput
): ExpertMetadataValidationResult {
    const errors: ExpertMetadataValidationErrors = {};

    const trimmedIdentifier = input.expertIdentifier.trim();
    if (trimmedIdentifier.length === 0) {
        errors.expertIdentifier = "Expert identifier is required";
    } else if (trimmedIdentifier.length > MAX_EXPERT_IDENTIFIER_LENGTH) {
        errors.expertIdentifier = "Expert identifier is too long";
    }

    const trimmedDate = input.analysisDate.trim();
    if (trimmedDate.length === 0) {
        errors.analysisDate = "Analysis date is required";
    } else if (!isValidIsoDate(trimmedDate)) {
        errors.analysisDate = "Analysis date must be in YYYY-MM-DD format";
    }

    if (!isValidConfidenceLevel(input.confidenceLevel)) {
        errors.confidenceLevel = "Confidence level must be between 1 and 5";
    }

    if (input.note.length > MAX_NOTE_LENGTH) {
        errors.note = "Note is too long";
    }

    return {
        isValid: Object.keys(errors).length === 0,
        errors,
    };
}

export function sanitizeExpertMetadataInput(
    input: ExpertMetadataInput
): Omit<ExpertMetadata, "verificationHistory"> {
    return {
        expertIdentifier: input.expertIdentifier.trim(),
        analysisDate: input.analysisDate.trim(),
        confidenceLevel: normalizeConfidenceLevel(input.confidenceLevel),
        note: input.note.trim(),
    };
}

export function createVerificationHistoryEntry(
    input: ExpertMetadataInput,
    recordedAt: string = new Date().toISOString()
): VerificationHistoryEntry {
    const sanitized = sanitizeExpertMetadataInput(input);
    return {
        id:
            typeof crypto !== "undefined" &&
            typeof crypto.randomUUID === "function"
                ? crypto.randomUUID()
                : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
        expertIdentifier: sanitized.expertIdentifier,
        analysisDate: sanitized.analysisDate,
        confidenceLevel: sanitized.confidenceLevel,
        note: sanitized.note,
        recordedAt,
    };
}

export function appendVerificationEntry(
    metadata: ExpertMetadata,
    entry: VerificationHistoryEntry
): ExpertMetadata {
    return {
        ...metadata,
        verificationHistory: [entry, ...metadata.verificationHistory],
    };
}

export function removeVerificationEntry(
    metadata: ExpertMetadata,
    entryId: string
): ExpertMetadata {
    return {
        ...metadata,
        verificationHistory: metadata.verificationHistory.filter(
            entry => entry.id !== entryId
        ),
    };
}

export function clearVerificationHistory(
    metadata: ExpertMetadata
): ExpertMetadata {
    return {
        ...metadata,
        verificationHistory: [],
    };
}

export function hasExpertMetadataContent(metadata: ExpertMetadata): boolean {
    return (
        metadata.expertIdentifier.trim().length > 0 ||
        metadata.note.trim().length > 0 ||
        metadata.verificationHistory.length > 0
    );
}
