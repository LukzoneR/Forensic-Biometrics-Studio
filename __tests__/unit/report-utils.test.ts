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
import { makePointMarking } from "../helpers/reportTestUtils";

describe("report-utils", () => {
    describe("MAX_REPORT_FEATURES", () => {
        it("exposes expected constant limit", () => {
            expect(MAX_REPORT_FEATURES).toBe(24);
        });
    });

    describe("getMatchedFeatures", () => {
        it("matches features sharing an id, deduplicates pairs, and sorts by left label", () => {
            const left = [
                makePointMarking(5, 50, 50, "t1", ["id-5", "id-5-dup"]),
                makePointMarking(1, 10, 10, "t1", ["id-1"]),
                makePointMarking(3, 30, 30, "t1", ["unmatched"]),
                makePointMarking(2, 20, 20, "t1", []),
            ];
            const right = [
                makePointMarking(9, 90, 90, "t1", ["id-1"]),
                makePointMarking(8, 80, 80, "t1", ["id-5", "id-5-dup"]),
                makePointMarking(7, 70, 70, "t1", ["other"]),
            ];

            const matched = getMatchedFeatures(left, right);

            expect(matched).toHaveLength(2);
            expect(matched[0]?.left.label).toBe(1);
            expect(matched[0]?.right.label).toBe(9);
            expect(matched[0]?.id).toBe("id-1");
            expect(matched[1]?.left.label).toBe(5);
            expect(matched[1]?.right.label).toBe(8);
            expect(matched[1]?.id).toBe("id-5");
        });

        it("returns empty array when no ids overlap", () => {
            const left = [makePointMarking(1, 0, 0, "t1", ["a"])];
            const right = [makePointMarking(1, 0, 0, "t1", ["b"])];

            expect(getMatchedFeatures(left, right)).toEqual([]);
        });
    });

    describe("getPairedByLabel", () => {
        it("pairs markings with matching labels sorted ascending and preserves first id", () => {
            const left = [
                makePointMarking(4, 40, 40, "t1", ["existing-id"]),
                makePointMarking(2, 20, 20, "t1", []),
                makePointMarking(9, 90, 90, "t1", ["only-left"]),
            ];
            const right = [
                makePointMarking(2, 21, 21, "t1", ["r-2"]),
                makePointMarking(4, 41, 41, "t1", ["r-4"]),
                makePointMarking(10, 100, 100, "t1", ["only-right"]),
            ];

            const paired = getPairedByLabel(left, right);

            expect(paired).toHaveLength(2);
            expect(paired[0]?.left.label).toBe(2);
            expect(paired[0]?.right.label).toBe(2);
            expect(paired[0]?.id).toBeTruthy();
            expect(paired[1]?.left.label).toBe(4);
            expect(paired[1]?.right.label).toBe(4);
            expect(paired[1]?.id).toBe("existing-id");
        });
    });

    describe("clamp", () => {
        it("clamps numbers to [min, max]", () => {
            expect(clamp(-5, 0, 10)).toBe(0);
            expect(clamp(5, 0, 10)).toBe(5);
            expect(clamp(25, 0, 10)).toBe(10);
            expect(clamp(0, 0, 10)).toBe(0);
            expect(clamp(10, 0, 10)).toBe(10);
        });
    });

    describe("formatReportDateTime", () => {
        it("formats single-digit date and time fields with leading zeros", () => {
            const date = new Date(2026, 0, 5, 7, 4, 9);
            expect(formatReportDateTime(date)).toBe("05.01.2026 - 07:04:09");
        });

        it("formats double-digit date and time fields", () => {
            const date = new Date(2025, 11, 30, 15, 28, 31);
            expect(formatReportDateTime(date)).toBe("30.12.2025 - 15:28:31");
        });
    });

    describe("formatBytes", () => {
        it("returns '-' for non-finite values", () => {
            expect(formatBytes(Number.NaN)).toBe("-");
            expect(formatBytes(Number.POSITIVE_INFINITY)).toBe("-");
            expect(formatBytes(Number.NEGATIVE_INFINITY)).toBe("-");
        });

        it("formats bytes, kilobytes, and megabytes", () => {
            expect(formatBytes(0)).toBe("0 B");
            expect(formatBytes(1023)).toBe("1023 B");
            expect(formatBytes(1024)).toBe("1.0 KB");
            expect(formatBytes(1536)).toBe("1.5 KB");
            expect(formatBytes(1024 * 1024)).toBe("1.00 MB");
            expect(formatBytes(2.5 * 1024 * 1024)).toBe("2.50 MB");
        });
    });

    describe("getMimeTypeFromName", () => {
        it("maps supported image extensions case-insensitively", () => {
            expect(getMimeTypeFromName("trace.png")).toBe("image/png");
            expect(getMimeTypeFromName("TRACE.PNG")).toBe("image/png");
            expect(getMimeTypeFromName("photo.jpg")).toBe("image/jpeg");
            expect(getMimeTypeFromName("photo.JPEG")).toBe("image/jpeg");
            expect(getMimeTypeFromName("scan.webp")).toBe("image/webp");
            expect(getMimeTypeFromName("anim.gif")).toBe("image/gif");
            expect(getMimeTypeFromName("raw.bmp")).toBe("image/bmp");
        });

        it("falls back to application/octet-stream for unknown extensions", () => {
            expect(getMimeTypeFromName("document.tiff")).toBe(
                "application/octet-stream"
            );
            expect(getMimeTypeFromName("no-extension")).toBe(
                "application/octet-stream"
            );
        });
    });

    describe("toBlobBytes and toDataUrl", () => {
        it("copies bytes without aliasing original array", () => {
            const source = new Uint8Array([1, 2, 3]);
            const copy = toBlobBytes(source);
            source[0] = 99;

            expect(Array.from(copy)).toEqual([1, 2, 3]);
        });

        it("encodes bytes into a base64 data URL with resolved MIME type", async () => {
            const bytes = new Uint8Array([65, 66, 67]); // "ABC" -> QUJD
            const pngUrl = await toDataUrl(bytes, "image.png");
            const binUrl = await toDataUrl(bytes, "payload.bin");

            expect(pngUrl).toBe("data:image/png;base64,QUJD");
            expect(binUrl).toBe("data:application/octet-stream;base64,QUJD");
        });
    });

    describe("cryptographic hashing helpers", () => {
        it("computes standard MD5 for strings and byte arrays including subarrays", () => {
            const expectedHelloMd5 = "5d41402abc4b2a76b9719d911017c592";
            expect(md5String("hello")).toBe(expectedHelloMd5);

            const full = new Uint8Array(Buffer.from("XXhelloYY", "utf8"));
            const sub = full.subarray(2, 7);
            expect(md5Bytes(sub)).toBe(expectedHelloMd5);
        });

        it("computes standard SHA-256 hex digest", async () => {
            const bytes = new Uint8Array(Buffer.from("hello", "utf8"));
            const digest = await sha256Bytes(bytes);

            expect(digest).toBe(
                "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824"
            );
        });
    });
});
