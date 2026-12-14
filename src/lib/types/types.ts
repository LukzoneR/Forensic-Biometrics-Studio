export type Prettify<T> = {
    [K in keyof T]: T[K];
    // eslint-disable-next-line @typescript-eslint/ban-types
} & {};

export type CanvasUpdaterOptions =
    | {
          autoUpdate?: undefined | false;
      }
    | {
          autoUpdate: true;
          throttledUpdate?: boolean;
      };

export type ConstType<T> = T extends { [key: string]: infer U } ? U : never;

export type ConfidenceLevel = 1 | 2 | 3 | 4 | 5;

export interface VerificationHistoryEntry {
    id: string;
    expertIdentifier: string;
    analysisDate: string;
    confidenceLevel: ConfidenceLevel;
    note: string;
    recordedAt: string;
}

export interface ExpertMetadata {
    expertIdentifier: string;
    analysisDate: string;
    confidenceLevel: ConfidenceLevel;
    note: string;
    verificationHistory: VerificationHistoryEntry[];
}

export interface ExpertMetadataInput {
    expertIdentifier: string;
    analysisDate: string;
    confidenceLevel: number;
    note: string;
}

export interface ExpertMetadataValidationErrors {
    expertIdentifier?: string;
    analysisDate?: string;
    confidenceLevel?: string;
    note?: string;
}

export interface ExpertMetadataValidationResult {
    isValid: boolean;
    errors: ExpertMetadataValidationErrors;
}
