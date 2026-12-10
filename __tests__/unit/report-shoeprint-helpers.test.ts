// eslint-disable-next-line import/order
import {
    mockDrawMarking,
    mockExtractCanvas,
    mockPixiDestroy,
    mockReadFile,
} from "../__helpers__/reportModuleMocks";
import * as PIXI from "pixi.js";
import { PointMarking } from "@/lib/markings/PointMarking";
import { LineSegmentMarking } from "@/lib/markings/LineSegmentMarking";
import { MARKING_CLASS } from "@/lib/markings/MARKING_CLASS";
import type { MarkingType } from "@/lib/markings/MarkingType";
import { WORKING_MODE } from "@/views/selectMode";
import { createOverviewCalloutImage } from "@/lib/report/shoeprint/callout-placement";
import { createComparisonPages } from "@/lib/report/shoeprint/comparison-pages";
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
    renderImageWithMarkings,
} from "@/lib/report/shoeprint/render-utils";
import {
    CANVAS_CONTEXT_ERROR,
    IMAGE_CELL_SIZE,
    LANDSCAPE,
    PAGE,
    PREFIX_GROUP,
    PREFIX_PATTERN,
    PREFIX_UNIQUE,
    type ImageMeta,
    type PairedFeature,
} from "@/lib/report/shoeprint/types";
import {
    TINY_PNG_BYTES,
    TINY_PNG_DATA_URL,
    createIdentityT,
    createSampleShoeprintComparisonRun,
    installCanvasAndBitmapMocks,
    type CanvasMockHandle,
} from "../__helpers__/reportTestHelpers";

const makeType = (
    id: string,
    displayName: string,
    size = 10,
    name = displayName
): MarkingType => ({
    id,
    name,
    displayName,
    markingClass: MARKING_CLASS.POINT,
    backgroundColor: "#cc0000",
    textColor: "#ffffff",
    size,
    category: WORKING_MODE.SHOEPRINT,
});

describe("shoeprint report helpers", () => {
    let canvasMocks: CanvasMockHandle;

    beforeEach(() => {
        jest.clearAllMocks();
        canvasMocks = installCanvasAndBitmapMocks({ width: 400, height: 300 });
        mockExtractCanvas.mockImplementation(() => {
            const c = document.createElement("canvas");
            c.width = 400;
            c.height = 300;
            return c;
        });
    });

    afterEach(() => {
        canvasMocks.restore();
    });

    describe("page-builders", () => {
        it("converts numeric and string values to CSS colors with fallback", () => {
            expect(toCssColor(0xff00aa, "#000000")).toBe("#ff00aa");
            expect(toCssColor(0x00000f, "#000000")).toBe("#00000f");
            expect(toCssColor("#123456", "#000000")).toBe("#123456");
            expect(toCssColor("   ", "#abcdef")).toBe("#abcdef");
            expect(toCssColor(Number.NaN, "#abcdef")).toBe("#abcdef");
            expect(toCssColor(null, "#abcdef")).toBe("#abcdef");
        });

        it("escapes HTML special characters", () => {
            expect(escapeHtml(`<div attr="x" data='y'>a & b</div>`)).toBe(
                "&lt;div attr=&quot;x&quot; data=&#039;y&#039;&gt;a &amp; b&lt;/div&gt;"
            );
        });

        it("resolves feature type name using displayName, then name, then dash", () => {
            const tReport = createIdentityT<"report">({
                "U: Cut": "U: Nacięcie",
            });

            expect(resolveFeatureTypeName(undefined, tReport)).toBe("-");
            expect(
                resolveFeatureTypeName(makeType("1", "U: Cut"), tReport)
            ).toBe("U: Nacięcie");
            expect(
                resolveFeatureTypeName(
                    makeType("2", "   ", 10, "FallbackName"),
                    tReport
                )
            ).toBe("FallbackName");
            expect(
                resolveFeatureTypeName(makeType("3", "", 10, "  "), tReport)
            ).toBe("-");
        });

        it("creates report root, pages, styles, footer, and figure page DOM nodes", () => {
            const tReport = createIdentityT<"report">();
            const root = createReportRoot();
            const page = createPage();
            const style = createStyles();
            const footer = createFooter(3, "rep-123", tReport);
            const figure = createFigurePage(
                "Fig. 1",
                TINY_PNG_DATA_URL,
                "Image 1:",
                2,
                "rep-123",
                tReport
            );

            expect(root.className).toBe("report-root");
            expect(page.className).toBe("report-page");
            expect(style.textContent).toContain(`${PAGE.width}px`);
            expect(style.textContent).toContain(`${LANDSCAPE.width}px`);
            expect(style.textContent).toContain(`${IMAGE_CELL_SIZE}px`);
            expect(footer).toContain("Page 3");
            expect(footer).toContain("rep-123");
            expect(figure.querySelector(".fig-caption")?.textContent).toBe(
                "Fig. 1"
            );
            expect(figure.querySelector("img")?.getAttribute("src")).toBe(
                TINY_PNG_DATA_URL
            );
            expect(figure.querySelector(".footer")?.textContent).toContain(
                "Page 2"
            );
        });

        it("groups paired features by prefix and ignores unknown or non-matching types", () => {
            const patternType = makeType(
                "t-p",
                `${PREFIX_PATTERN} Herringbone`
            );
            const groupType = makeType("t-g", `${PREFIX_GROUP} Heel wear`);
            const uniqueType = makeType("t-u", `${PREFIX_UNIQUE} Cut`);
            const types = [patternType, groupType, uniqueType];

            const makePair = (
                label: number,
                typeId: string
            ): PairedFeature => ({
                id: `pair-${label}`,
                left: new PointMarking(label, { x: 10, y: 20 }, typeId),
                right: new PointMarking(label, { x: 12, y: 22 }, typeId),
            });

            const pairs: PairedFeature[] = [
                makePair(1, "t-p"),
                makePair(2, "t-p"),
                makePair(3, "t-g"),
                makePair(4, "t-u"),
                makePair(5, "missing-type"),
            ];

            const patternGrouped = groupPairedByPrefix(
                pairs,
                types,
                PREFIX_PATTERN
            );
            const groupGrouped = groupPairedByPrefix(
                pairs,
                types,
                PREFIX_GROUP
            );

            expect(patternGrouped.size).toBe(1);
            expect(patternGrouped.get("t-p")?.pairs).toHaveLength(2);
            expect(groupGrouped.size).toBe(1);
            expect(groupGrouped.get("t-g")?.pairs).toHaveLength(1);
        });

        it("waits for pending images to load or error in ensureImagesLoaded", async () => {
            const container = document.createElement("div");
            const imgLoaded = document.createElement("img");
            const imgPendingLoad = document.createElement("img");
            const imgPendingError = document.createElement("img");

            Object.defineProperty(imgLoaded, "complete", { value: true });
            Object.defineProperty(imgPendingLoad, "complete", { value: false });
            Object.defineProperty(imgPendingError, "complete", {
                value: false,
            });

            container.append(imgLoaded, imgPendingLoad, imgPendingError);

            let resolved = false;
            const promise = ensureImagesLoaded(container).then(() => {
                resolved = true;
            });

            await Promise.resolve();
            expect(resolved).toBe(false);

            imgPendingLoad.dispatchEvent(new Event("load"));
            await Promise.resolve();
            expect(resolved).toBe(false);

            imgPendingError.dispatchEvent(new Event("error"));
            await promise;
            expect(resolved).toBe(true);
        });

        it("renders one category page per grouped feature type with sequential page numbers", async () => {
            const type1 = makeType("p1", "P: Zigzag");
            const type2 = makeType("p2", "P: Waves");
            const types = [type1, type2];
            const pairs: PairedFeature[] = [
                {
                    id: "1",
                    left: new PointMarking(1, { x: 20, y: 20 }, "p1"),
                    right: new PointMarking(1, { x: 22, y: 22 }, "p1"),
                },
                {
                    id: "2",
                    left: new PointMarking(2, { x: 40, y: 40 }, "p2"),
                    right: new PointMarking(2, { x: 42, y: 42 }, "p2"),
                },
            ];
            const grouped = groupPairedByPrefix(pairs, types, PREFIX_PATTERN);
            const meta: ImageMeta = {
                name: "shoe.png",
                width: 400,
                height: 300,
                sizeBytes: TINY_PNG_BYTES.byteLength,
                checksum: "abc",
                bytes: TINY_PNG_BYTES,
            };

            const pages = await createCategoryPages(
                grouped,
                meta,
                meta,
                types,
                "Pattern features",
                6,
                "rep-999",
                createIdentityT<"report">()
            );

            expect(pages).toHaveLength(2);
            expect(pages[0]?.textContent).toContain("P: Zigzag");
            expect(pages[0]?.textContent).toContain("Page 6");
            expect(pages[1]?.textContent).toContain("P: Waves");
            expect(pages[1]?.textContent).toContain("Page 7");
            expect(pages[0]?.querySelectorAll("img")).toHaveLength(2);
        });
    });

    describe("render-utils", () => {
        it("reads sprite path and throws in getImageMeta when path is missing", async () => {
            const sprite = new PIXI.Sprite();
            expect(getSpritePath(sprite)).toBeNull();
            await expect(getImageMeta(sprite)).rejects.toThrow(
                "Missing image path for report generation."
            );
        });

        it("reads image bytes, bitmap dimensions, and SHA-256 checksum in getImageMeta", async () => {
            mockReadFile.mockResolvedValueOnce(TINY_PNG_BYTES);

            const sprite = new PIXI.Sprite();
            (sprite as unknown as { path: string }).path = "/evidence/left.png";
            sprite.name = "left.png";

            const meta = await getImageMeta(sprite);

            expect(mockReadFile).toHaveBeenCalledWith("/evidence/left.png");
            expect(meta.name).toBe("left.png");
            expect(meta.width).toBe(400);
            expect(meta.height).toBe(300);
            expect(meta.sizeBytes).toBe(TINY_PNG_BYTES.byteLength);
            expect(meta.checksum).toMatch(/^[0-9a-f]{64}$/);
            expect(meta.bytes).toBe(TINY_PNG_BYTES);
        });

        it("renders markings onto PIXI stage, scales sizes with minimum of 2, skips unknown types, and destroys app", async () => {
            const smallType = makeType("small", "U: Small", 1);
            const regularType = makeType("reg", "U: Regular", 10);
            const markings = [
                new PointMarking(1, { x: 10, y: 20 }, "small"),
                new PointMarking(2, { x: 30, y: 40 }, "reg"),
                new PointMarking(3, { x: 50, y: 60 }, "unknown"),
            ];

            const result = await renderImageWithMarkings(
                TINY_PNG_BYTES,
                markings,
                [smallType, regularType],
                1.5,
                { showMarkingLabels: false, markingsAlpha: 0.45 }
            );

            expect(result).toBeInstanceOf(HTMLCanvasElement);
            expect(mockDrawMarking).toHaveBeenCalledTimes(2);
            expect(mockDrawMarking.mock.calls[0]?.[3]).toEqual(
                expect.objectContaining({ id: "small", size: 2 })
            );
            expect(mockDrawMarking.mock.calls[0]?.[6]).toBe(false);
            expect(mockDrawMarking.mock.calls[1]?.[3]).toEqual(
                expect.objectContaining({ id: "reg", size: 15 })
            );
            expect(mockPixiDestroy).toHaveBeenCalledWith(true, {
                children: true,
                texture: true,
                baseTexture: true,
            });
        });

        it("crops canvas around center, handles edge padding, and throws if 2D context is unavailable", () => {
            const source = document.createElement("canvas");
            source.width = 400;
            source.height = 300;

            const centerCrop = cropCanvas(source, 200, 150, 100);
            expect(centerCrop.width).toBe(100);
            expect(centerCrop.height).toBe(100);
            const centerCtx = canvasMocks.contexts.at(-1);
            expect(centerCtx?.fillRect).toHaveBeenCalledWith(0, 0, 100, 100);
            expect(centerCtx?.drawImage).toHaveBeenCalledWith(
                source,
                150,
                100,
                100,
                100,
                0,
                0,
                100,
                100
            );

            cropCanvas(source, 10, 10, 100);
            const cornerCtx = canvasMocks.contexts.at(-1);
            expect(cornerCtx?.drawImage).toHaveBeenCalledWith(
                source,
                0,
                0,
                60,
                60,
                40,
                40,
                60,
                60
            );

            cropCanvas(source, 1000, 1000, 50);
            const outsideCtx = canvasMocks.contexts.at(-1);
            expect(outsideCtx?.drawImage).not.toHaveBeenCalled();

            canvasMocks.restore();
            canvasMocks = installCanvasAndBitmapMocks(
                { width: 400, height: 300 },
                { returnNullContext: true }
            );
            expect(() => cropCanvas(source, 50, 50, 50)).toThrow(
                CANVAS_CONTEXT_ERROR
            );
        });

        it("computes marking center and extent for point and endpoint markings", () => {
            const point = new PointMarking(1, { x: 40, y: 80 }, "t1");
            const segment = new LineSegmentMarking(2, { x: 10, y: 20 }, "t2", {
                x: 50,
                y: 100,
            });

            expect(getMarkingCenter(point)).toEqual({ x: 40, y: 80 });
            expect(getMarkingExtent(point)).toBe(20);
            expect(getMarkingCenter(segment)).toEqual({ x: 30, y: 60 });
            expect(getMarkingExtent(segment)).toBe(80);
        });
    });

    describe("callout-placement (createOverviewCalloutImage)", () => {
        it("returns bordered overview image without callout circles when features array is empty", async () => {
            const dataUrl = await createOverviewCalloutImage(
                TINY_PNG_BYTES,
                []
            );

            expect(dataUrl).toBe(TINY_PNG_DATA_URL);
            const ctx = canvasMocks.contexts.at(-1);
            expect(ctx?.drawImage).toHaveBeenCalledTimes(1);
            expect(ctx?.strokeRect).toHaveBeenCalledTimes(1);
            expect(ctx?.arc).not.toHaveBeenCalled();
            expect(ctx?.fillText).not.toHaveBeenCalled();
        });

        it("draws leader lines and bounded circles for clustered and multi-quadrant features", async () => {
            const features = [
                new PointMarking(1, { x: 15, y: 150 }, "u1"),
                new PointMarking(2, { x: 18, y: 152 }, "u1"),
                new PointMarking(3, { x: 20, y: 154 }, "u1"),
                new PointMarking(4, { x: 385, y: 150 }, "u1"),
                new PointMarking(5, { x: 200, y: 12 }, "u1"),
                new PointMarking(6, { x: 200, y: 288 }, "u1"),
                new PointMarking(7, { x: 180, y: 80 }, "u1"),
                new PointMarking(8, { x: 210, y: 82 }, "u1"),
                new PointMarking(9, { x: 240, y: 85 }, "u1"),
                new PointMarking(10, { x: 270, y: 88 }, "u1"),
                new PointMarking(11, { x: 300, y: 90 }, "u1"),
                new PointMarking(12, { x: 190, y: 210 }, "u1"),
            ];

            const dataUrl = await createOverviewCalloutImage(
                TINY_PNG_BYTES,
                features,
                "#2ecc71"
            );

            expect(dataUrl).toBe(TINY_PNG_DATA_URL);
            const ctx = canvasMocks.contexts.at(-1);
            expect(ctx?.arc).toHaveBeenCalledTimes(features.length);
            expect(ctx?.fillText).toHaveBeenCalledTimes(features.length);
            expect(ctx?.strokeStyle).toBe("#2ecc71");

            const drawnLabels = (ctx?.fillText.mock.calls ?? []).map(
                call => call[0] as string
            );
            expect(drawnLabels).toEqual(features.map(f => String(f.label)));

            const margin = Math.max(84, Math.round(300 * 0.22));
            const canvasWidth = 400 + margin * 2;
            const canvasHeight = 300 + margin * 2;
            (ctx?.arc.mock.calls ?? []).forEach(call => {
                const cx = call[0] as number;
                const cy = call[1] as number;
                const r = call[2] as number;
                expect(cx).toBeGreaterThanOrEqual(r);
                expect(cx).toBeLessThanOrEqual(canvasWidth - r);
                expect(cy).toBeGreaterThanOrEqual(r);
                expect(cy).toBeLessThanOrEqual(canvasHeight - r);
            });
        });

        it("throws when 2D canvas context cannot be created", async () => {
            canvasMocks.restore();
            canvasMocks = installCanvasAndBitmapMocks(
                { width: 400, height: 300 },
                { returnNullContext: true }
            );

            await expect(
                createOverviewCalloutImage(TINY_PNG_BYTES, [
                    new PointMarking(1, { x: 50, y: 50 }, "u1"),
                ])
            ).rejects.toThrow(CANVAS_CONTEXT_ERROR);
        });
    });

    describe("comparison-pages (createComparisonPages)", () => {
        const SCALE_WARNING_KEY = "Shoeprint comparison scale warning" as const;

        it("renders calibrated distances in mm and appends figure page when plotDataUrl is present", () => {
            const run = createSampleShoeprintComparisonRun();
            const pages = createComparisonPages(
                run,
                10,
                "rep-abc",
                createIdentityT<"report">(),
                createIdentityT<"keywords">()
            );

            expect(pages).toHaveLength(2);
            const summaryHtml = pages[0]?.innerHTML ?? "";
            const figureHtml = pages[1]?.innerHTML ?? "";

            expect(summaryHtml).toContain("20.0 mm");
            expect(summaryHtml).toContain("100.0 mm");
            expect(summaryHtml).toContain("Strong agreement");
            expect(summaryHtml).toContain("88.5 %");
            expect(summaryHtml).toContain("1.25°");
            expect(summaryHtml).toContain("Page 10");
            expect(summaryHtml).not.toContain(SCALE_WARNING_KEY);

            expect(figureHtml).toContain(TINY_PNG_DATA_URL);
            expect(figureHtml).toContain("Page 11");
        });

        it("renders unitless distances, scale warning, weak agreement, and omits figure page when plotDataUrl is null", () => {
            const base = createSampleShoeprintComparisonRun();
            const run = createSampleShoeprintComparisonRun({
                plotDataUrl: null,
                scaleWarning: SCALE_WARNING_KEY,
                result: {
                    ...base.result,
                    engine: {
                        ...base.result.engine,
                        library: "shoeprintr<test>",
                    },
                    summary: {
                        ...base.result.summary,
                        meanInputOverlap: 0.42,
                        sdRotationAngle: 22.5,
                    },
                },
            });

            const pages = createComparisonPages(
                run,
                7,
                "rep-xyz",
                createIdentityT<"report">(),
                createIdentityT<"keywords">()
            );

            expect(pages).toHaveLength(1);
            const html = pages[0]?.innerHTML ?? "";
            expect(html).toContain("Weak agreement");
            expect(html).toContain("48.0");
            expect(html).not.toContain("20.0 mm");
            expect(html).toContain(SCALE_WARNING_KEY);
            expect(html).toContain("shoeprintr&lt;test&gt;");
        });

        it("labels moderate agreement correctly", () => {
            const base = createSampleShoeprintComparisonRun();
            const run = createSampleShoeprintComparisonRun({
                plotDataUrl: null,
                result: {
                    ...base.result,
                    summary: {
                        ...base.result.summary,
                        meanInputOverlap: 0.72,
                        sdRotationAngle: 8.5,
                    },
                },
            });

            const pages = createComparisonPages(
                run,
                1,
                "rep-mod",
                createIdentityT<"report">(),
                createIdentityT<"keywords">()
            );

            expect(pages[0]?.innerHTML).toContain("Moderate agreement");
        });
    });
});
