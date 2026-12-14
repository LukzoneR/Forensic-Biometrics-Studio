import { FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
    ClipboardCheck,
    History,
    RotateCcw,
    Trash2,
    UserCheck,
} from "lucide-react";
import { useCanvasContext } from "@/components/pixi/canvas/hooks/useCanvasContext";
import { MarkingsStore } from "@/lib/stores/Markings";
import { CONFIDENCE_LEVELS } from "@/lib/expert-metadata/expertMetadataService";
import {
    ConfidenceLevel,
    ExpertMetadataErrorCode,
    ExpertMetadataValidationErrors,
} from "@/lib/types/expertMetadata";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils/shadcn";

const ERROR_BORDER_CLASS = "border-destructive focus-visible:ring-destructive";

const ERROR_TRANSLATION_KEYS = {
    EXPERT_NAME_REQUIRED: "Expert name is required",
    EXPERT_NAME_TOO_LONG: "Expert name is too long",
    ANALYSIS_DATE_INVALID: "Invalid analysis date",
    CONFIDENCE_LEVEL_OUT_OF_RANGE: "Confidence level must be between 1 and 5",
    NOTE_TOO_LONG: "Note is too long",
} as const satisfies Record<ExpertMetadataErrorCode, string>;

export function ExpertMetadataPanel() {
    const { t } = useTranslation();
    const { id } = useCanvasContext();

    const expertMetadata = MarkingsStore(id).use(state => state.expertMetadata);
    const verificationHistory = MarkingsStore(id).use(
        state => state.verificationHistory
    );

    const [errors, setErrors] = useState<ExpertMetadataValidationErrors>({});

    const expertActions = MarkingsStore(id).actions.expertMetadata;

    const handleExpertNameChange = (value: string) => {
        const validation = expertActions.update({ expertName: value });
        setErrors(prev => ({
            ...prev,
            expertName: validation.errors.expertName,
        }));
    };

    const handleAnalysisDateChange = (value: string) => {
        const validation = expertActions.update({ analysisDate: value });
        setErrors(prev => ({
            ...prev,
            analysisDate: validation.errors.analysisDate,
        }));
    };

    const handleNoteChange = (value: string) => {
        const validation = expertActions.update({ note: value });
        setErrors(prev => ({
            ...prev,
            note: validation.errors.note,
        }));
    };

    const handleConfidenceChange = (level: ConfidenceLevel) => {
        const validation = expertActions.update({ confidenceLevel: level });
        setErrors(prev => ({
            ...prev,
            confidenceLevel: validation.errors.confidenceLevel,
        }));
    };

    const handleRecordVerification = (e: FormEvent) => {
        e.preventDefault();
        const { validation, entry } = expertActions.recordVerification();
        setErrors(validation.errors);
        if (validation.isValid && entry) {
            toast.success(t("Verification recorded"));
        }
    };

    const handleReset = () => {
        expertActions.reset();
        setErrors({});
    };

    return (
        <div className="w-full h-full overflow-auto p-2 space-y-3">
            <Card className="bg-card text-card-foreground border-border shadow-sm">
                <CardHeader className="p-3 pb-2">
                    <CardTitle className="text-sm font-semibold flex items-center gap-1.5 text-card-foreground">
                        <UserCheck className="h-4 w-4 shrink-0 text-primary" />
                        <span>{t("Expert metadata")}</span>
                    </CardTitle>
                </CardHeader>
                <CardContent className="p-3 pt-1">
                    <form
                        onSubmit={handleRecordVerification}
                        className="space-y-3"
                        noValidate
                    >
                        <div className="space-y-1">
                            <Label
                                htmlFor={`expert-name-${id}`}
                                className="text-xs text-muted-foreground"
                            >
                                {t("Expert name / ID")}
                            </Label>
                            <Input
                                id={`expert-name-${id}`}
                                variant="outline"
                                value={expertMetadata.expertName}
                                onChange={e =>
                                    handleExpertNameChange(e.target.value)
                                }
                                placeholder={t("Expert name placeholder")}
                                aria-invalid={Boolean(errors.expertName)}
                                className={cn(
                                    "h-8 text-xs bg-background text-foreground",
                                    errors.expertName && ERROR_BORDER_CLASS
                                )}
                            />
                            {errors.expertName && (
                                <p className="text-xs text-destructive">
                                    {t(
                                        ERROR_TRANSLATION_KEYS[
                                            errors.expertName
                                        ]
                                    )}
                                </p>
                            )}
                        </div>

                        <div className="space-y-1">
                            <Label
                                htmlFor={`analysis-date-${id}`}
                                className="text-xs text-muted-foreground"
                            >
                                {t("Analysis date")}
                            </Label>
                            <Input
                                id={`analysis-date-${id}`}
                                type="date"
                                variant="outline"
                                value={expertMetadata.analysisDate}
                                onChange={e =>
                                    handleAnalysisDateChange(e.target.value)
                                }
                                aria-invalid={Boolean(errors.analysisDate)}
                                className={cn(
                                    "h-8 text-xs bg-background text-foreground",
                                    errors.analysisDate && ERROR_BORDER_CLASS
                                )}
                            />
                            {errors.analysisDate && (
                                <p className="text-xs text-destructive">
                                    {t(
                                        ERROR_TRANSLATION_KEYS[
                                            errors.analysisDate
                                        ]
                                    )}
                                </p>
                            )}
                        </div>

                        <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                                <Label className="text-xs text-muted-foreground">
                                    {t("Confidence level")}
                                </Label>
                                <span className="text-xs font-mono font-medium text-foreground">
                                    {expertMetadata.confidenceLevel} / 5
                                </span>
                            </div>
                            <div
                                role="group"
                                aria-label={t("Confidence level")}
                                className="grid grid-cols-5 gap-1"
                            >
                                {CONFIDENCE_LEVELS.map(level => {
                                    const isActive =
                                        expertMetadata.confidenceLevel ===
                                        level;
                                    return (
                                        <Button
                                            key={level}
                                            type="button"
                                            size="sm"
                                            variant={
                                                isActive ? "default" : "outline"
                                            }
                                            aria-pressed={isActive}
                                            onClick={() =>
                                                handleConfidenceChange(level)
                                            }
                                            className={cn(
                                                "h-7 text-xs font-medium",
                                                isActive
                                                    ? "bg-primary text-primary-foreground"
                                                    : "bg-background text-foreground hover:bg-accent hover:text-accent-foreground"
                                            )}
                                        >
                                            {level}
                                        </Button>
                                    );
                                })}
                            </div>
                            {errors.confidenceLevel && (
                                <p className="text-xs text-destructive">
                                    {t(
                                        ERROR_TRANSLATION_KEYS[
                                            errors.confidenceLevel
                                        ]
                                    )}
                                </p>
                            )}
                        </div>

                        <div className="space-y-1">
                            <Label
                                htmlFor={`analysis-note-${id}`}
                                className="text-xs text-muted-foreground"
                            >
                                {t("Analysis note")}
                            </Label>
                            <Textarea
                                id={`analysis-note-${id}`}
                                value={expertMetadata.note}
                                onChange={e => handleNoteChange(e.target.value)}
                                placeholder={t("Analysis note placeholder")}
                                aria-invalid={Boolean(errors.note)}
                                className={cn(
                                    "min-h-[68px] text-xs bg-background text-foreground resize-y",
                                    errors.note && ERROR_BORDER_CLASS
                                )}
                            />
                            {errors.note && (
                                <p className="text-xs text-destructive">
                                    {t(ERROR_TRANSLATION_KEYS[errors.note])}
                                </p>
                            )}
                        </div>

                        <div className="flex items-center gap-2 pt-1">
                            <Button
                                type="submit"
                                size="sm"
                                className="flex-1 h-8 text-xs gap-1.5"
                            >
                                <ClipboardCheck className="h-3.5 w-3.5" />
                                <span>{t("Record verification")}</span>
                            </Button>
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={handleReset}
                                className="h-8 text-xs gap-1"
                            >
                                <RotateCcw className="h-3.5 w-3.5" />
                                <span>{t("Reset")}</span>
                            </Button>
                        </div>
                    </form>
                </CardContent>
            </Card>

            <Separator />

            <div className="space-y-2">
                <div className="flex items-center justify-between px-0.5">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                        <History className="h-3.5 w-3.5 text-muted-foreground" />
                        <span>{t("Verification history")}</span>
                        <span className="text-muted-foreground font-normal">
                            ({verificationHistory.length})
                        </span>
                    </div>
                    {verificationHistory.length > 0 && (
                        <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => expertActions.clearHistory()}
                            className="h-6 px-2 text-xs text-muted-foreground hover:text-destructive"
                        >
                            {t("Clear history")}
                        </Button>
                    )}
                </div>

                {verificationHistory.length === 0 ? (
                    <p className="text-xs text-muted-foreground text-center py-3 rounded-md border border-dashed border-border bg-muted/30">
                        {t("No verification history yet")}
                    </p>
                ) : (
                    <div className="space-y-2">
                        {verificationHistory.map(entry => (
                            <Card
                                key={entry.id}
                                className="bg-card/80 text-card-foreground border-border shadow-none"
                            >
                                <CardContent className="p-2.5 space-y-1">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0">
                                            <p className="text-xs font-medium text-foreground truncate">
                                                {entry.expertName}
                                            </p>
                                            <p className="text-[11px] text-muted-foreground">
                                                {entry.analysisDate}
                                            </p>
                                        </div>
                                        <div className="flex items-center gap-1 shrink-0">
                                            <span className="inline-flex items-center rounded-md bg-secondary px-1.5 py-0.5 text-[11px] font-mono font-medium text-secondary-foreground">
                                                {entry.confidenceLevel}/5
                                            </span>
                                            <Button
                                                type="button"
                                                size="icon"
                                                variant="ghost"
                                                aria-label={t("Remove entry")}
                                                onClick={() =>
                                                    expertActions.removeHistoryEntry(
                                                        entry.id
                                                    )
                                                }
                                                className="h-6 w-6 text-muted-foreground hover:text-destructive"
                                            >
                                                <Trash2 className="h-3 w-3" />
                                            </Button>
                                        </div>
                                    </div>
                                    {entry.note && (
                                        <p className="text-xs text-muted-foreground whitespace-pre-wrap break-words pt-0.5">
                                            {entry.note}
                                        </p>
                                    )}
                                </CardContent>
                            </Card>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
