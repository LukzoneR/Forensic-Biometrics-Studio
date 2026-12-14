import { useEffect, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { ClipboardCheck, History, Save, Trash2, UserCheck } from "lucide-react";
import { useCanvasContext } from "@/components/pixi/canvas/hooks/useCanvasContext";
import { MarkingsStore } from "@/lib/stores/Markings";
import {
    ConfidenceLevel,
    ExpertMetadataInput,
    ExpertMetadataValidationErrors,
} from "@/lib/types/types";
import { CONFIDENCE_LEVELS } from "@/lib/expert-metadata/expertMetadataService";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils/shadcn";

const CONFIDENCE_LABEL_KEYS: Record<ConfidenceLevel, string> = {
    1: "Confidence 1",
    2: "Confidence 2",
    3: "Confidence 3",
    4: "Confidence 4",
    5: "Confidence 5",
};

function formatRecordedAt(isoString: string): string {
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
    const fieldIdPrefix = useId();

    const expertMetadata = MarkingsStore(id).use(state => state.expertMetadata);
    const { actions } = MarkingsStore(id);

    const [formValues, setFormValues] = useState<ExpertMetadataInput>({
        expertIdentifier: expertMetadata.expertIdentifier,
        analysisDate: expertMetadata.analysisDate,
        confidenceLevel: expertMetadata.confidenceLevel,
        note: expertMetadata.note,
    });
    const [errors, setErrors] = useState<ExpertMetadataValidationErrors>({});

    useEffect(() => {
        setFormValues({
            expertIdentifier: expertMetadata.expertIdentifier,
            analysisDate: expertMetadata.analysisDate,
            confidenceLevel: expertMetadata.confidenceLevel,
            note: expertMetadata.note,
        });
        setErrors({});
    }, [
        expertMetadata.expertIdentifier,
        expertMetadata.analysisDate,
        expertMetadata.confidenceLevel,
        expertMetadata.note,
    ]);

    const handleFieldChange = <K extends keyof ExpertMetadataInput>(
        field: K,
        value: ExpertMetadataInput[K]
    ) => {
        setFormValues(prev => ({ ...prev, [field]: value }));
        setErrors(prev => ({ ...prev, [field]: undefined }));
    };

    const handleSaveMetadata = () => {
        const result = actions.expertMetadata.update(formValues);
        setErrors(result.errors);
        if (result.isValid) {
            toast.success(t("Expert metadata saved"));
        }
    };

    const handleRecordVerification = () => {
        const result = actions.expertMetadata.recordVerification(formValues);
        setErrors(result.errors);
        if (result.isValid) {
            toast.success(t("Verification recorded"));
        }
    };

    const handleRemoveEntry = (entryId: string) => {
        actions.expertMetadata.removeVerificationEntry(entryId);
    };

    const handleClearHistory = () => {
        actions.expertMetadata.clearVerificationHistory();
    };

    const expertInputId = `${fieldIdPrefix}-expert-id`;
    const dateInputId = `${fieldIdPrefix}-analysis-date`;
    const noteInputId = `${fieldIdPrefix}-note`;

    const activeConfidenceLabelKey =
        CONFIDENCE_LABEL_KEYS[formValues.confidenceLevel as ConfidenceLevel] ??
        CONFIDENCE_LABEL_KEYS[3];

    return (
        <div className="w-full h-full overflow-auto p-2.5 space-y-3 text-foreground">
            <div className="rounded-lg border border-border bg-card/70 p-3 space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    <UserCheck className="h-3.5 w-3.5" />
                    <span>{t("Expert metadata")}</span>
                </div>

                <div className="space-y-1.5">
                    <Label htmlFor={expertInputId} className="text-xs">
                        {t("Expert name or ID")}
                    </Label>
                    <Input
                        id={expertInputId}
                        variant="outline"
                        className="h-8 text-xs bg-background/80"
                        placeholder={t("Expert identifier placeholder")}
                        value={formValues.expertIdentifier}
                        onChange={e =>
                            handleFieldChange(
                                "expertIdentifier",
                                e.target.value
                            )
                        }
                    />
                    {errors.expertIdentifier && (
                        <p className="text-xs text-destructive">
                            {t(errors.expertIdentifier as never)}
                        </p>
                    )}
                </div>

                <div className="space-y-1.5">
                    <Label htmlFor={dateInputId} className="text-xs">
                        {t("Analysis date")}
                    </Label>
                    <Input
                        id={dateInputId}
                        type="date"
                        variant="outline"
                        className="h-8 text-xs bg-background/80"
                        value={formValues.analysisDate}
                        onChange={e =>
                            handleFieldChange("analysisDate", e.target.value)
                        }
                    />
                    {errors.analysisDate && (
                        <p className="text-xs text-destructive">
                            {t(errors.analysisDate as never)}
                        </p>
                    )}
                </div>

                <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                        <Label className="text-xs">
                            {t("Confidence level")}
                        </Label>
                        <span className="text-xs font-medium text-muted-foreground">
                            {formValues.confidenceLevel}/5 &middot;{" "}
                            {t(activeConfidenceLabelKey as never)}
                        </span>
                    </div>
                    <div
                        className="grid grid-cols-5 gap-1"
                        role="radiogroup"
                        aria-label={t("Confidence level")}
                    >
                        {CONFIDENCE_LEVELS.map(level => {
                            const isSelected =
                                formValues.confidenceLevel === level;
                            return (
                                <Button
                                    key={level}
                                    type="button"
                                    size="sm"
                                    variant={isSelected ? "default" : "outline"}
                                    role="radio"
                                    aria-checked={isSelected}
                                    className={cn(
                                        "h-7 px-0 text-xs font-semibold",
                                        !isSelected &&
                                            "bg-background/60 hover:bg-accent"
                                    )}
                                    onClick={() =>
                                        handleFieldChange(
                                            "confidenceLevel",
                                            level
                                        )
                                    }
                                >
                                    {level}
                                </Button>
                            );
                        })}
                    </div>
                    {errors.confidenceLevel && (
                        <p className="text-xs text-destructive">
                            {t(errors.confidenceLevel as never)}
                        </p>
                    )}
                </div>

                <div className="space-y-1.5">
                    <Label htmlFor={noteInputId} className="text-xs">
                        {t("Note")}
                    </Label>
                    <Textarea
                        id={noteInputId}
                        className="text-xs bg-background/80 min-h-[64px] resize-y"
                        placeholder={t("Expert note placeholder")}
                        value={formValues.note}
                        onChange={e =>
                            handleFieldChange("note", e.target.value)
                        }
                    />
                    {errors.note && (
                        <p className="text-xs text-destructive">
                            {t(errors.note as never)}
                        </p>
                    )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        className="flex-1 gap-1.5 h-8 text-xs"
                        onClick={handleSaveMetadata}
                    >
                        <Save className="h-3.5 w-3.5" />
                        <span>{t("Save metadata")}</span>
                    </Button>
                    <Button
                        type="button"
                        size="sm"
                        variant="default"
                        className="flex-1 gap-1.5 h-8 text-xs"
                        onClick={handleRecordVerification}
                    >
                        <ClipboardCheck className="h-3.5 w-3.5" />
                        <span>{t("Record verification")}</span>
                    </Button>
                </div>
            </div>

            <Separator />

            <div className="space-y-2">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        <History className="h-3.5 w-3.5" />
                        <span>
                            {t("Verification history")} (
                            {expertMetadata.verificationHistory.length})
                        </span>
                    </div>
                    {expertMetadata.verificationHistory.length > 0 && (
                        <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-6 px-2 text-xs text-muted-foreground hover:text-destructive"
                            onClick={handleClearHistory}
                        >
                            {t("Clear history")}
                        </Button>
                    )}
                </div>

                {expertMetadata.verificationHistory.length === 0 ? (
                    <p className="rounded-md border border-dashed border-border p-3 text-center text-xs text-muted-foreground">
                        {t("No verification entries yet")}
                    </p>
                ) : (
                    <ul className="space-y-1.5">
                        {expertMetadata.verificationHistory.map(entry => (
                            <li
                                key={entry.id}
                                className="rounded-md border border-border bg-card/50 p-2 text-xs space-y-1"
                            >
                                <div className="flex items-center justify-between gap-2">
                                    <span className="font-semibold truncate">
                                        {entry.expertIdentifier}
                                    </span>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                        <span className="rounded bg-secondary px-1.5 py-0.5 text-[11px] font-medium text-secondary-foreground tabular-nums">
                                            {entry.confidenceLevel}/5
                                        </span>
                                        <Button
                                            type="button"
                                            size="sm-icon"
                                            variant="ghost"
                                            className="text-muted-foreground hover:text-destructive"
                                            aria-label={t("Remove")}
                                            onClick={() =>
                                                handleRemoveEntry(entry.id)
                                            }
                                        >
                                            <Trash2 className="h-3 w-3" />
                                        </Button>
                                    </div>
                                </div>
                                <div className="flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
                                    <span>{entry.analysisDate}</span>
                                    <span>
                                        {formatRecordedAt(entry.recordedAt)}
                                    </span>
                                </div>
                                {entry.note && (
                                    <p className="text-xs text-foreground/90 whitespace-pre-wrap break-words pt-0.5">
                                        {entry.note}
                                    </p>
                                )}
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </div>
    );
}
