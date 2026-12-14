import {
    CONFIDENCE_LEVELS,
    ConfidenceLevel,
    ExpertMetadata,
    ExpertMetadataInput,
    ExpertMetadataValidationErrors,
    ExpertMetadataValidationResult,
    TraceVerificationData,
    VerificationHistoryEntry,
} from "./types";

export const MAX_EXPERT_ID_LENGTH = 120;
export const MAX_NOTE_LENGTH = 2000;
export const DEFAULT_CONFIDENCE_LEVEL: ConfidenceLevel = 3;

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isValidConfidenceLevel(
    value: unknown
): value is ConfidenceLevel {
    return (
        typeof value === "number" &&
        Number.isInteger(value) &&
        (CONFIDENCE_LEVELS as readonly number[]).includes(value)
    );
}

export function isValidIsoDate(value: string): boolean {
    const match = ISO_DATE_PATTERN.exec(value);
    if (!match) return false;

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

export function getTodayIsoDate(now: Date = new Date()): string {
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

export function createDefaultExpertMetadata(
    defaultExpertId = "",
    now: Date = new Date()
): ExpertMetadata {
    return {
        expertId: defaultExpertId,
        analysisDate: getTodayIsoDate(now),
        confidenceLevel: DEFAULT_CONFIDENCE_LEVEL,
        note: "",
    };
}

function validateExpertIdField(
    expertId: string
): ExpertMetadataValidationErrors["expertId"] {
    if (expertId.length === 0) {
        return "EXPERT_ID_REQUIRED";
    }
    if (expertId.length > MAX_EXPERT_ID_LENGTH) {
        return "EXPERT_ID_TOO_LONG";
    }
    return undefined;
}

function validateAnalysisDateField(
    analysisDate: string
): ExpertMetadataValidationErrors["analysisDate"] {
    if (analysisDate.length === 0) {
        return "ANALYSIS_DATE_REQUIRED";
    }
    if (!isValidIsoDate(analysisDate)) {
        return "ANALYSIS_DATE_INVALID";
    }
    return undefined;
}

export function validateExpertMetadata(
    input: ExpertMetadataInput
): ExpertMetadataValidationResult {
    const trimmedExpertId = input.expertId.trim();
    const trimmedDate = input.analysisDate.trim();
    const trimmedNote = input.note.trim();

    const errors: ExpertMetadataValidationErrors = {};

    const expertIdError = validateExpertIdField(trimmedExpertId);
    if (expertIdError) {
        errors.expertId = expertIdError;
    }

    const dateError = validateAnalysisDateField(trimmedDate);
    if (dateError) {
        errors.analysisDate = dateError;
    }

    if (!isValidConfidenceLevel(input.confidenceLevel)) {
        errors.confidenceLevel = "CONFIDENCE_LEVEL_INVALID";
    }

    if (trimmedNote.length > MAX_NOTE_LENGTH) {
        errors.note = "NOTE_TOO_LONG";
    }

    if (Object.keys(errors).length > 0) {
        return { valid: false, errors };
    }

    return {
        valid: true,
        data: {
            expertId: trimmedExpertId,
            analysisDate: trimmedDate,
            confidenceLevel: input.confidenceLevel as ConfidenceLevel,
            note: trimmedNote,
        },
        errors: {},
    };
}

export function createVerificationHistoryEntry(
    metadata: ExpertMetadata,
    options?: { id?: string; recordedAt?: string }
): VerificationHistoryEntry {
    return {
        id: options?.id ?? crypto.randomUUID(),
        recordedAt: options?.recordedAt ?? new Date().toISOString(),
        expertId: metadata.expertId,
        analysisDate: metadata.analysisDate,
        confidenceLevel: metadata.confidenceLevel,
        note: metadata.note,
    };
}

export function areExpertMetadataEqual(
    a: ExpertMetadata | null,
    b: ExpertMetadata | null
): boolean {
    if (a === b) return true;
    if (a === null || b === null) return false;
    return (
        a.expertId === b.expertId &&
        a.analysisDate === b.analysisDate &&
        a.confidenceLevel === b.confidenceLevel &&
        a.note === b.note
    );
}

function sanitizeHistoryEntry(
    entry: Partial<VerificationHistoryEntry> | null | undefined
): VerificationHistoryEntry | null {
    if (!entry || typeof entry !== "object") return null;

    const validation = validateExpertMetadata({
        expertId: typeof entry.expertId === "string" ? entry.expertId : "",
        analysisDate:
            typeof entry.analysisDate === "string" ? entry.analysisDate : "",
        confidenceLevel:
            typeof entry.confidenceLevel === "number"
                ? entry.confidenceLevel
                : Number.NaN,
        note: typeof entry.note === "string" ? entry.note : "",
    });

    if (!validation.valid) return null;

    const entryId =
        typeof entry.id === "string" && entry.id.trim().length > 0
            ? entry.id.trim()
            : crypto.randomUUID();
    const recordedAt =
        typeof entry.recordedAt === "string" &&
        entry.recordedAt.trim().length > 0
            ? entry.recordedAt.trim()
            : new Date().toISOString();

    return {
        id: entryId,
        recordedAt,
        ...validation.data,
    };
}

export function sanitizeVerificationData(
    raw: Partial<TraceVerificationData> | null | undefined
): TraceVerificationData {
    if (!raw || typeof raw !== "object") {
        return { expertMetadata: null, verificationHistory: [] };
    }

    let expertMetadata: ExpertMetadata | null = null;
    if (raw.expertMetadata && typeof raw.expertMetadata === "object") {
        const result = validateExpertMetadata({
            expertId:
                typeof raw.expertMetadata.expertId === "string"
                    ? raw.expertMetadata.expertId
                    : "",
            analysisDate:
                typeof raw.expertMetadata.analysisDate === "string"
                    ? raw.expertMetadata.analysisDate
                    : "",
            confidenceLevel:
                typeof raw.expertMetadata.confidenceLevel === "number"
                    ? raw.expertMetadata.confidenceLevel
                    : Number.NaN,
            note:
                typeof raw.expertMetadata.note === "string"
                    ? raw.expertMetadata.note
                    : "",
        });
        if (result.valid) {
            expertMetadata = result.data;
        }
    }

    const verificationHistory = Array.isArray(raw.verificationHistory)
        ? raw.verificationHistory
              .map(entry => sanitizeHistoryEntry(entry))
              .filter(
                  (entry): entry is VerificationHistoryEntry => entry !== null
              )
        : [];

    return { expertMetadata, verificationHistory };
}
