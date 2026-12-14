import { FormEvent, useEffect, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, Eraser, Save, UserCheck } from "lucide-react";
import { toast } from "sonner";
import { useCanvasContext } from "@/components/pixi/canvas/hooks/useCanvasContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import {
    ConfidenceLevel,
    ExpertMetadata,
    ExpertMetadataValidationErrorCode,
    ExpertMetadataValidationErrors,
    MAX_EXPERT_ID_LENGTH,
    MAX_NOTE_LENGTH,
    VerificationHistoryEntry,
    areExpertMetadataEqual,
    createDefaultExpertMetadata,
} from "@/lib/expert-metadata";
import { ExpertMetadataStore } from "@/lib/stores/ExpertMetadata";
import { cn } from "@/lib/utils/shadcn";
import { ConfidenceLevelSelector } from "./confidence-level-selector";
import { VerificationHistoryList } from "./verification-history-list";

const ERROR_BORDER_CLASS = "border-destructive";

function getValidationErrorKey(
    code: ExpertMetadataValidationErrorCode
):
    | "Expert ID is required"
    | "Expert ID is too long"
    | "Analysis date is required"
    | "Analysis date is invalid"
    | "Confidence level must be between 1 and 5"
    | "Note is too long" {
    switch (code) {
        case "EXPERT_ID_REQUIRED":
            return "Expert ID is required";
        case "EXPERT_ID_TOO_LONG":
            return "Expert ID is too long";
        case "ANALYSIS_DATE_REQUIRED":
            return "Analysis date is required";
        case "ANALYSIS_DATE_INVALID":
            return "Analysis date is invalid";
        case "CONFIDENCE_LEVEL_INVALID":
            return "Confidence level must be between 1 and 5";
        case "NOTE_TOO_LONG":
            return "Note is too long";
        default:
            return code satisfies never;
    }
}

function clearFieldError(
    errors: ExpertMetadataValidationErrors,
    field: keyof ExpertMetadata
): ExpertMetadataValidationErrors {
    switch (field) {
        case "expertId":
            return { ...errors, expertId: undefined };
        case "analysisDate":
            return { ...errors, analysisDate: undefined };
        case "confidenceLevel":
            return { ...errors, confidenceLevel: undefined };
        case "note":
            return { ...errors, note: undefined };
        default:
            return field satisfies never;
    }
}

export function ExpertMetadataPanel() {
    const { t } = useTranslation();
    const { id } = useCanvasContext();
    const store = ExpertMetadataStore(id);

    const { expertMetadata, verificationHistory, metadataHash } = store.use(
        state => ({
            expertMetadata: state.expertMetadata,
            verificationHistory: state.verificationHistory,
            metadataHash: state.metadataHash,
        }),
        (prev, next) => prev.metadataHash === next.metadataHash
    );

    const [draft, setDraft] = useState<ExpertMetadata>(
        () => expertMetadata ?? createDefaultExpertMetadata()
    );
    const [errors, setErrors] = useState<ExpertMetadataValidationErrors>({});

    const expertIdInputId = useId();
    const analysisDateInputId = useId();
    const confidenceLabelId = useId();
    const noteInputId = useId();

    useEffect(() => {
        setDraft(expertMetadata ?? createDefaultExpertMetadata());
        setErrors({});
    }, [expertMetadata, metadataHash]);

    const hasUnsavedDraft = !areExpertMetadataEqual(draft, expertMetadata);

    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const result = store.actions.saveMetadata(draft);

        if (!result.valid) {
            setErrors(result.errors);
            return;
        }

        setErrors({});
        setDraft(result.data);
        toast.success(t("Verification saved"));
    };

    const handleResetDraft = () => {
        setDraft(createDefaultExpertMetadata());
        setErrors({});
    };

    const handleLoadHistoryEntry = (entry: VerificationHistoryEntry) => {
        setDraft({
            expertId: entry.expertId,
            analysisDate: entry.analysisDate,
            confidenceLevel: entry.confidenceLevel,
            note: entry.note,
        });
        setErrors({});
    };

    const updateDraftField = <K extends keyof ExpertMetadata>(
        field: K,
        value: ExpertMetadata[K]
    ) => {
        setDraft(prev => ({ ...prev, [field]: value }));
        setErrors(prev => clearFieldError(prev, field));
    };

    return (
        <div className="w-full h-full overflow-auto p-2.5 text-foreground">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <form
                    onSubmit={handleSubmit}
                    noValidate
                    className="flex flex-col gap-2.5 rounded-lg border border-border/60 bg-card/70 p-3 text-card-foreground shadow-sm"
                >
                    <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                            <UserCheck
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                            />
                            <span>{t("Expert metadata")}</span>
                        </div>
                        {expertMetadata !== null && !hasUnsavedDraft && (
                            <span className="inline-flex items-center gap-1 rounded border border-border bg-secondary px-1.5 py-0.5 text-[10px] font-medium text-secondary-foreground">
                                <Check className="h-3 w-3" aria-hidden="true" />
                                {t("Saved")}
                            </span>
                        )}
                        {hasUnsavedDraft && (
                            <span className="inline-flex items-center rounded border border-border/80 bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                                {t("Unsaved draft")}
                            </span>
                        )}
                    </div>

                    <Separator className="bg-border/40" />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div className="flex flex-col gap-1">
                            <Label
                                htmlFor={expertIdInputId}
                                className="text-xs text-foreground"
                            >
                                {t("Expert identifier")}
                            </Label>
                            <Input
                                id={expertIdInputId}
                                variant="outline"
                                value={draft.expertId}
                                maxLength={MAX_EXPERT_ID_LENGTH}
                                placeholder={t("Expert identifier placeholder")}
                                aria-invalid={Boolean(errors.expertId)}
                                onChange={e =>
                                    updateDraftField("expertId", e.target.value)
                                }
                                className={cn(
                                    "h-8 bg-background text-xs text-foreground",
                                    errors.expertId && ERROR_BORDER_CLASS
                                )}
                            />
                            {errors.expertId && (
                                <p
                                    role="alert"
                                    className="text-[11px] font-medium text-destructive"
                                >
                                    {t(getValidationErrorKey(errors.expertId))}
                                </p>
                            )}
                        </div>

                        <div className="flex flex-col gap-1">
                            <Label
                                htmlFor={analysisDateInputId}
                                className="text-xs text-foreground"
                            >
                                {t("Analysis date")}
                            </Label>
                            <Input
                                id={analysisDateInputId}
                                type="date"
                                variant="outline"
                                value={draft.analysisDate}
                                aria-invalid={Boolean(errors.analysisDate)}
                                onChange={e =>
                                    updateDraftField(
                                        "analysisDate",
                                        e.target.value
                                    )
                                }
                                className={cn(
                                    "h-8 bg-background text-xs text-foreground dark:[color-scheme:dark]",
                                    errors.analysisDate && ERROR_BORDER_CLASS
                                )}
                            />
                            {errors.analysisDate && (
                                <p
                                    role="alert"
                                    className="text-[11px] font-medium text-destructive"
                                >
                                    {t(
                                        getValidationErrorKey(
                                            errors.analysisDate
                                        )
                                    )}
                                </p>
                            )}
                        </div>
                    </div>

                    <div className="flex flex-col gap-1">
                        <span
                            id={confidenceLabelId}
                            className="text-xs font-medium leading-none text-foreground"
                        >
                            {t("Confidence level")}
                        </span>
                        <ConfidenceLevelSelector
                            labelId={confidenceLabelId}
                            value={draft.confidenceLevel}
                            hasError={Boolean(errors.confidenceLevel)}
                            onChange={(level: ConfidenceLevel) =>
                                updateDraftField("confidenceLevel", level)
                            }
                        />
                        {errors.confidenceLevel && (
                            <p
                                role="alert"
                                className="text-[11px] font-medium text-destructive"
                            >
                                {t(
                                    getValidationErrorKey(
                                        errors.confidenceLevel
                                    )
                                )}
                            </p>
                        )}
                    </div>

                    <div className="flex flex-col gap-1">
                        <div className="flex items-center justify-between">
                            <Label
                                htmlFor={noteInputId}
                                className="text-xs text-foreground"
                            >
                                {t("Note")}
                            </Label>
                            <span className="text-[10px] text-muted-foreground tabular-nums">
                                {draft.note.length}/{MAX_NOTE_LENGTH}
                            </span>
                        </div>
                        <Textarea
                            id={noteInputId}
                            rows={2}
                            value={draft.note}
                            maxLength={MAX_NOTE_LENGTH}
                            placeholder={t("Expert note placeholder")}
                            aria-invalid={Boolean(errors.note)}
                            onChange={e =>
                                updateDraftField("note", e.target.value)
                            }
                            className={cn(
                                "min-h-[56px] resize-y text-xs",
                                errors.note && ERROR_BORDER_CLASS
                            )}
                        />
                        {errors.note && (
                            <p
                                role="alert"
                                className="text-[11px] font-medium text-destructive"
                            >
                                {t(getValidationErrorKey(errors.note))}
                            </p>
                        )}
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-0.5">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-8 gap-1.5 text-xs"
                            onClick={handleResetDraft}
                        >
                            <Eraser className="h-3.5 w-3.5" />
                            {t("Clear")}
                        </Button>
                        <Button
                            type="submit"
                            variant="default"
                            size="sm"
                            className="h-8 gap-1.5 text-xs"
                        >
                            <Save className="h-3.5 w-3.5" />
                            {t("Save verification")}
                        </Button>
                    </div>
                </form>

                <div className="rounded-lg border border-border/60 bg-card/70 p-3 text-card-foreground shadow-sm">
                    <VerificationHistoryList
                        entries={verificationHistory}
                        onLoadEntry={handleLoadHistoryEntry}
                        onRemoveEntry={entryId =>
                            store.actions.removeHistoryEntry(entryId)
                        }
                        onClearHistory={() => store.actions.clearHistory()}
                    />
                </div>
            </div>
        </div>
    );
}
