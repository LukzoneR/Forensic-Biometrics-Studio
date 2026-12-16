import { useTranslation } from "react-i18next";
import { CONFIDENCE_LEVELS, ConfidenceLevel } from "@/lib/expert-metadata";
import { cn } from "@/lib/utils/shadcn";

interface ConfidenceLevelSelectorProps {
    labelId: string;
    value: ConfidenceLevel;
    onChange: (level: ConfidenceLevel) => void;
    hasError?: boolean;
}

const CONFIDENCE_LABEL_KEYS: Record<
    ConfidenceLevel,
    | "Confidence level 1"
    | "Confidence level 2"
    | "Confidence level 3"
    | "Confidence level 4"
    | "Confidence level 5"
> = {
    1: "Confidence level 1",
    2: "Confidence level 2",
    3: "Confidence level 3",
    4: "Confidence level 4",
    5: "Confidence level 5",
};

export function ConfidenceLevelSelector({
    labelId,
    value,
    onChange,
    hasError = false,
}: ConfidenceLevelSelectorProps) {
    const { t } = useTranslation();

    const getLevelLabel = (level: ConfidenceLevel): string => {
        switch (level) {
            case 1:
                return t(CONFIDENCE_LABEL_KEYS[1]);
            case 2:
                return t(CONFIDENCE_LABEL_KEYS[2]);
            case 3:
                return t(CONFIDENCE_LABEL_KEYS[3]);
            case 4:
                return t(CONFIDENCE_LABEL_KEYS[4]);
            case 5:
                return t(CONFIDENCE_LABEL_KEYS[5]);
            default:
                return "";
        }
    };

    return (
        <div className="flex flex-col gap-1 w-full min-w-0">
            <div
                role="radiogroup"
                aria-labelledby={labelId}
                className={cn(
                    "grid grid-cols-5 gap-1 rounded-md w-full min-w-0",
                    hasError && "ring-1 ring-destructive p-0.5"
                )}
            >
                {CONFIDENCE_LEVELS.map(level => {
                    const isSelected = value === level;
                    const levelLabel = getLevelLabel(level);

                    return (
                        <button
                            key={level}
                            type="button"
                            role="radio"
                            aria-checked={isSelected}
                            aria-label={`${level} - ${levelLabel}`}
                            title={`${level} — ${levelLabel}`}
                            onClick={() => onChange(level)}
                            className={cn(
                                "h-8 rounded-md border text-xs transition-colors min-w-0 w-full flex items-center justify-center",
                                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                                isSelected
                                    ? "bg-foreground text-background border-foreground font-semibold shadow-sm"
                                    : "bg-background text-foreground border-input hover:bg-muted/80 font-medium"
                            )}
                        >
                            {level}
                        </button>
                    );
                })}
            </div>
            <span className="text-[11px] text-muted-foreground truncate">
                {value}/5 &mdash; {getLevelLabel(value)}
            </span>
        </div>
    );
}
