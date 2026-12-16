import { useTranslation } from "react-i18next";
import { History, RotateCcw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { VerificationHistoryEntry } from "@/lib/expert-metadata";

interface VerificationHistoryListProps {
    entries: VerificationHistoryEntry[];
    onLoadEntry: (entry: VerificationHistoryEntry) => void;
    onRemoveEntry: (entryId: string) => void;
    onClearHistory: () => void;
}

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

export function VerificationHistoryList({
    entries,
    onLoadEntry,
    onRemoveEntry,
    onClearHistory,
}: VerificationHistoryListProps) {
    const { t } = useTranslation();
    const reversedEntries = [...entries].reverse();

    return (
        <div className="flex flex-col gap-2 min-w-0">
            <div className="flex items-center justify-between gap-2 flex-wrap min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground min-w-0 truncate">
                    <History
                        className="h-3.5 w-3.5 shrink-0"
                        aria-hidden="true"
                    />
                    <span className="truncate">
                        {t("Verification history")} ({entries.length})
                    </span>
                </div>
                {entries.length > 0 && (
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 px-2 text-xs text-muted-foreground hover:text-destructive shrink-0"
                        onClick={onClearHistory}
                    >
                        {t("Clear history")}
                    </Button>
                )}
            </div>

            {reversedEntries.length === 0 ? (
                <div className="rounded-md border border-dashed border-border/60 bg-background/50 px-3 py-4 text-center text-xs text-muted-foreground">
                    {t("No verification history yet")}
                </div>
            ) : (
                <ul className="flex flex-col gap-1.5 min-w-0">
                    {reversedEntries.map(entry => (
                        <li
                            key={entry.id}
                            className="rounded-md border border-border/60 bg-background/80 p-2 text-xs text-foreground shadow-sm min-w-0"
                        >
                            <div className="flex items-start justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0 flex-1">
                                    <span className="font-semibold truncate max-w-[140px] sm:max-w-none">
                                        {entry.expertId}
                                    </span>
                                    <span className="inline-flex items-center rounded border border-border bg-secondary px-1.5 py-0.5 text-[10px] font-semibold text-secondary-foreground tabular-nums shrink-0">
                                        {entry.confidenceLevel}/5
                                    </span>
                                    <span className="text-[11px] text-muted-foreground tabular-nums shrink-0">
                                        {entry.analysisDate}
                                    </span>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        className="h-6 w-6"
                                        title={t("Load entry")}
                                        aria-label={t("Load entry")}
                                        onClick={() => onLoadEntry(entry)}
                                    >
                                        <RotateCcw className="h-3 w-3" />
                                    </Button>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        className="h-6 w-6 text-muted-foreground hover:text-destructive"
                                        title={t("Remove")}
                                        aria-label={t("Remove")}
                                        onClick={() => onRemoveEntry(entry.id)}
                                    >
                                        <Trash2 className="h-3 w-3" />
                                    </Button>
                                </div>
                            </div>

                            {entry.note.length > 0 && (
                                <p className="mt-1 whitespace-pre-wrap break-words text-[11px] text-foreground/90">
                                    {entry.note}
                                </p>
                            )}

                            <div className="mt-1 text-[10px] text-muted-foreground tabular-nums">
                                {formatRecordedAt(entry.recordedAt)}
                            </div>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
