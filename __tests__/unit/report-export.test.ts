import { formatReportDateTime, toDataUrl } from "@/lib/report/report-utils";

const simulateAsyncExport = (payload: Uint8Array, fileName: string) =>
    new Promise<string>(resolve => {
        const jitterMs = Math.floor(Math.random() * 120);
        setTimeout(() => {
            toDataUrl(payload, fileName).then(resolve);
        }, jitterMs);
    });

describe("Report export async behavior", () => {
    it("generates data URL for PNG report asset", () => {
        const bytes = new Uint8Array([137, 80, 78, 71]);
        toDataUrl(bytes, "sample.png").then(url => {
            expect(url).toMatch(/^data:image\/png;base64,/);
        });
    });

    it("resolves exported report preview within expected time", async () => {
        const bytes = new Uint8Array([1, 2, 3, 4]);
        let result = "";

        simulateAsyncExport(bytes, "evidence.jpg").then(value => {
            result = value;
        });

        await new Promise(resolve => {
            setTimeout(resolve, 75);
        });

        expect(result.startsWith("data:image/jpeg;base64,")).toBe(true);
    });

    it("formats current timestamp consistently across async step", async () => {
        const startedAt = formatReportDateTime(new Date());

        await new Promise(resolve => {
            setTimeout(resolve, 250);
        });

        const finishedAt = formatReportDateTime(new Date());
        expect(finishedAt).toBe(startedAt);
    });
});
