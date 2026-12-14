export const CONFIDENCE_LEVELS = [1, 2, 3, 4, 5] as const;

export type ConfidenceLevel = (typeof CONFIDENCE_LEVELS)[number];

export interface ExpertMetadata {
    /** Expert name or unique identifier (e.g. badge/license number). */
    expertId: string;
    /** Date of biometric trace analysis in ISO 8601 format (YYYY-MM-DD). */
    analysisDate: string;
    /** Expert confidence score on a 1–5 scale. */
    confidenceLevel: ConfidenceLevel;
    /** Free-form forensic analysis note. */
    note: string;
}

export interface ExpertMetadataInput {
    expertId: string;
    analysisDate: string;
    confidenceLevel: number;
    note: string;
}

export interface VerificationHistoryEntry extends ExpertMetadata {
    /** Unique identifier for this verification snapshot. */
    id: string;
    /** UTC ISO 8601 timestamp when the verification entry was recorded. */
    recordedAt: string;
}

export interface TraceVerificationData {
    expertMetadata: ExpertMetadata | null;
    verificationHistory: VerificationHistoryEntry[];
}

export type ExpertMetadataValidationField =
    | "expertId"
    | "analysisDate"
    | "confidenceLevel"
    | "note";

export type ExpertMetadataValidationErrorCode =
    | "EXPERT_ID_REQUIRED"
    | "EXPERT_ID_TOO_LONG"
    | "ANALYSIS_DATE_REQUIRED"
    | "ANALYSIS_DATE_INVALID"
    | "CONFIDENCE_LEVEL_INVALID"
    | "NOTE_TOO_LONG";

export type ExpertMetadataValidationErrors = Partial<
    Record<ExpertMetadataValidationField, ExpertMetadataValidationErrorCode>
>;

export type ExpertMetadataValidationResult =
    | {
          valid: true;
          data: ExpertMetadata;
          errors: ExpertMetadataValidationErrors;
      }
    | {
          valid: false;
          errors: ExpertMetadataValidationErrors;
      };
