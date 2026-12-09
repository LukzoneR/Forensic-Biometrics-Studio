import { formatReportDateTime, toDataUrl } from "@/lib/report/report-utils";

const simulateAsyncExport = (
    payload: Uint8Array,
    fileName: string,
    delayMs = 20
) =>
    new Promise<string>((resolve, reject) => {
        setTimeout(() => {
            toDataUrl(payload, fileName).then(resolve, reject);
        }, delayMs);
    });

describe("Report export async behavior", () => {
    it("generates data URL for PNG report asset", async () => {
        const bytes = new Uint8Array([137, 80, 78, 71]);
        const url = await toDataUrl(bytes, "sample.png");
        expect(url).toMatch(/^data:image\/png;base64,/);
    });

    it("resolves exported report preview reliably after async delay", async () => {
        const bytes = new Uint8Array([1, 2, 3, 4]);
        const result = await simulateAsyncExport(bytes, "evidence.jpg", 10);

        expect(result.startsWith("data:image/jpeg;base64,")).toBe(true);
    });

    it("formats current timestamp consistently across async step with frozen clock", async () => {
        jest.useFakeTimers();
        try {
            jest.setSystemTime(new Date(2026, 11, 9, 14, 30, 59));
            const startedAt = formatReportDateTime(new Date());

            const delayedTimestampPromise = new Promise<string>(resolve => {
                setTimeout(() => {
                    resolve(formatReportDateTime(new Date()));
                }, 250);
            });

            jest.advanceTimersByTime(250);
            const finishedAt = await delayedTimestampPromise;

            expect(startedAt).toBe("09.12.2026 - 14:30:59");
            expect(finishedAt).toBe(startedAt);
        } finally {
            jest.useRealTimers();
        }
    });
});
