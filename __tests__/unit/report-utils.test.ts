import { PointMarking } from "@/lib/markings/PointMarking";
import {
    MAX_REPORT_FEATURES,
    clamp,
    formatBytes,
    formatReportDateTime,
    getMatchedFeatures,
    getMimeTypeFromName,
    getPairedByLabel,
    md5Bytes,
    md5String,
    sha256Bytes,
    toBlobBytes,
    toDataUrl,
} from "@/lib/report/report-utils";

const TYPE_ID = "type-1";

describe("report-utils", () => {
    describe("MAX_REPORT_FEATURES", () => {
        it("exposes expected upper bound constant", () => {
            expect(MAX_REPORT_FEATURES).toBe(24);
        });
    });

    describe("getMatchedFeatures", () => {
        it("matches markings sharing any id, deduplicates pairs, and sorts by left label", () => {
            const left3 = new PointMarking(3, { x: 30, y: 30 }, TYPE_ID, [
                "id-a",
                "id-b",
            ]);
            const left1 = new PointMarking(1, { x: 10, y: 10 }, TYPE_ID, [
                "id-c",
            ]);
            const leftUnmatched = new PointMarking(
                2,
                { x: 20, y: 20 },
                TYPE_ID,
                ["id-only-left"]
            );

            const rightFor3 = new PointMarking(9, { x: 35, y: 35 }, TYPE_ID, [
                "id-a",
                "id-b",
            ]);
            const rightFor1 = new PointMarking(4, { x: 15, y: 15 }, TYPE_ID, [
                "id-c",
            ]);
            const rightUnmatched = new PointMarking(
                5,
                { x: 50, y: 50 },
                TYPE_ID,
                ["id-only-right"]
            );

            const matched = getMatchedFeatures(
                [left3, left1, leftUnmatched],
                [rightFor3, rightFor1, rightUnmatched]
            );

            expect(matched).toHaveLength(2);
            expect(matched[0]?.left.label).toBe(1);
            expect(matched[0]?.right.label).toBe(4);
            expect(matched[0]?.id).toBe("id-c");
            expect(matched[1]?.left.label).toBe(3);
            expect(matched[1]?.right.label).toBe(9);
            expect(matched[1]?.id).toBe("id-a");
        });

        it("returns empty array when inputs are empty or share no ids", () => {
            expect(getMatchedFeatures([], [])).toEqual([]);
            const l = new PointMarking(1, { x: 1, y: 2 }, TYPE_ID, ["left-1"]);
            const r = new PointMarking(1, { x: 3, y: 4 }, TYPE_ID, ["right-1"]);
            expect(getMatchedFeatures([l], [r])).toEqual([]);
        });
    });

    describe("getPairedByLabel", () => {
        it("pairs markings with identical labels regardless of ids and sorts ascending", () => {
            const left5 = new PointMarking(5, { x: 50, y: 50 }, TYPE_ID, [
                "l-5",
            ]);
            const left2 = new PointMarking(2, { x: 20, y: 20 }, TYPE_ID, [
                "l-2",
            ]);
            const left7 = new PointMarking(7, { x: 70, y: 70 }, TYPE_ID, [
                "l-7",
            ]);

            const right2 = new PointMarking(2, { x: 21, y: 21 }, TYPE_ID, [
                "r-2",
            ]);
            const right5 = new PointMarking(5, { x: 51, y: 51 }, TYPE_ID, [
                "r-5",
            ]);

            const paired = getPairedByLabel(
                [left5, left2, left7],
                [right2, right5]
            );

            expect(paired).toHaveLength(2);
            expect(paired[0]?.left.label).toBe(2);
            expect(paired[0]?.right.label).toBe(2);
            expect(paired[0]?.id).toBe("l-2");
            expect(paired[1]?.left.label).toBe(5);
            expect(paired[1]?.right.label).toBe(5);
            expect(paired[1]?.id).toBe("l-5");
        });

        it("generates fallback id when left marking has empty ids array", () => {
            const left = new PointMarking(1, { x: 1, y: 1 }, TYPE_ID);
            left.ids = [];
            const right = new PointMarking(1, { x: 2, y: 2 }, TYPE_ID);

            const paired = getPairedByLabel([left], [right]);

            expect(paired).toHaveLength(1);
            expect(paired[0]?.id.length).toBeGreaterThan(0);
        });
    });

    describe("clamp", () => {
        it("clamps values below min, inside range, and above max", () => {
            expect(clamp(-10, 0, 100)).toBe(0);
            expect(clamp(42, 0, 100)).toBe(42);
            expect(clamp(150, 0, 100)).toBe(100);
            expect(clamp(5, 5, 5)).toBe(5);
        });
    });

    describe("formatReportDateTime", () => {
        it("zero-pads single-digit date and time components", () => {
            const date = new Date(2025, 0, 5, 7, 3, 9);
            expect(formatReportDateTime(date)).toBe("05.01.2025 - 07:03:09");
        });

        it("formats double-digit date and end-of-day time accurately", () => {
            const date = new Date(2026, 11, 31, 23, 59, 58);
            expect(formatReportDateTime(date)).toBe("31.12.2026 - 23:59:58");
        });
    });

    describe("formatBytes", () => {
        it("formats bytes, kilobytes, and megabytes with expected precision", () => {
            expect(formatBytes(0)).toBe("0 B");
            expect(formatBytes(512)).toBe("512 B");
            expect(formatBytes(1023)).toBe("1023 B");
            expect(formatBytes(1024)).toBe("1.0 KB");
            expect(formatBytes(1536)).toBe("1.5 KB");
            expect(formatBytes(1024 * 1024)).toBe("1.00 MB");
            expect(formatBytes(2.5 * 1024 * 1024)).toBe("2.50 MB");
        });

        it("returns dash for non-finite values", () => {
            expect(formatBytes(Number.NaN)).toBe("-");
            expect(formatBytes(Number.POSITIVE_INFINITY)).toBe("-");
            expect(formatBytes(Number.NEGATIVE_INFINITY)).toBe("-");
        });
    });

    describe("getMimeTypeFromName", () => {
        it.each([
            ["trace.png", "image/png"],
            ["TRACE.PNG", "image/png"],
            ["scan.jpg", "image/jpeg"],
            ["scan.JPEG", "image/jpeg"],
            ["sample.webp", "image/webp"],
            ["anim.gif", "image/gif"],
            ["raw.bmp", "image/bmp"],
            ["document.pdf", "application/octet-stream"],
            ["noextension", "application/octet-stream"],
        ])("maps %s to %s", (fileName, expectedMime) => {
            expect(getMimeTypeFromName(fileName)).toBe(expectedMime);
        });
    });

    describe("toBlobBytes and toDataUrl", () => {
        it("creates an independent copy of Uint8Array including subarray views", () => {
            const source = new Uint8Array([10, 20, 30, 40, 50]);
            const slice = source.subarray(1, 4);
            const copied = toBlobBytes(slice);

            expect(Array.from(copied)).toEqual([20, 30, 40]);
            copied[0] = 99;
            expect(source[1]).toBe(20);
        });

        it("encodes bytes into a data URL with inferred MIME type", async () => {
            const payload = new Uint8Array([72, 105]);
            const pngUrl = await toDataUrl(payload, "hi.png");
            const fallbackUrl = await toDataUrl(payload, "hi.bin");

            expect(pngUrl).toBe("data:image/png;base64,SGk=");
            expect(fallbackUrl).toBe(
                "data:application/octet-stream;base64,SGk="
            );
        });
    });

    describe("checksums (md5String, md5Bytes, sha256Bytes)", () => {
        const toUtf8Bytes = (text: string) =>
            Uint8Array.from(Buffer.from(text, "utf8"));

        it("computes standard MD5 hash for strings and byte buffers", () => {
            const expectedHelloMd5 = "5d41402abc4b2a76b9719d911017c592";
            expect(md5String("hello")).toBe(expectedHelloMd5);

            const bytes = toUtf8Bytes("hello");
            expect(md5Bytes(bytes)).toBe(expectedHelloMd5);
        });

        it("respects byteOffset and byteLength when hashing a Uint8Array subarray", () => {
            const wrapped = toUtf8Bytes("XXhelloYY");
            const sub = wrapped.subarray(2, 7);

            expect(md5Bytes(sub)).toBe(md5String("hello"));
        });

        it("computes standard SHA-256 hex digest for byte arrays", async () => {
            const bytes = toUtf8Bytes("hello");
            const digest = await sha256Bytes(bytes);

            expect(digest).toBe(
                "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824"
            );
            expect(digest).toHaveLength(64);
        });
    });
});
