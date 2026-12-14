import {
    ConfidenceLevel,
    ExpertMetadata,
    ExpertMetadataValidationErrors,
    ExpertMetadataValidationResult,
    VerificationHistoryEntry,
} from "@/lib/types/expertMetadata";

export const CONFIDENCE_LEVELS: readonly ConfidenceLevel[] = [1, 2, 3, 4, 5];
export const DEFAULT_CONFIDENCE_LEVEL: ConfidenceLevel = 3;
export const MAX_EXPERT_NAME_LENGTH = 120;
export const MAX_NOTE_LENGTH = 2000;

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Returns today's date formatted as YYYY-MM-DD in local time.
 */
export function getTodayIsoDate(): string {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

/**
 * Creates a fresh default ExpertMetadata object.
 */
export function createDefaultExpertMetadata(): ExpertMetadata {
    return {
        expertName: "",
        analysisDate: getTodayIsoDate(),
        confidenceLevel: DEFAULT_CONFIDENCE_LEVEL,
        note: "",
    };
}

/**
 * Checks whether a value is a valid ConfidenceLevel (integer 1..5).
 */
export function isValidConfidenceLevel(
    value: unknown
): value is ConfidenceLevel {
    return (
        typeof value === "number" &&
        Number.isInteger(value) &&
        value >= 1 &&
        value <= 5
    );
}

/**
 * Normalizes an arbitrary value into a valid ConfidenceLevel (1..5).
 */
export function normalizeConfidenceLevel(
    value: unknown,
    fallback: ConfidenceLevel = DEFAULT_CONFIDENCE_LEVEL
): ConfidenceLevel {
    if (isValidConfidenceLevel(value)) {
        return value;
    }

    const parsed =
        typeof value === "string"
            ? Number.parseInt(value.trim(), 10)
            : Number(value);

    if (Number.isNaN(parsed) || !Number.isFinite(parsed)) {
        return fallback;
    }

    const clamped = Math.min(5, Math.max(1, Math.round(parsed)));
    return clamped as ConfidenceLevel;
}

/**
 * Validates that a string is a real calendar date in YYYY-MM-DD format.
 */
export function isValidIsoDate(dateStr: string): boolean {
    if (!ISO_DATE_PATTERN.test(dateStr)) {
        return false;
    }

    const [yearStr, monthStr, dayStr] = dateStr.split("-");
    const year = Number(yearStr);
    const month = Number(monthStr);
    const day = Number(dayStr);

    if (month < 1 || month > 12 || day < 1 || day > 31) {
        return false;
    }

    const date = new Date(Date.UTC(year, month - 1, day));
    return (
        date.getUTCFullYear() === year &&
        date.getUTCMonth() === month - 1 &&
        date.getUTCDate() === day
    );
}

function validateExpertName(
    expertName: string | undefined,
    requireExpertName: boolean
): ExpertMetadataValidationErrors["expertName"] {
    if (expertName === undefined) {
        return requireExpertName ? "EXPERT_NAME_REQUIRED" : undefined;
    }

    const trimmedName = expertName.trim();
    if (requireExpertName && trimmedName.length === 0) {
        return "EXPERT_NAME_REQUIRED";
    }
    if (trimmedName.length > MAX_EXPERT_NAME_LENGTH) {
        return "EXPERT_NAME_TOO_LONG";
    }
    return undefined;
}

function validateAnalysisDate(
    analysisDate: string | undefined,
    requireAnalysisDate: boolean
): ExpertMetadataValidationErrors["analysisDate"] {
    if (analysisDate === undefined) {
        return requireAnalysisDate ? "ANALYSIS_DATE_INVALID" : undefined;
    }

    const trimmedDate = analysisDate.trim();
    const isEmptyWhenRequired = requireAnalysisDate && trimmedDate.length === 0;
    const isMalformed = trimmedDate.length > 0 && !isValidIsoDate(trimmedDate);
    if (isEmptyWhenRequired || isMalformed) {
        return "ANALYSIS_DATE_INVALID";
    }
    return undefined;
}

/**
 * Validates expert metadata fields independently of any UI layer.
 */
export function validateExpertMetadata(
    metadata: Partial<ExpertMetadata>,
    options: { requireExpertName?: boolean } = {}
): ExpertMetadataValidationResult {
    const errors: ExpertMetadataValidationErrors = {};
    const { requireExpertName = false } = options;

    const nameError = validateExpertName(
        metadata.expertName,
        requireExpertName
    );
    if (nameError) {
        errors.expertName = nameError;
    }

    const dateError = validateAnalysisDate(
        metadata.analysisDate,
        requireExpertName
    );
    if (dateError) {
        errors.analysisDate = dateError;
    }

    if (
        metadata.confidenceLevel !== undefined &&
        !isValidConfidenceLevel(metadata.confidenceLevel)
    ) {
        errors.confidenceLevel = "CONFIDENCE_LEVEL_OUT_OF_RANGE";
    }

    if (metadata.note !== undefined && metadata.note.length > MAX_NOTE_LENGTH) {
        errors.note = "NOTE_TOO_LONG";
    }

    return {
        isValid: Object.keys(errors).length === 0,
        errors,
    };
}

/**
 * Sanitizes a partial metadata object into a complete, safe ExpertMetadata instance.
 */
export function sanitizeExpertMetadata(
    metadata: Partial<ExpertMetadata>,
    fallback: ExpertMetadata = createDefaultExpertMetadata()
): ExpertMetadata {
    const expertName =
        typeof metadata.expertName === "string"
            ? metadata.expertName.slice(0, MAX_EXPERT_NAME_LENGTH)
            : fallback.expertName;

    const rawDate =
        typeof metadata.analysisDate === "string"
            ? metadata.analysisDate.trim()
            : fallback.analysisDate;
    const analysisDate =
        rawDate === "" || isValidIsoDate(rawDate)
            ? rawDate
            : fallback.analysisDate;

    const confidenceLevel = normalizeConfidenceLevel(
        metadata.confidenceLevel,
        fallback.confidenceLevel
    );

    const note =
        typeof metadata.note === "string"
            ? metadata.note.slice(0, MAX_NOTE_LENGTH)
            : fallback.note;

    return {
        expertName,
        analysisDate,
        confidenceLevel,
        note,
    };
}

/**
 * Generates a unique ID for a verification history entry.
 */
function generateEntryId(): string {
    if (
        typeof crypto !== "undefined" &&
        typeof crypto.randomUUID === "function"
    ) {
        return crypto.randomUUID();
    }
    return `ver-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Builds an immutable VerificationHistoryEntry snapshot from the provided metadata.
 */
export function createVerificationHistoryEntry(
    metadata: ExpertMetadata
): VerificationHistoryEntry {
    return {
        id: generateEntryId(),
        timestamp: new Date().toISOString(),
        expertName: metadata.expertName.trim(),
        analysisDate: metadata.analysisDate.trim() || getTodayIsoDate(),
        confidenceLevel: normalizeConfidenceLevel(metadata.confidenceLevel),
        note: metadata.note.trim(),
    };
}

/**
 * Determines whether there is any meaningful expert metadata or verification history to persist.
 */
export function hasExpertMetadataContent(
    metadata?: ExpertMetadata,
    verificationHistory?: VerificationHistoryEntry[]
): boolean {
    if (verificationHistory && verificationHistory.length > 0) {
        return true;
    }

    if (!metadata) {
        return false;
    }

    return (
        metadata.expertName.trim().length > 0 ||
        metadata.note.trim().length > 0 ||
        metadata.confidenceLevel !== DEFAULT_CONFIDENCE_LEVEL
    );
}
