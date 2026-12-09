/* eslint-disable max-classes-per-file */
import { PDFDocument } from "pdf-lib";
import * as PIXI from "pixi.js";
import html2canvas from "html2canvas";
import { save } from "@tauri-apps/plugin-dialog";
import { readFile, writeFile } from "@tauri-apps/plugin-fs";
import { getVersion } from "@tauri-apps/api/app";
import { invoke } from "@tauri-apps/api/core";
import i18n from "@/lib/locales/i18n";
import { getCanvas } from "@/components/pixi/canvas/hooks/useCanvas";
import { CANVAS_ID } from "@/components/pixi/canvas/hooks/useCanvasContext";
import { WorkingModeStore } from "@/lib/stores/WorkingMode";
import { WORKING_MODE } from "@/views/selectMode";
import { MarkingsStore } from "@/lib/stores/Markings";
import { GlobalSettingsStore, LANGUAGES } from "@/lib/stores/GlobalSettings";
import { TracingStore } from "@/lib/stores/Tracing/Tracing.store";
import { MARKING_CLASS } from "@/lib/markings/MARKING_CLASS";
import {
    buildReportIdentity,
    createFigurePage,
    createFooter,
    createPage,
    createReportRoot,
    createStyles,
    escapeHtml,
    generateReportPdfWithDialog,
    getImageMeta,
    getSystemId,
    renderPagesToPdf,
} from "@/lib/report/generate-report-pdf";
import {
    TINY_PNG_BYTES,
    TINY_PNG_DATA_URL,
    createIdentityReportT,
    createMockHtml2Canvas,
    installCanvasAndBitmapMocks,
    makeLineMarking,
    makeMarkingType,
    makePointMarking,
    makeRayMarking,
    setStoreMarkingTypes,
    setStoreMarkings,
} from "../helpers/reportTestUtils";

jest.mock("html2canvas", () => ({
    __esModule: true,
    default: jest.fn(),
}));

jest.mock("@tauri-apps/plugin-dialog", () => ({
    save: jest.fn(),
}));

jest.mock("@tauri-apps/plugin-fs", () => ({
    readFile: jest.fn(),
    writeFile: jest.fn(),
}));

jest.mock("@tauri-apps/api/app", () => ({
    getVersion: jest.fn(),
}));

jest.mock("@tauri-apps/api/core", () => ({
    ...jest.requireActual("@tauri-apps/api/core"),
    invoke: jest.fn(),
}));

jest.mock("@/components/pixi/canvas/hooks/useCanvas", () => ({
    getCanvas: jest.fn(),
}));

jest.mock("@/components/pixi/overlays/markings/marking.utils", () => ({
    drawMarking: jest.fn(),
}));

jest.mock("pixi.js", () => {
    class MockSprite {
        name: string | null = null;

        path: string | null = null;

        position = { set: jest.fn() };
    }

    class MockContainer {
        addChild = jest.fn();
    }

    class MockGraphics {
        alpha = 1;

        lineStyle = jest.fn();

        moveTo = jest.fn();

        lineTo = jest.fn();
    }

    class MockApplication {
        stage = new MockContainer();

        renderer = {
            extract: {
                canvas: jest.fn(() => {
                    const canvas = global.document.createElement("canvas");
                    canvas.width = 400;
                    canvas.height = 300;
                    return canvas;
                }),
            },
        };

        destroy = jest.fn();
    }

    return {
        Sprite: MockSprite,
        Container: MockContainer,
        Graphics: MockGraphics,
        Application: MockApplication,
        Texture: { from: jest.fn(() => ({})) },
        LINE_JOIN: { ROUND: "round" },
        LINE_CAP: { ROUND: "round" },
    };
});

const mockHtml2Canvas = html2canvas as unknown as jest.Mock;
const mockSave = save as unknown as jest.Mock;
const mockReadFile = readFile as unknown as jest.Mock;
const mockWriteFile = writeFile as unknown as jest.Mock;
const mockGetVersion = getVersion as unknown as jest.Mock;
const mockInvoke = invoke as unknown as jest.Mock;
const mockGetCanvas = getCanvas as unknown as jest.Mock;

const makeSprite = (name: string, path: string | null) => {
    const sprite = new PIXI.Sprite();
    sprite.name = name;
    (sprite as unknown as { path: string | null }).path = path;
    return sprite;
};

describe("generate-report-pdf helpers and pipeline", () => {
    let restoreCanvasMocks: (() => void) | undefined;

    beforeEach(() => {
        jest.clearAllMocks();
        const mocks = installCanvasAndBitmapMocks(400, 300);
        restoreCanvasMocks = mocks.restore;

        mockHtml2Canvas.mockImplementation(createMockHtml2Canvas());
        mockGetVersion.mockResolvedValue("0.6.12");
        mockInvoke.mockResolvedValue("machine-id-123");
        mockReadFile.mockResolvedValue(TINY_PNG_BYTES);
        mockSave.mockResolvedValue("C:\\reports\\out.pdf");
        mockWriteFile.mockResolvedValue(undefined);

        GlobalSettingsStore.actions.settings.language.setLanguage(
            LANGUAGES.ENGLISH
        );
        GlobalSettingsStore.actions.settings.report.setReportSettings({
            performedBy: "Default Examiner",
            department: "Default Lab",
            addressLine1: "Line 1",
            addressLine2: "Line 2",
            addressLine3: "",
            addressLine4: "",
        });
    });

    afterEach(() => {
        restoreCanvasMocks?.();
        TracingStore(CANVAS_ID.LEFT).getState().clearPaths();
        TracingStore(CANVAS_ID.RIGHT).getState().clearPaths();
        MarkingsStore(CANVAS_ID.LEFT).actions.markings.reset();
        MarkingsStore(CANVAS_ID.RIGHT).actions.markings.reset();
    });

    describe("pure DOM and metadata helpers", () => {
        it("escapes all critical HTML characters", () => {
            expect(escapeHtml(`<script attr="a" 'b'>&</script>`)).toBe(
                "&lt;script attr=&quot;a&quot; &#039;b&#039;&gt;&amp;&lt;/script&gt;"
            );
        });

        it("returns machine id from Tauri invoke and falls back to 'unknown'", async () => {
            expect(await getSystemId()).toBe("machine-id-123");

            mockInvoke.mockResolvedValueOnce("");
            expect(await getSystemId()).toBe("unknown");

            mockInvoke.mockRejectedValueOnce(new Error("ipc error"));
            expect(await getSystemId()).toBe("unknown");
        });

        it("reads image metadata and throws when sprite has no path", async () => {
            const validSprite = makeSprite("left.png", "C:\\img\\left.png");
            const meta = await getImageMeta(validSprite);

            expect(meta.name).toBe("left.png");
            expect(meta.width).toBe(400);
            expect(meta.height).toBe(300);
            expect(meta.sizeBytes).toBe(TINY_PNG_BYTES.byteLength);
            expect(meta.checksum).toMatch(/^[a-f0-9]{32}$/);

            const missingPathSprite = makeSprite("orphan.png", null);
            await expect(getImageMeta(missingPathSprite)).rejects.toThrow(
                "Missing image path for report generation."
            );
        });

        it("builds deterministic report identity with unicode escape decoding and settings fallback", async () => {
            const meta = {
                name: "img.png",
                width: 100,
                height: 100,
                sizeBytes: 64,
                checksum: "abc123",
                bytes: TINY_PNG_BYTES,
            };

            const identityWithOverrides = await buildReportIdentity(
                {
                    reportDateTime: "09.12.2026 - 10:00:00",
                    performedBy: "Jan \\u0141ukasiewicz",
                    department: "Dzia\\u0142 Bada\\u0144",
                    addressLines: ["  ul. Testowa 1  ", "   "],
                },
                meta,
                meta
            );

            expect(identityWithOverrides.reportId).toMatch(/^[a-f0-9]{32}$/);
            expect(identityWithOverrides.performedBy).toBe("Jan Łukasiewicz");
            expect(identityWithOverrides.department).toBe("Dział Badań");
            expect(identityWithOverrides.address).toEqual(["ul. Testowa 1"]);
            expect(identityWithOverrides.appVersion).toBe("0.6.12");

            const identityWithFallback = await buildReportIdentity(
                { reportDateTime: "09.12.2026 - 10:00:00" },
                meta,
                meta
            );

            expect(identityWithFallback.reportId).toBe(
                identityWithOverrides.reportId
            );
            expect(identityWithFallback.performedBy).toBe("Default Examiner");
            expect(identityWithFallback.department).toBe("Default Lab");
            expect(identityWithFallback.address).toEqual(["Line 1", "Line 2"]);
        });

        it("creates report DOM elements with expected structure", () => {
            const tReport = createIdentityReportT();
            const root = createReportRoot();
            const style = createStyles();
            const page = createPage();
            const figure = createFigurePage(
                "Figure 1",
                TINY_PNG_DATA_URL,
                "Image 1:",
                2,
                "rep-42",
                tReport
            );
            const footerHtml = createFooter(3, "rep-42", tReport);

            expect(root.className).toBe("report-root");
            expect(style.tagName).toBe("STYLE");
            expect(style.textContent).toContain(".report-page");
            expect(page.className).toBe("report-page");
            expect(figure.querySelector("img")?.getAttribute("src")).toBe(
                TINY_PNG_DATA_URL
            );
            expect(figure.textContent).toContain("Figure 1");
            expect(figure.textContent).toContain("Page 2");
            expect(footerHtml).toContain("rep-42");
        });
    });

    describe("renderPagesToPdf", () => {
        it("produces a valid multi-page PDF with matching page dimensions and cleans up DOM", async () => {
            const root = createReportRoot();
            const portrait = createPage();
            const landscape = createPage();
            landscape.classList.add("landscape");

            await renderPagesToPdf(
                root,
                [portrait, landscape],
                "Save Report",
                "report-test.pdf"
            );

            expect(document.body.contains(root)).toBe(false);
            expect(mockHtml2Canvas).toHaveBeenCalledTimes(2);
            expect(mockSave).toHaveBeenCalledWith(
                expect.objectContaining({
                    title: "Save Report",
                    defaultPath: "report-test.pdf",
                })
            );
            expect(mockWriteFile).toHaveBeenCalledTimes(1);

            const [, writtenBytes] = mockWriteFile.mock.calls[0] as [
                string,
                Uint8Array,
            ];
            expect(
                Buffer.from(writtenBytes.slice(0, 5)).toString("ascii")
            ).toBe("%PDF-");

            const loadedPdf = await PDFDocument.load(writtenBytes);
            expect(loadedPdf.getPageCount()).toBe(2);
            expect(loadedPdf.getPage(0).getSize()).toEqual({
                width: 794,
                height: 1123,
            });
            expect(loadedPdf.getPage(1).getSize()).toEqual({
                width: 1123,
                height: 794,
            });
        });

        it("skips writing file when user cancels save dialog and still removes DOM root", async () => {
            mockSave.mockResolvedValueOnce(null);
            const root = createReportRoot();
            const page = createPage();

            await renderPagesToPdf(root, [page], "Save", "canceled.pdf");

            expect(mockWriteFile).not.toHaveBeenCalled();
            expect(document.body.contains(root)).toBe(false);
        });
    });

    describe("generateReportPdfWithDialog", () => {
        const baseOptions = {
            includeMatchedOnly: true,
            reportDateTime: "09.12.2026 - 11:22:33",
            reportLanguage: "en",
            performedBy: "Examiner",
            department: "Lab",
            addressLines: ["Addr 1"],
            selectedLabels: [1, 2],
        };

        it("throws when working mode is not FINGERPRINT or SIGNATURE", async () => {
            const consoleErrorSpy = jest
                .spyOn(console, "error")
                .mockImplementation(() => undefined);
            WorkingModeStore.actions.setWorkingMode(WORKING_MODE.SHOEPRINT);

            await expect(
                generateReportPdfWithDialog(baseOptions)
            ).rejects.toThrow(
                "Report failed at check-working-mode: Report generation is available only for fingerprints and signatures."
            );
            consoleErrorSpy.mockRestore();
        });

        it("throws when viewports or sprites are missing", async () => {
            const consoleErrorSpy = jest
                .spyOn(console, "error")
                .mockImplementation(() => undefined);
            WorkingModeStore.actions.setWorkingMode(WORKING_MODE.FINGERPRINT);

            mockGetCanvas.mockReturnValue({ viewport: null });
            await expect(
                generateReportPdfWithDialog(baseOptions)
            ).rejects.toThrow(
                "Report failed at get-viewports: Viewports are not ready."
            );

            mockGetCanvas.mockReturnValue({ viewport: { children: [] } });
            await expect(
                generateReportPdfWithDialog(baseOptions)
            ).rejects.toThrow(
                "Report failed at get-sprites: Load both images before generating the report."
            );
            consoleErrorSpy.mockRestore();
        });

        it("generates chunked overview and rotated detail pages for >12 matched features and restores i18n language", async () => {
            WorkingModeStore.actions.setWorkingMode(WORKING_MODE.FINGERPRINT);
            await i18n.changeLanguage("pl");

            const leftSprite = makeSprite("left.png", "C:\\left.png");
            const rightSprite = makeSprite("right.png", "C:\\right.png");
            mockGetCanvas.mockImplementation((id: string) => ({
                viewport: {
                    children: [
                        id === CANVAS_ID.LEFT ? leftSprite : rightSprite,
                    ],
                },
            }));

            const rayType = makeMarkingType({
                id: "t-ray",
                name: "RidgeEnding",
                displayName: "Ridge ending",
                markingClass: MARKING_CLASS.RAY,
                backgroundColor: "#cc0000",
                textColor: "#ffffff",
            });
            const lineType = makeMarkingType({
                id: "t-line",
                name: "Segment",
                displayName: "Segment",
                markingClass: MARKING_CLASS.LINE_SEGMENT,
            });
            setStoreMarkingTypes([rayType, lineType]);

            // 13 matched features -> 2 chunks (12 + 1):
            // Page 1 (meta) + 4 figures + chunk1(1 overview + 3 detail pages) + chunk2(1 overview + 1 detail page) = 11 pages
            const labels = Array.from({ length: 13 }, (_, idx) => idx + 1);
            const leftMarkings = labels.map(label =>
                label === 1
                    ? makeLineMarking(label, 40, 40, 120, 60, "t-line", [
                          `shared-${label}`,
                      ])
                    : makeRayMarking(
                          label,
                          50 + label * 15,
                          60 + label * 10,
                          0.5,
                          "t-ray",
                          [`shared-${label}`]
                      )
            );
            const rightMarkings = labels.map(label =>
                label === 1
                    ? makeLineMarking(label, 45, 45, 100, 110, "t-line", [
                          `shared-${label}`,
                      ])
                    : makeRayMarking(
                          label,
                          55 + label * 15,
                          65 + label * 10,
                          1.1,
                          "t-ray",
                          [`shared-${label}`]
                      )
            );

            setStoreMarkings(CANVAS_ID.LEFT, leftMarkings);
            setStoreMarkings(CANVAS_ID.RIGHT, rightMarkings);
            TracingStore(CANVAS_ID.LEFT).setState({
                paths: [
                    {
                        id: "trace-1",
                        points: [
                            { x: 10, y: 10 },
                            { x: 30, y: 30 },
                        ],
                        color: "#ff0000",
                        brushSize: 3,
                        opacity: 0.8,
                    },
                ],
            });

            await generateReportPdfWithDialog({
                ...baseOptions,
                reportLanguage: "en",
                selectedLabels: labels,
            });

            expect(i18n.language).toBe("pl");
            expect(mockWriteFile).toHaveBeenCalledTimes(1);

            const [, pdfBytes] = mockWriteFile.mock.calls[0] as [
                string,
                Uint8Array,
            ];
            const pdf = await PDFDocument.load(pdfBytes);
            expect(pdf.getPageCount()).toBe(11);
        });

        it("supports includeMatchedOnly: false by pairing markings by label", async () => {
            WorkingModeStore.actions.setWorkingMode(WORKING_MODE.FINGERPRINT);
            const leftSprite = makeSprite("left.png", "C:\\left.png");
            const rightSprite = makeSprite("right.png", "C:\\right.png");
            mockGetCanvas.mockImplementation((id: string) => ({
                viewport: {
                    children: [
                        id === CANVAS_ID.LEFT ? leftSprite : rightSprite,
                    ],
                },
            }));

            setStoreMarkingTypes([makeMarkingType({ id: "t-pt" })]);
            setStoreMarkings(CANVAS_ID.LEFT, [
                makePointMarking(1, 100, 100, "t-pt", ["left-only-id"]),
            ]);
            setStoreMarkings(CANVAS_ID.RIGHT, [
                makePointMarking(1, 120, 110, "t-pt", ["right-only-id"]),
            ]);

            await generateReportPdfWithDialog({
                ...baseOptions,
                includeMatchedOnly: false,
                selectedLabels: [1],
            });

            // 1 meta + 4 figures + 1 overview + 1 detail = 7 pages
            const [, pdfBytes] = mockWriteFile.mock.calls[0] as [
                string,
                Uint8Array,
            ];
            const pdf = await PDFDocument.load(pdfBytes);
            expect(pdf.getPageCount()).toBe(7);
        });
    });
});
