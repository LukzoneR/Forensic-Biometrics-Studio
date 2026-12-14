import {
    ConfidenceLevel,
    ExpertMetadata,
    ExpertMetadataFields,
    VerificationHistoryEntry,
} from "@/lib/ansi-nist-itl/InterpolMinutiaeTypes";

export const MIN_CONFIDENCE_LEVEL = 1;
export const MAX_CONFIDENCE_LEVEL = 5;
export const DEFAULT_CONFIDENCE_LEVEL: ConfidenceLevel = 3;
export const CONFIDENCE_LEVELS: readonly ConfidenceLevel[] = [1, 2, 3, 4, 5];

export const MAX_EXPERT_ID_LENGTH = 120;
export const MAX_NOTE_LENGTH = 2000;

export enum EXPERT_METADATA_ERROR {
    EXPERT_ID_REQUIRED = "EXPERT_ID_REQUIRED",
    EXPERT_ID_TOO_LONG = "EXPERT_ID_TOO_LONG",
    ANALYSIS_DATE_REQUIRED = "ANALYSIS_DATE_REQUIRED",
    ANALYSIS_DATE_INVALID = "ANALYSIS_DATE_INVALID",
    CONFIDENCE_LEVEL_INVALID = "CONFIDENCE_LEVEL_INVALID",
    NOTE_TOO_LONG = "NOTE_TOO_LONG",
}

export interface ExpertMetadataValidationErrors {
    expertId?: EXPERT_METADATA_ERROR;
    analysisDate?: EXPERT_METADATA_ERROR;
    confidenceLevel?: EXPERT_METADATA_ERROR;
    note?: EXPERT_METADATA_ERROR;
}

export interface ExpertMetadataValidationResult {
    isValid: boolean;
    errors: ExpertMetadataValidationErrors;
}

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export function getTodayIsoDate(date: Date = new Date()): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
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

export function normalizeConfidenceLevel(
    value: unknown,
    fallback: ConfidenceLevel = DEFAULT_CONFIDENCE_LEVEL
): ConfidenceLevel {
    const parsed =
        typeof value === "number"
            ? value
            : typeof value === "string" && value.trim() !== ""
              ? Number(value.trim())
              : Number.NaN;

    if (!Number.isFinite(parsed)) {
        return fallback;
    }

    const clamped = Math.min(
        MAX_CONFIDENCE_LEVEL,
        Math.max(MIN_CONFIDENCE_LEVEL, Math.round(parsed))
    );

    return clamped as ConfidenceLevel;
}

export function isValidAnalysisDate(value: string): boolean {
    const trimmed = value.trim();
    const match = ISO_DATE_PATTERN.exec(trimmed);
    if (!match) {
        return false;
    }

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);

    if (month < 1 || month > 12 || day < 1 || day > 31) {
        return false;
    }

    const parsed = new Date(Date.UTC(year, month - 1, day));
    return (
        parsed.getUTCFullYear() === year &&
        parsed.getUTCMonth() === month - 1 &&
        parsed.getUTCDate() === day
    );
}

export function createEmptyExpertMetadata(
    date: Date = new Date()
): ExpertMetadata {
    return {
        expertId: "",
        analysisDate: getTodayIsoDate(date),
        confidenceLevel: DEFAULT_CONFIDENCE_LEVEL,
        note: "",
        verificationHistory: [],
    };
}

export function validateExpertMetadata(
    fields: ExpertMetadataFields
): ExpertMetadataValidationResult {
    const errors: ExpertMetadataValidationErrors = {};
    const trimmedExpertId = fields.expertId.trim();
    const trimmedDate = fields.analysisDate.trim();

    if (trimmedExpertId.length === 0) {
        errors.expertId = EXPERT_METADATA_ERROR.EXPERT_ID_REQUIRED;
    } else if (trimmedExpertId.length > MAX_EXPERT_ID_LENGTH) {
        errors.expertId = EXPERT_METADATA_ERROR.EXPERT_ID_TOO_LONG;
    }

    if (trimmedDate.length === 0) {
        errors.analysisDate = EXPERT_METADATA_ERROR.ANALYSIS_DATE_REQUIRED;
    } else if (!isValidAnalysisDate(trimmedDate)) {
        errors.analysisDate = EXPERT_METADATA_ERROR.ANALYSIS_DATE_INVALID;
    }

    if (!isValidConfidenceLevel(fields.confidenceLevel)) {
        errors.confidenceLevel = EXPERT_METADATA_ERROR.CONFIDENCE_LEVEL_INVALID;
    }

    if (fields.note.length > MAX_NOTE_LENGTH) {
        errors.note = EXPERT_METADATA_ERROR.NOTE_TOO_LONG;
    }

    return {
        isValid: Object.keys(errors).length === 0,
        errors,
    };
}

export function hasMeaningfulExpertMetadata(metadata: ExpertMetadata): boolean {
    return (
        metadata.expertId.trim().length > 0 ||
        metadata.note.trim().length > 0 ||
        metadata.verificationHistory.length > 0
    );
}

export function createVerificationHistoryEntry(
    fields: ExpertMetadataFields,
    options?: { id?: string; recordedAt?: string }
): VerificationHistoryEntry {
    return {
        id: options?.id ?? crypto.randomUUID(),
        expertId: fields.expertId.trim(),
        analysisDate: fields.analysisDate.trim(),
        confidenceLevel: normalizeConfidenceLevel(fields.confidenceLevel),
        note: fields.note.trim(),
        recordedAt: options?.recordedAt ?? new Date().toISOString(),
    };
}

export function sanitizeVerificationHistoryEntry(
    raw: Partial<VerificationHistoryEntry>
): VerificationHistoryEntry {
    const rawId = typeof raw.id === "string" ? raw.id.trim() : "";
    const rawDate =
        typeof raw.analysisDate === "string" ? raw.analysisDate.trim() : "";
    const rawRecordedAt =
        typeof raw.recordedAt === "string" ? raw.recordedAt.trim() : "";

    return {
        id: rawId.length > 0 ? rawId : crypto.randomUUID(),
        expertId:
            typeof raw.expertId === "string"
                ? raw.expertId.trim().slice(0, MAX_EXPERT_ID_LENGTH)
                : "",
        analysisDate: rawDate,
        confidenceLevel: normalizeConfidenceLevel(raw.confidenceLevel),
        note:
            typeof raw.note === "string"
                ? raw.note.slice(0, MAX_NOTE_LENGTH)
                : "",
        recordedAt:
            rawRecordedAt.length > 0 ? rawRecordedAt : new Date().toISOString(),
    };
}

export function sanitizeExpertMetadata(
    raw: Partial<ExpertMetadata>
): ExpertMetadata {
    const rawDate =
        typeof raw.analysisDate === "string" ? raw.analysisDate.trim() : "";
    const rawHistory = Array.isArray(raw.verificationHistory)
        ? raw.verificationHistory.map(entry =>
              sanitizeVerificationHistoryEntry(entry)
          )
        : [];

    return {
        expertId:
            typeof raw.expertId === "string"
                ? raw.expertId.trim().slice(0, MAX_EXPERT_ID_LENGTH)
                : "",
        analysisDate: rawDate,
        confidenceLevel: normalizeConfidenceLevel(raw.confidenceLevel),
        note:
            typeof raw.note === "string"
                ? raw.note.slice(0, MAX_NOTE_LENGTH)
                : "",
        verificationHistory: rawHistory,
    };
}
