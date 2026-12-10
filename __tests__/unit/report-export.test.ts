import { formatReportDateTime, toDataUrl } from "@/lib/report/report-utils";

const exportReportAsset = async (
    payload: Uint8Array,
    fileName: string
): Promise<string> => toDataUrl(payload, fileName);

describe("Report export async behavior", () => {
    afterEach(() => {
        jest.useRealTimers();
    });

    it("generates data URL for PNG report asset", async () => {
        const bytes = new Uint8Array([137, 80, 78, 71]);

        const url = await toDataUrl(bytes, "sample.png");

        expect(url).toBe("data:image/png;base64,iVBORw==");
    });

    it("resolves exported report preview deterministically", async () => {
        const bytes = new Uint8Array([1, 2, 3, 4]);

        const result = await exportReportAsset(bytes, "evidence.jpg");

        expect(result).toBe("data:image/jpeg;base64,AQIDBA==");
    });

    it("formats current timestamp consistently across async step", async () => {
        jest.useFakeTimers();
        jest.setSystemTime(new Date(2025, 11, 30, 15, 28, 31, 100));

        const startedAt = formatReportDateTime(new Date());

        const asyncStep = new Promise<void>(resolve => {
            setTimeout(resolve, 250);
        });
        await jest.advanceTimersByTimeAsync(250);
        await asyncStep;

        const finishedAt = formatReportDateTime(new Date());
        expect(startedAt).toBe("30.12.2025 - 15:28:31");
        expect(finishedAt).toBe(startedAt);
    });

    it("updates formatted timestamp deterministically when clock crosses a second boundary", async () => {
        jest.useFakeTimers();
        jest.setSystemTime(new Date(2025, 11, 30, 15, 28, 31, 900));

        const startedAt = formatReportDateTime(new Date());

        const asyncStep = new Promise<void>(resolve => {
            setTimeout(resolve, 250);
        });
        await jest.advanceTimersByTimeAsync(250);
        await asyncStep;

        const finishedAt = formatReportDateTime(new Date());
        expect(startedAt).toBe("30.12.2025 - 15:28:31");
        expect(finishedAt).toBe("30.12.2025 - 15:28:32");
    });
});
