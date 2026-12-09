/* eslint-disable max-classes-per-file */
import * as PIXI from "pixi.js";
import { PDFDocument } from "pdf-lib";
import html2canvas from "html2canvas";
import { save } from "@tauri-apps/plugin-dialog";
import { readFile, writeFile } from "@tauri-apps/plugin-fs";
import { getVersion } from "@tauri-apps/api/app";
import { invoke } from "@tauri-apps/api/core";
import { getCanvas } from "@/components/pixi/canvas/hooks/useCanvas";
import { CANVAS_ID } from "@/components/pixi/canvas/hooks/useCanvasContext";
import { WorkingModeStore } from "@/lib/stores/WorkingMode";
import { MarkingsStore } from "@/lib/stores/Markings";
import { ShoeprintComparisonStore } from "@/lib/stores/ShoeprintComparison";
import { WORKING_MODE } from "@/views/selectMode";
import { MARKING_CLASS } from "@/lib/markings/MARKING_CLASS";
import {
    createCategoryPages,
    createFigurePage,
    createFooter,
    createPage,
    createReportRoot,
    createStyles,
    ensureImagesLoaded,
    escapeHtml,
    groupPairedByPrefix,
    resolveFeatureTypeName,
    toCssColor,
} from "@/lib/report/shoeprint/page-builders";
import {
    cropCanvas,
    getImageMeta,
    getMarkingCenter,
    getMarkingExtent,
    getSpritePath,
} from "@/lib/report/shoeprint/render-utils";
import { createOverviewCalloutImage } from "@/lib/report/shoeprint/callout-placement";
import { createComparisonPages } from "@/lib/report/shoeprint/comparison-pages";
import { generateShoeprintReportPdfWithDialog } from "@/lib/report/generate-report-shoeprint-pdf";
import {
    PREFIX_GROUP,
    PREFIX_PATTERN,
    PREFIX_UNIQUE,
} from "@/lib/report/shoeprint/types";
import {
    TINY_PNG_BYTES,
    TINY_PNG_DATA_URL,
    createIdentityKeywordsT,
    createIdentityReportT,
    createMockHtml2Canvas,
    installCanvasAndBitmapMocks,
    makeLineMarking,
    makeMarkingType,
    makePointMarking,
    makeShoeprintComparisonRun,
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
    };
});

const mockHtml2Canvas = html2canvas as unknown as jest.Mock;
const mockSave = save as unknown as jest.Mock;
const mockReadFile = readFile as unknown as jest.Mock;
const mockWriteFile = writeFile as unknown as jest.Mock;
const mockGetVersion = getVersion as unknown as jest.Mock;
const mockInvoke = invoke as unknown as jest.Mock;
const mockGetCanvas = getCanvas as unknown as jest.Mock;

const tReport = createIdentityReportT();
const tKeywords = createIdentityKeywordsT();

const makeSprite = (name: string, path: string | null) => {
    const sprite = new PIXI.Sprite();
    sprite.name = name;
    (sprite as unknown as { path: string | null }).path = path;
    return sprite;
};

describe("shoeprint report submodules and pipeline", () => {
    let restoreCanvasMocks: (() => void) | undefined;
    let getContextSpy: jest.SpyInstance;

    beforeEach(() => {
        jest.clearAllMocks();
        const mocks = installCanvasAndBitmapMocks(400, 300);
        restoreCanvasMocks = mocks.restore;
        getContextSpy = mocks.getContextSpy;

        mockHtml2Canvas.mockImplementation(createMockHtml2Canvas());
        mockGetVersion.mockResolvedValue("0.6.12");
        mockInvoke.mockResolvedValue("shoeprint-machine-id");
        mockReadFile.mockResolvedValue(TINY_PNG_BYTES);
        mockSave.mockResolvedValue("C:\\reports\\shoeprint.pdf");
        mockWriteFile.mockResolvedValue(undefined);
    });

    afterEach(() => {
        restoreCanvasMocks?.();
        MarkingsStore(CANVAS_ID.LEFT).actions.markings.reset();
        MarkingsStore(CANVAS_ID.RIGHT).actions.markings.reset();
        ShoeprintComparisonStore.actions.clearResult();
    });

    describe("page-builders", () => {
        it("converts numeric and string values to CSS colors with fallback", () => {
            expect(toCssColor(0xff00aa, "#000000")).toBe("#ff00aa");
            expect(toCssColor(0x00000f, "#000000")).toBe("#00000f");
            expect(toCssColor("#2ecc71", "#000000")).toBe("#2ecc71");
            expect(toCssColor("   ", "#123456")).toBe("#123456");
            expect(toCssColor(Number.NaN, "#abcdef")).toBe("#abcdef");
            expect(toCssColor(null, "#abcdef")).toBe("#abcdef");
        });

        it("escapes HTML and resolves feature type names", () => {
            expect(escapeHtml(`A & <B> "C" 'D'`)).toBe(
                "A &amp; &lt;B&gt; &quot;C&quot; &#039;D&#039;"
            );
            expect(resolveFeatureTypeName(undefined, tReport)).toBe("-");
            expect(
                resolveFeatureTypeName(
                    makeMarkingType({
                        displayName: "U: Cut",
                        name: "Cut",
                    }),
                    tReport
                )
            ).toBe("U: Cut");
            expect(
                resolveFeatureTypeName(
                    makeMarkingType({
                        displayName: "   ",
                        name: "FallbackName",
                    }),
                    tReport
                )
            ).toBe("FallbackName");
        });

        it("builds page DOM primitives, figures, footers, and styles", () => {
            expect(createPage().className).toBe("report-page");
            expect(createReportRoot().className).toBe("report-root");
            expect(createStyles().textContent).toContain(".overview-grid");
            expect(createFooter(4, "id-9", tReport)).toContain("Page 4");

            const fig = createFigurePage(
                "Fig caption",
                TINY_PNG_DATA_URL,
                "Image 1:",
                2,
                "id-9",
                tReport
            );
            expect(fig.querySelector("img")?.getAttribute("src")).toBe(
                TINY_PNG_DATA_URL
            );
            expect(fig.textContent).toContain("Fig caption");
        });

        it("groups paired features by prefix and creates category pages", async () => {
            const pType = makeMarkingType({
                id: "t-p",
                displayName: "P: Herringbone",
                category: WORKING_MODE.SHOEPRINT,
            });
            const gType = makeMarkingType({
                id: "t-g",
                displayName: "G: Wear zone",
                category: WORKING_MODE.SHOEPRINT,
            });
            const uType = makeMarkingType({
                id: "t-u",
                displayName: "U: Scratch",
                category: WORKING_MODE.SHOEPRINT,
            });

            const pairs = [
                {
                    id: "1",
                    left: makePointMarking(1, 10, 10, "t-p"),
                    right: makePointMarking(1, 12, 12, "t-p"),
                },
                {
                    id: "2",
                    left: makePointMarking(2, 20, 20, "t-p"),
                    right: makePointMarking(2, 22, 22, "t-p"),
                },
                {
                    id: "3",
                    left: makePointMarking(3, 30, 30, "t-g"),
                    right: makePointMarking(3, 32, 32, "t-g"),
                },
                {
                    id: "4",
                    left: makePointMarking(4, 40, 40, "t-u"),
                    right: makePointMarking(4, 42, 42, "t-u"),
                },
            ];

            const patternGrouped = groupPairedByPrefix(
                pairs,
                [pType, gType, uType],
                PREFIX_PATTERN
            );
            const groupGrouped = groupPairedByPrefix(
                pairs,
                [pType, gType, uType],
                PREFIX_GROUP
            );
            const uniqueGrouped = groupPairedByPrefix(
                pairs,
                [pType, gType, uType],
                PREFIX_UNIQUE
            );

            expect(patternGrouped.get("t-p")?.pairs).toHaveLength(2);
            expect(groupGrouped.get("t-g")?.pairs).toHaveLength(1);
            expect(uniqueGrouped.get("t-u")?.pairs).toHaveLength(1);

            const meta = {
                name: "shoe.png",
                width: 400,
                height: 300,
                sizeBytes: TINY_PNG_BYTES.byteLength,
                checksum: "hash",
                bytes: TINY_PNG_BYTES,
            };

            const pages = await createCategoryPages(
                patternGrouped,
                meta,
                meta,
                [pType, gType, uType],
                "Pattern features",
                6,
                "rep-1",
                tReport
            );

            expect(pages).toHaveLength(1);
            expect(pages[0]?.textContent).toContain("Pattern features");
            expect(pages[0]?.textContent).toContain("P: Herringbone");
            expect(pages[0]?.textContent).toContain("Page 6");
        });

        it("resolves ensureImagesLoaded for complete and pending images", async () => {
            const container = document.createElement("div");
            const completeImg = document.createElement("img");
            Object.defineProperty(completeImg, "complete", { value: true });

            const pendingImg = document.createElement("img");
            Object.defineProperty(pendingImg, "complete", { value: false });

            container.appendChild(completeImg);
            container.appendChild(pendingImg);

            const promise = ensureImagesLoaded(container);
            pendingImg.dispatchEvent(new Event("load"));
            await expect(promise).resolves.toBeUndefined();
        });
    });

    describe("render-utils", () => {
        it("reads sprite path and SHA-256 image meta", async () => {
            const sprite = makeSprite("q.png", "C:\\q.png");
            expect(getSpritePath(sprite)).toBe("C:\\q.png");

            const meta = await getImageMeta(sprite);
            expect(meta.name).toBe("q.png");
            expect(meta.checksum).toMatch(/^[a-f0-9]{64}$/);

            await expect(
                getImageMeta(makeSprite("no-path.png", null))
            ).rejects.toThrow("Missing image path for report generation.");
        });

        it("computes marking center and extent for point vs endpoint markings", () => {
            const point = makePointMarking(1, 50, 80);
            expect(getMarkingCenter(point)).toEqual({ x: 50, y: 80 });
            expect(getMarkingExtent(point)).toBe(20);

            const line = makeLineMarking(2, 10, 20, 90, 60);
            expect(getMarkingCenter(line)).toEqual({ x: 50, y: 40 });
            expect(getMarkingExtent(line)).toBe(80);
        });

        it("crops canvas around center with boundary clamping and throws if 2d context missing", () => {
            const source = document.createElement("canvas");
            source.width = 400;
            source.height = 300;

            const cropped = cropCanvas(source, 10, 10, 100);
            expect(cropped.width).toBe(100);
            expect(cropped.height).toBe(100);

            getContextSpy.mockReturnValueOnce(null);
            expect(() => cropCanvas(source, 50, 50, 80)).toThrow(
                "Failed to create canvas context."
            );
        });
    });

    describe("callout-placement", () => {
        it("renders overview callout image for 0 features and clustered multi-side features", async () => {
            const emptyUrl = await createOverviewCalloutImage(
                TINY_PNG_BYTES,
                []
            );
            expect(emptyUrl).toBe(TINY_PNG_DATA_URL);

            const features = [
                makePointMarking(1, 20, 20),
                makePointMarking(2, 24, 24),
                makePointMarking(3, 380, 20),
                makePointMarking(4, 380, 280),
                makePointMarking(5, 20, 280),
                makePointMarking(6, 200, 150),
                makePointMarking(7, 205, 155),
                makePointMarking(8, 210, 160),
                makePointMarking(9, 215, 165),
                makePointMarking(10, 220, 170),
            ];
            const calloutUrl = await createOverviewCalloutImage(
                TINY_PNG_BYTES,
                features,
                "#2ecc71"
            );
            expect(calloutUrl).toBe(TINY_PNG_DATA_URL);
        });
    });

    describe("comparison-pages", () => {
        it("renders calibrated mm distances and plot figure page", () => {
            const run = makeShoeprintComparisonRun();
            const pages = createComparisonPages(
                run,
                10,
                "rep-cmp",
                tReport,
                tKeywords
            );

            expect(pages).toHaveLength(2);
            expect(pages[0]?.textContent).toContain("Strong agreement");
            expect(pages[0]?.textContent).toContain("30.0 mm"); // circleRadius 150 / unitsPerMm 5
            expect(pages[0]?.textContent).toContain("72.0 mm"); // inputDistance 360 / 5
            expect(pages[0]?.textContent).toContain("Page 10");
            expect(pages[1]?.querySelector("img")?.getAttribute("src")).toBe(
                TINY_PNG_DATA_URL
            );
            expect(pages[1]?.textContent).toContain("Page 11");
        });

        it("renders unitless distances, scale warning, and omits plot page when plotDataUrl is null", () => {
            const run = makeShoeprintComparisonRun({
                scaleWarning: "Shoeprint comparison scale warning",
                plotDataUrl: null,
            });
            run.result.summary.meanInputOverlap = 0.2;
            run.result.summary.meanReferenceOverlap = 0.2;

            const pages = createComparisonPages(
                run,
                7,
                "rep-warn",
                tReport,
                tKeywords
            );

            expect(pages).toHaveLength(1);
            expect(pages[0]?.textContent).toContain("Weak agreement");
            expect(pages[0]?.textContent).toContain("150.0");
            expect(pages[0]?.textContent).not.toContain("30.0 mm");
            expect(pages[0]?.textContent).toContain(
                "Shoeprint comparison scale warning"
            );
        });
    });

    describe("generateShoeprintReportPdfWithDialog", () => {
        const baseOptions = {
            reportDateTime: "09.12.2026 - 12:00:00",
            reportLanguage: "en",
            performedBy: "Examiner",
            department: "Footwear Lab",
            addressLines: ["Street 1"],
            uniqueColor: "red" as const,
            includeComparison: false,
        };

        it("rejects non-SHOEPRINT working mode and missing viewports/sprites", async () => {
            const consoleErrorSpy = jest
                .spyOn(console, "error")
                .mockImplementation(() => undefined);

            WorkingModeStore.actions.setWorkingMode(WORKING_MODE.FINGERPRINT);
            await expect(
                generateShoeprintReportPdfWithDialog(baseOptions)
            ).rejects.toThrow("check-working-mode");

            WorkingModeStore.actions.setWorkingMode(WORKING_MODE.SHOEPRINT);
            mockGetCanvas.mockReturnValue({ viewport: null });
            await expect(
                generateShoeprintReportPdfWithDialog(baseOptions)
            ).rejects.toThrow("get-viewports");

            mockGetCanvas.mockReturnValue({ viewport: { children: [] } });
            await expect(
                generateShoeprintReportPdfWithDialog(baseOptions)
            ).rejects.toThrow("get-sprites");

            consoleErrorSpy.mockRestore();
        });

        it("renders 'no unique features' page when no U: features exist", async () => {
            WorkingModeStore.actions.setWorkingMode(WORKING_MODE.SHOEPRINT);
            const leftSprite = makeSprite("q.png", "C:\\q.png");
            const rightSprite = makeSprite("k.png", "C:\\k.png");
            mockGetCanvas.mockImplementation((id: string) => ({
                viewport: {
                    children: [
                        id === CANVAS_ID.LEFT ? leftSprite : rightSprite,
                    ],
                },
            }));

            setStoreMarkingTypes([
                makeMarkingType({
                    id: "t-p",
                    displayName: "P: Lug",
                    markingClass: MARKING_CLASS.POINT,
                    category: WORKING_MODE.SHOEPRINT,
                }),
            ]);
            setStoreMarkings(CANVAS_ID.LEFT, [
                makePointMarking(1, 50, 50, "t-p"),
            ]);
            setStoreMarkings(CANVAS_ID.RIGHT, [
                makePointMarking(1, 55, 55, "t-p"),
            ]);

            await generateShoeprintReportPdfWithDialog(baseOptions);

            // Page 1 (meta) + 4 figures + 1 pattern page + 1 no-unique page = 7 pages
            const [, pdfBytes] = mockWriteFile.mock.calls[0] as [
                string,
                Uint8Array,
            ];
            const pdf = await PDFDocument.load(pdfBytes);
            expect(pdf.getPageCount()).toBe(7);
        });
    });
});
