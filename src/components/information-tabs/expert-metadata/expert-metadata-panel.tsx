import { FormEvent, useId } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
    AlertCircle,
    Calendar,
    CheckCircle2,
    History,
    RotateCcw,
    ShieldCheck,
    Trash2,
    UserCheck,
} from "lucide-react";
import { useCanvasContext } from "@/components/pixi/canvas/hooks/useCanvasContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { ConfidenceLevel } from "@/lib/ansi-nist-itl/InterpolMinutiaeTypes";
import {
    CONFIDENCE_LEVELS,
    EXPERT_METADATA_ERROR,
    ExpertMetadataStore,
    MAX_EXPERT_ID_LENGTH,
    MAX_NOTE_LENGTH,
} from "@/lib/stores/ExpertMetadata";
import { cn } from "@/lib/utils/shadcn";

const INVALID_FIELD_CLASS = "border-destructive focus-visible:ring-destructive";

function getErrorTranslationKey(error: EXPERT_METADATA_ERROR) {
    switch (error) {
        case EXPERT_METADATA_ERROR.EXPERT_ID_REQUIRED:
            return "Expert ID is required" as const;
        case EXPERT_METADATA_ERROR.EXPERT_ID_TOO_LONG:
            return "Expert ID is too long" as const;
        case EXPERT_METADATA_ERROR.ANALYSIS_DATE_REQUIRED:
            return "Analysis date is required" as const;
        case EXPERT_METADATA_ERROR.ANALYSIS_DATE_INVALID:
            return "Analysis date is invalid" as const;
        case EXPERT_METADATA_ERROR.CONFIDENCE_LEVEL_INVALID:
            return "Confidence level must be between 1 and 5" as const;
        case EXPERT_METADATA_ERROR.NOTE_TOO_LONG:
            return "Note is too long" as const;
        default:
            return "Expert ID is required" as const;
    }
}

function getConfidenceLabelKey(level: ConfidenceLevel) {
    switch (level) {
        case 1:
            return "Confidence level 1" as const;
        case 2:
            return "Confidence level 2" as const;
        case 3:
            return "Confidence level 3" as const;
        case 4:
            return "Confidence level 4" as const;
        case 5:
            return "Confidence level 5" as const;
        default:
            return "Confidence level 3" as const;
    }
}

function formatRecordedTimestamp(isoString: string): string {
    const parsed = new Date(isoString);
    if (Number.isNaN(parsed.getTime())) {
        return isoString;
    }
    return parsed.toLocaleString(undefined, {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
    });
}

export function ExpertMetadataPanel() {
    const { t } = useTranslation();
    const { id } = useCanvasContext();

    const expertIdFieldId = useId();
    const analysisDateFieldId = useId();
    const noteFieldId = useId();
    const confidenceLabelId = useId();

    const store = ExpertMetadataStore(id);
    const metadata = store.use(state => state.metadata);
    const validationErrors = store.use(state => state.validationErrors);
    const isDirty = store.use(state => state.isDirty);
    const lastUpdatedAt = store.use(state => state.lastUpdatedAt);

    const { actions } = store;

    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const result = actions.metadata.saveAndRecordVerification();
        if (result.ok) {
            toast.success(t("Verification recorded"));
        }
    };

    const reversedHistory = [...metadata.verificationHistory].reverse();

    return (
        <div
            data-testid={`expert-metadata-panel-${id}`}
            className="w-full h-full overflow-y-auto overflow-x-hidden p-2 text-foreground"
        >
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,280px),1fr))] gap-2.5">
                <form
                    onSubmit={handleSubmit}
                    noValidate
                    className="min-w-0 flex flex-col gap-3 rounded-lg border border-border/60 bg-card text-card-foreground p-3 shadow-sm"
                >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                            <UserCheck className="h-4 w-4 text-primary shrink-0" />
                            <h3 className="text-xs font-semibold tracking-wide uppercase break-words">
                                {t("Expert metadata")}
                            </h3>
                        </div>
                        {isDirty ? (
                            <span className="text-[11px] font-medium px-2 py-0.5 rounded-md border border-border bg-muted text-muted-foreground shrink-0">
                                {t("Unsaved changes")}
                            </span>
                        ) : (
                            lastUpdatedAt && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-md border border-primary/30 bg-primary/10 text-primary shrink-0">
                                    <CheckCircle2 className="h-3 w-3" />
                                    {t("Saved")}
                                </span>
                            )
                        )}
                    </div>

                    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,170px),1fr))] gap-2.5">
                        <div className="min-w-0 flex flex-col gap-1">
                            <Label
                                htmlFor={expertIdFieldId}
                                className="text-xs text-muted-foreground"
                            >
                                {t("Expert name / ID")}
                            </Label>
                            <Input
                                id={expertIdFieldId}
                                variant="outline"
                                maxLength={MAX_EXPERT_ID_LENGTH}
                                value={metadata.expertId}
                                placeholder={t("Expert identifier placeholder")}
                                aria-invalid={Boolean(
                                    validationErrors.expertId
                                )}
                                onChange={event =>
                                    actions.metadata.updateFields({
                                        expertId: event.target.value,
                                    })
                                }
                                className={cn(
                                    "h-8 min-w-0 bg-background text-foreground",
                                    validationErrors.expertId &&
                                        INVALID_FIELD_CLASS
                                )}
                            />
                            {validationErrors.expertId && (
                                <p className="flex items-center gap-1 text-[11px] text-destructive">
                                    <AlertCircle className="h-3 w-3 shrink-0" />
                                    <span>
                                        {t(
                                            getErrorTranslationKey(
                                                validationErrors.expertId
                                            )
                                        )}
                                    </span>
                                </p>
                            )}
                        </div>

                        <div className="min-w-0 flex flex-col gap-1">
                            <Label
                                htmlFor={analysisDateFieldId}
                                className="text-xs text-muted-foreground"
                            >
                                {t("Analysis date")}
                            </Label>
                            <Input
                                id={analysisDateFieldId}
                                type="date"
                                variant="outline"
                                value={metadata.analysisDate}
                                aria-invalid={Boolean(
                                    validationErrors.analysisDate
                                )}
                                onChange={event =>
                                    actions.metadata.updateFields({
                                        analysisDate: event.target.value,
                                    })
                                }
                                className={cn(
                                    "h-8 min-w-0 bg-background text-foreground dark:[color-scheme:dark]",
                                    validationErrors.analysisDate &&
                                        INVALID_FIELD_CLASS
                                )}
                            />
                            {validationErrors.analysisDate && (
                                <p className="flex items-center gap-1 text-[11px] text-destructive">
                                    <AlertCircle className="h-3 w-3 shrink-0" />
                                    <span>
                                        {t(
                                            getErrorTranslationKey(
                                                validationErrors.analysisDate
                                            )
                                        )}
                                    </span>
                                </p>
                            )}
                        </div>
                    </div>

                    <div className="min-w-0 flex flex-col gap-1.5">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                            <span
                                id={confidenceLabelId}
                                className="text-xs font-medium text-muted-foreground"
                            >
                                {t("Confidence level")}
                            </span>
                            <span className="text-xs font-semibold text-foreground">
                                {t(
                                    getConfidenceLabelKey(
                                        metadata.confidenceLevel
                                    )
                                )}
                            </span>
                        </div>
                        <div
                            role="group"
                            aria-labelledby={confidenceLabelId}
                            className="grid grid-cols-5 gap-1"
                        >
                            {CONFIDENCE_LEVELS.map(level => {
                                const isSelected =
                                    metadata.confidenceLevel === level;
                                return (
                                    <Button
                                        key={level}
                                        type="button"
                                        size="sm"
                                        variant={
                                            isSelected ? "default" : "outline"
                                        }
                                        aria-pressed={isSelected}
                                        aria-label={t(
                                            getConfidenceLabelKey(level)
                                        )}
                                        onClick={() =>
                                            actions.metadata.updateFields({
                                                confidenceLevel: level,
                                            })
                                        }
                                        className={cn(
                                            "h-7 min-w-0 px-0 text-xs font-semibold",
                                            !isSelected &&
                                                "bg-background text-foreground hover:bg-accent hover:text-accent-foreground"
                                        )}
                                    >
                                        {level}
                                    </Button>
                                );
                            })}
                        </div>
                        {validationErrors.confidenceLevel && (
                            <p className="flex items-center gap-1 text-[11px] text-destructive">
                                <AlertCircle className="h-3 w-3 shrink-0" />
                                <span>
                                    {t(
                                        getErrorTranslationKey(
                                            validationErrors.confidenceLevel
                                        )
                                    )}
                                </span>
                            </p>
                        )}
                    </div>

                    <div className="min-w-0 flex flex-col gap-1">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                            <Label
                                htmlFor={noteFieldId}
                                className="text-xs text-muted-foreground"
                            >
                                {t("Expert note")}
                            </Label>
                            <span className="text-[11px] tabular-nums text-muted-foreground">
                                {metadata.note.length} / {MAX_NOTE_LENGTH}
                            </span>
                        </div>
                        <Textarea
                            id={noteFieldId}
                            rows={2}
                            maxLength={MAX_NOTE_LENGTH}
                            value={metadata.note}
                            placeholder={t("Expert note placeholder")}
                            aria-invalid={Boolean(validationErrors.note)}
                            onChange={event =>
                                actions.metadata.updateFields({
                                    note: event.target.value,
                                })
                            }
                            className={cn(
                                "min-h-[56px] min-w-0 resize-y bg-background text-foreground text-xs",
                                validationErrors.note && INVALID_FIELD_CLASS
                            )}
                        />
                        {validationErrors.note && (
                            <p className="flex items-center gap-1 text-[11px] text-destructive">
                                <AlertCircle className="h-3 w-3 shrink-0" />
                                <span>
                                    {t(
                                        getErrorTranslationKey(
                                            validationErrors.note
                                        )
                                    )}
                                </span>
                            </p>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-1.5 pt-0.5">
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => actions.metadata.reset()}
                            className="h-auto min-h-7 min-w-0 max-w-full py-1 px-2.5 gap-1.5 text-xs whitespace-normal text-center"
                        >
                            <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                            <span>{t("Clear")}</span>
                        </Button>
                        <Button
                            type="submit"
                            size="sm"
                            className="h-auto min-h-7 min-w-0 max-w-full py-1 px-2.5 gap-1.5 text-xs whitespace-normal text-center"
                        >
                            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                            <span>{t("Record verification")}</span>
                        </Button>
                    </div>
                </form>

                <div className="min-w-0 flex flex-col gap-2.5 rounded-lg border border-border/60 bg-card text-card-foreground p-3 shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                            <History className="h-4 w-4 text-primary shrink-0" />
                            <h3 className="text-xs font-semibold tracking-wide uppercase break-words">
                                {t("Verification history")}
                            </h3>
                            <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded-md bg-secondary text-secondary-foreground tabular-nums shrink-0">
                                {metadata.verificationHistory.length}
                            </span>
                        </div>
                        {metadata.verificationHistory.length > 0 && (
                            <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => actions.metadata.clearHistory()}
                                className="h-auto min-h-7 py-1 px-2 text-xs text-muted-foreground hover:text-destructive whitespace-normal"
                            >
                                {t("Clear history")}
                            </Button>
                        )}
                    </div>

                    <Separator className="bg-border/50" />

                    {reversedHistory.length === 0 ? (
                        <div className="flex flex-1 flex-col items-center justify-center rounded-md border border-dashed border-border/60 bg-muted/20 p-4 text-center">
                            <History className="h-5 w-5 text-muted-foreground/70 mb-1" />
                            <p className="text-xs text-muted-foreground">
                                {t("No verifications recorded yet")}
                            </p>
                        </div>
                    ) : (
                        <ul className="flex flex-col gap-2 max-h-[220px] overflow-y-auto pr-1">
                            {reversedHistory.map(entry => (
                                <li
                                    key={entry.id}
                                    className="flex flex-col gap-1.5 rounded-md border border-border/50 bg-background/80 p-2.5 text-xs"
                                >
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                            <span className="font-semibold text-foreground break-all">
                                                {entry.expertId}
                                            </span>
                                            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-primary/15 text-primary border border-primary/25 text-[11px] font-semibold tabular-nums">
                                                {entry.confidenceLevel}/5
                                            </span>
                                        </div>
                                        <Button
                                            type="button"
                                            size="sm-icon"
                                            variant="ghost"
                                            aria-label={t("Remove entry")}
                                            title={t("Remove entry")}
                                            onClick={() =>
                                                actions.metadata.removeHistoryEntry(
                                                    entry.id
                                                )
                                            }
                                            className="text-muted-foreground hover:text-destructive shrink-0"
                                        >
                                            <Trash2 className="h-3.5 w-3.5" />
                                        </Button>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
                                        <span className="inline-flex items-center gap-1">
                                            <Calendar className="h-3 w-3" />
                                            {entry.analysisDate}
                                        </span>
                                        <span className="tabular-nums opacity-80">
                                            {formatRecordedTimestamp(
                                                entry.recordedAt
                                            )}
                                        </span>
                                    </div>

                                    {entry.note.length > 0 && (
                                        <p className="text-xs text-foreground/90 whitespace-pre-wrap break-words border-t border-border/40 pt-1.5">
                                            {entry.note}
                                        </p>
                                    )}
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            </div>
        </div>
    );
}
