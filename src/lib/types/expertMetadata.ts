/**
 * Confidence level scale (1 = very low, 5 = very high) for forensic verification.
 */
export type ConfidenceLevel = 1 | 2 | 3 | 4 | 5;

/**
 * Expert metadata attached to an analyzed biometric trace.
 */
export interface ExpertMetadata {
    /** Expert name or unique identifier */
    expertName: string;
    /** Date of analysis in ISO format (YYYY-MM-DD) */
    analysisDate: string;
    /** Expert confidence level on a 1-5 scale */
    confidenceLevel: ConfidenceLevel;
    /** Optional forensic analysis note */
    note: string;
}

/**
 * Single immutable entry in the trace's verification history.
 */
export interface VerificationHistoryEntry extends ExpertMetadata {
    /** Unique identifier of the verification entry */
    id: string;
    /** ISO-8601 timestamp when the verification was recorded */
    timestamp: string;
}

/**
 * Combined expert metadata and verification history payload for persistence (e.g. XML).
 */
export interface ExpertVerificationData {
    metadata: ExpertMetadata;
    verificationHistory: VerificationHistoryEntry[];
}

export type ExpertMetadataErrorCode =
    | "EXPERT_NAME_REQUIRED"
    | "EXPERT_NAME_TOO_LONG"
    | "ANALYSIS_DATE_INVALID"
    | "CONFIDENCE_LEVEL_OUT_OF_RANGE"
    | "NOTE_TOO_LONG";

export type ExpertMetadataValidationErrors = Partial<
    Record<keyof ExpertMetadata, ExpertMetadataErrorCode>
>;

export interface ExpertMetadataValidationResult {
    isValid: boolean;
    errors: ExpertMetadataValidationErrors;
}
