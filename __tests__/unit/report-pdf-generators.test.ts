// eslint-disable-next-line import/order
import {
    mockExtractCanvas,
    mockGetCanvas,
    mockGetVersion,
    mockHtml2Canvas,
    mockI18n,
    mockInvoke,
    mockReadFile,
    mockSaveDialog,
    mockWriteFile,
} from "../__helpers__/reportModuleMocks";
import { PDFDocument } from "pdf-lib";
import * as PIXI from "pixi.js";
import { CANVAS_ID } from "@/components/pixi/canvas/hooks/useCanvasContext";
import { PointMarking } from "@/lib/markings/PointMarking";
import { RayMarking } from "@/lib/markings/RayMarking";
import { LineSegmentMarking } from "@/lib/markings/LineSegmentMarking";
import { PolygonMarking } from "@/lib/markings/PolygonMarking";
import { MARKING_CLASS } from "@/lib/markings/MARKING_CLASS";
import type { MarkingType } from "@/lib/markings/MarkingType";
import { SIGNATURE_TYPE_NAME } from "@/lib/signature/signature-constants";
import { WORKING_MODE } from "@/views/selectMode";
import { MarkingsStore } from "@/lib/stores/Markings";
import { MarkingTypesStore } from "@/lib/stores/MarkingTypes/MarkingTypes";
import { GlobalSettingsStore, LANGUAGES } from "@/lib/stores/GlobalSettings";
import { WorkingModeStore } from "@/lib/stores/WorkingMode";
import { ShoeprintComparisonStore } from "@/lib/stores/ShoeprintComparison";
import { TracingStore } from "@/lib/stores/Tracing/Tracing.store";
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
    toDataUrl,
} from "@/lib/report/generate-report-pdf";
import { generateSignatureReportPdfWithDialog } from "@/lib/report/generate-signature-report-pdf";
import { generateShoeprintReportPdfWithDialog } from "@/lib/report/generate-report-shoeprint-pdf";
import {
    TINY_PNG_BYTES,
    TINY_PNG_DATA_URL,
    createIdentityT,
    createSampleShoeprintComparisonRun,
    installCanvasAndBitmapMocks,
    type CanvasMockHandle,
} from "../__helpers__/reportTestHelpers";

const REPORT_DATE_TIME = "30.12.2025 - 15:28:31";
const STAGE_CHECK_WORKING_MODE = "check-working-mode";
const REPORT_ROOT_SELECTOR = ".report-root";

const makeSprite = (name: string, path: string | null) => {
    const sprite = new PIXI.Sprite();
    sprite.name = name;
    (sprite as unknown as { path: string | null }).path = path;
    return sprite;
};

const setupViewports = (
    leftChildren: unknown[] | null = [
        makeSprite("left-evidence.png", "/tmp/left-evidence.png"),
    ],
    rightChildren: unknown[] | null = [
        makeSprite("right-evidence.png", "/tmp/right-evidence.png"),
    ]
) => {
    mockGetCanvas.mockImplementation((id: CANVAS_ID) => {
        if (id === CANVAS_ID.LEFT) {
            return {
                viewport: leftChildren ? { children: leftChildren } : null,
            };
        }
        return {
            viewport: rightChildren ? { children: rightChildren } : null,
        };
    });
};

const makeMarkingType = (
    id: string,
    name: string,
    displayName: string,
    markingClass: MARKING_CLASS,
    category: WORKING_MODE
): MarkingType => ({
    id,
    name,
    displayName,
    markingClass,
    backgroundColor: "#cc0000",
    textColor: "#ffffff",
    size: 10,
    category,
});

const loadWrittenPdf = async () => {
    const writtenBytes = mockWriteFile.mock.calls[0]?.[1];
    expect(writtenBytes).toBeInstanceOf(Uint8Array);
    return PDFDocument.load(writtenBytes as Uint8Array);
};

describe("PDF report generators and shared helpers", () => {
    let canvasMocks: CanvasMockHandle;
    let renderedPageHtmls: string[];
    let consoleErrorSpy: jest.SpyInstance;

    beforeEach(() => {
        jest.clearAllMocks();
        renderedPageHtmls = [];
        consoleErrorSpy = jest
            .spyOn(console, "error")
            .mockImplementation(() => {});

        canvasMocks = installCanvasAndBitmapMocks({ width: 320, height: 240 });
        mockExtractCanvas.mockImplementation(() => {
            const c = document.createElement("canvas");
            c.width = 320;
            c.height = 240;
            return c;
        });

        mockHtml2Canvas.mockImplementation(async (element: HTMLElement) => {
            renderedPageHtmls.push(element.innerHTML);
            const canvas = document.createElement("canvas");
            canvas.width = element.classList.contains("landscape") ? 1123 : 794;
            canvas.height = element.classList.contains("landscape")
                ? 794
                : 1123;
            return canvas;
        });

        mockReadFile.mockResolvedValue(TINY_PNG_BYTES);
        mockWriteFile.mockResolvedValue(undefined);
        mockSaveDialog.mockResolvedValue("/exports/report.pdf");
        mockGetVersion.mockResolvedValue("0.6.12");
        mockInvoke.mockResolvedValue("MACHINE-TEST-01");

        mockI18n.language = "pl";
        GlobalSettingsStore.actions.settings.language.setLanguage(
            LANGUAGES.POLISH
        );
        GlobalSettingsStore.actions.settings.report.setReportSettings({
            performedBy: "Jan Kowalski",
            department: "Wydział Badań",
            addressLine1: "ul. Miła 1",
            addressLine2: "02-520 Warszawa",
            addressLine3: "",
            addressLine4: "",
        });
        MarkingsStore(CANVAS_ID.LEFT).actions.markings.reset();
        MarkingsStore(CANVAS_ID.RIGHT).actions.markings.reset();
        TracingStore(CANVAS_ID.LEFT).getState().reset();
        TracingStore(CANVAS_ID.RIGHT).getState().reset();
        ShoeprintComparisonStore.actions.clearResult();
        MarkingTypesStore.state.set(draft => {
            // eslint-disable-next-line no-param-reassign
            draft.types = [];
        });
        setupViewports();
    });

    afterEach(() => {
        canvasMocks.restore();
        consoleErrorSpy.mockRestore();
        document.body.innerHTML = "";
    });

    describe("shared helpers in generate-report-pdf", () => {
        it("escapes HTML, creates DOM elements, and encodes data URLs", async () => {
            expect(escapeHtml(`<b>"A & 'B'"</b>`)).toBe(
                "&lt;b&gt;&quot;A &amp; &#039;B&#039;&quot;&lt;/b&gt;"
            );
            expect(await toDataUrl(new Uint8Array([65, 66]), "a.png")).toBe(
                "data:image/png;base64,QUI="
            );

            const tReport = createIdentityT<"report">();
            expect(createPage().className).toBe("report-page");
            expect(createReportRoot().className).toBe("report-root");
            expect(createStyles().textContent).toContain("794px");
            expect(createFooter(2, "id-1", tReport)).toContain("Page 2");

            const fig = createFigurePage(
                "Fig 1",
                TINY_PNG_DATA_URL,
                "Img 1",
                2,
                "id-1",
                tReport
            );
            expect(fig.querySelector("img")?.getAttribute("src")).toBe(
                TINY_PNG_DATA_URL
            );
        });

        it("resolves system ID and falls back to unknown on empty or rejected invoke", async () => {
            expect(await getSystemId()).toBe("MACHINE-TEST-01");

            mockInvoke.mockResolvedValueOnce("");
            expect(await getSystemId()).toBe("unknown");

            mockInvoke.mockRejectedValueOnce(new Error("ipc error"));
            expect(await getSystemId()).toBe("unknown");
        });

        it("reads image metadata with MD5 checksum and throws if sprite path is missing", async () => {
            const validSprite = makeSprite("finger.png", "/tmp/finger.png");
            const meta = await getImageMeta(validSprite);
            expect(meta.name).toBe("finger.png");
            expect(meta.width).toBe(320);
            expect(meta.height).toBe(240);
            expect(meta.checksum).toMatch(/^[0-9a-f]{32}$/);

            const brokenSprite = makeSprite("broken.png", null);
            await expect(getImageMeta(brokenSprite)).rejects.toThrow(
                "Missing image path for report generation."
            );
        });

        it("builds report identity with unicode unescaping and fallback defaults from GlobalSettingsStore", async () => {
            const meta = {
                name: "sample.png",
                width: 320,
                height: 240,
                sizeBytes: 67,
                checksum: "abc123",
                bytes: TINY_PNG_BYTES,
            };

            const identity = await buildReportIdentity(
                {
                    reportDateTime: REPORT_DATE_TIME,
                    performedBy: "Jan \\u0141ukasiewicz",
                    department: "",
                    addressLines: ["  ", ""],
                },
                meta,
                meta
            );

            expect(identity.reportId).toMatch(/^[0-9a-f]{32}$/);
            expect(identity.reportDateTime).toBe(REPORT_DATE_TIME);
            expect(identity.performedBy).toBe("Jan Łukasiewicz");
            expect(identity.department).toBe("Wydział Badań");
            expect(identity.address).toEqual(["ul. Miła 1", "02-520 Warszawa"]);
            expect(identity.appVersion).toBe("0.6.12");
        });

        it("renders DOM pages into valid PDF bytes, respects save cancellation, and always removes root", async () => {
            const root = createReportRoot();
            const p1 = createPage();
            const p2 = createPage();
            p2.className = "report-page landscape";

            await renderPagesToPdf(root, [p1, p2], "Save", "out.pdf");

            expect(document.body.contains(root)).toBe(false);
            expect(mockSaveDialog).toHaveBeenCalledWith(
                expect.objectContaining({ defaultPath: "out.pdf" })
            );
            expect(mockWriteFile).toHaveBeenCalledTimes(1);

            const parsedPdf = await loadWrittenPdf();
            expect(parsedPdf.getPageCount()).toBe(2);
            expect(parsedPdf.getPage(0).getSize()).toEqual({
                width: 794,
                height: 1123,
            });
            expect(parsedPdf.getPage(1).getSize()).toEqual({
                width: 1123,
                height: 794,
            });

            mockWriteFile.mockClear();
            mockSaveDialog.mockResolvedValueOnce(null);
            await renderPagesToPdf(
                createReportRoot(),
                [createPage()],
                "Save",
                "cancel.pdf"
            );
            expect(mockWriteFile).not.toHaveBeenCalled();

            const failingRoot = createReportRoot();
            mockHtml2Canvas.mockRejectedValueOnce(new Error("canvas fail"));
            await expect(
                renderPagesToPdf(failingRoot, [createPage()], "Save", "err.pdf")
            ).rejects.toThrow("canvas fail");
            expect(document.body.contains(failingRoot)).toBe(false);
        });
    });

    describe("generateReportPdfWithDialog (fingerprint)", () => {
        const ridgeType = makeMarkingType(
            "t-ridge",
            "ridgeending",
            "Ridge ending",
            MARKING_CLASS.RAY,
            WORKING_MODE.FINGERPRINT
        );
        const pointType = makeMarkingType(
            "t-point",
            "core",
            "Core",
            MARKING_CLASS.POINT,
            WORKING_MODE.FINGERPRINT
        );

        beforeEach(() => {
            WorkingModeStore.actions.setWorkingMode(WORKING_MODE.FINGERPRINT);
            MarkingTypesStore.actions.types.addMany([ridgeType, pointType]);
        });

        it("rejects in unsupported working mode, missing viewports, or missing sprites", async () => {
            WorkingModeStore.actions.setWorkingMode(WORKING_MODE.SHOEPRINT);
            await expect(
                generateReportPdfWithDialog({
                    includeMatchedOnly: true,
                    reportDateTime: REPORT_DATE_TIME,
                    performedBy: "Jan",
                    department: "Lab",
                    addressLines: [],
                    selectedLabels: [1],
                })
            ).rejects.toThrow(STAGE_CHECK_WORKING_MODE);

            WorkingModeStore.actions.setWorkingMode(WORKING_MODE.FINGERPRINT);
            setupViewports(null, []);
            await expect(
                generateReportPdfWithDialog({
                    includeMatchedOnly: true,
                    reportDateTime: REPORT_DATE_TIME,
                    performedBy: "Jan",
                    department: "Lab",
                    addressLines: [],
                    selectedLabels: [1],
                })
            ).rejects.toThrow("get-viewports");

            setupViewports([], []);
            await expect(
                generateReportPdfWithDialog({
                    includeMatchedOnly: true,
                    reportDateTime: REPORT_DATE_TIME,
                    performedBy: "Jan",
                    department: "Lab",
                    addressLines: [],
                    selectedLabels: [1],
                })
            ).rejects.toThrow("get-sprites");
        });

        it("generates multi-page fingerprint PDF with rotated ray crops, tracing paths, chunking, and restores i18n language", async () => {
            const leftMarkings = Array.from({ length: 13 }, (_, idx) => {
                const label = idx + 1;
                if (idx % 2 === 0) {
                    return new RayMarking(
                        label,
                        { x: 40 + idx * 15, y: 50 + idx * 10 },
                        ridgeType.id,
                        0.5,
                        [`pair-${label}`]
                    );
                }
                return new PointMarking(
                    label,
                    { x: 50 + idx * 15, y: 70 + idx * 8 },
                    pointType.id,
                    [`pair-${label}`]
                );
            });
            const rightMarkings = Array.from({ length: 13 }, (_, idx) => {
                const label = idx + 1;
                if (idx % 2 === 0) {
                    return new RayMarking(
                        label,
                        { x: 45 + idx * 15, y: 55 + idx * 10 },
                        ridgeType.id,
                        -0.25,
                        [`pair-${label}`]
                    );
                }
                return new PointMarking(
                    label,
                    { x: 55 + idx * 15, y: 75 + idx * 8 },
                    pointType.id,
                    [`pair-${label}`]
                );
            });

            MarkingsStore(CANVAS_ID.LEFT).actions.markings.addMany(
                leftMarkings
            );
            MarkingsStore(CANVAS_ID.RIGHT).actions.markings.addMany(
                rightMarkings
            );
            TracingStore(CANVAS_ID.LEFT)
                .getState()
                .addPath({
                    id: "path-1",
                    points: [
                        { x: 10, y: 10 },
                        { x: 40, y: 40 },
                    ],
                    color: "#ff0000",
                    opacity: 0.8,
                    brushSize: 3,
                });

            await generateReportPdfWithDialog({
                includeMatchedOnly: true,
                reportDateTime: REPORT_DATE_TIME,
                reportLanguage: "en",
                performedBy: "Anna Nowak",
                department: "Daktyloskopia",
                addressLines: ["ul. Testowa 10"],
                selectedLabels: leftMarkings.map(m => m.label),
            });

            expect(mockI18n.changeLanguage).toHaveBeenNthCalledWith(1, "en");
            expect(mockI18n.changeLanguage).toHaveBeenNthCalledWith(2, "pl");
            expect(mockI18n.language).toBe("pl");

            const parsedPdf = await loadWrittenPdf();
            expect(parsedPdf.getPageCount()).toBe(11);
            expect(renderedPageHtmls[0]).toContain("Anna Nowak");
            expect(renderedPageHtmls[5]).toContain("(1/2)");
            expect(renderedPageHtmls[9]).toContain("(2/2)");
        });

        it("restores previous i18n language even when PDF rendering fails", async () => {
            MarkingsStore(CANVAS_ID.LEFT).actions.markings.addOne(
                new PointMarking(1, { x: 40, y: 40 }, pointType.id, ["m-1"])
            );
            MarkingsStore(CANVAS_ID.RIGHT).actions.markings.addOne(
                new PointMarking(1, { x: 45, y: 45 }, pointType.id, ["m-1"])
            );
            mockHtml2Canvas.mockRejectedValueOnce(new Error("render crash"));

            await expect(
                generateReportPdfWithDialog({
                    includeMatchedOnly: false,
                    reportDateTime: REPORT_DATE_TIME,
                    reportLanguage: "en",
                    performedBy: "Jan",
                    department: "Lab",
                    addressLines: [],
                    selectedLabels: [1],
                })
            ).rejects.toThrow("Report failed at render-pdf: render crash");

            expect(mockI18n.language).toBe("pl");
            expect(document.querySelector(REPORT_ROOT_SELECTOR)).toBeNull();
        });
    });

    describe("generateSignatureReportPdfWithDialog (signature)", () => {
        const outlineType = makeMarkingType(
            "sig-outline",
            SIGNATURE_TYPE_NAME.OUTLINE,
            SIGNATURE_TYPE_NAME.OUTLINE,
            MARKING_CLASS.POLYGON,
            WORKING_MODE.SIGNATURE
        );
        const w1Type = makeMarkingType(
            "sig-w1",
            SIGNATURE_TYPE_NAME.W1,
            SIGNATURE_TYPE_NAME.W1,
            MARKING_CLASS.LINE_SEGMENT,
            WORKING_MODE.SIGNATURE
        );
        const w2Type = makeMarkingType(
            "sig-w2",
            SIGNATURE_TYPE_NAME.W2,
            SIGNATURE_TYPE_NAME.W2,
            MARKING_CLASS.LINE_SEGMENT,
            WORKING_MODE.SIGNATURE
        );

        beforeEach(() => {
            WorkingModeStore.actions.setWorkingMode(WORKING_MODE.SIGNATURE);
            MarkingTypesStore.actions.types.addMany([
                outlineType,
                w1Type,
                w2Type,
            ]);
        });

        it("rejects outside signature mode or when outline polygon is missing", async () => {
            WorkingModeStore.actions.setWorkingMode(WORKING_MODE.FINGERPRINT);
            await expect(
                generateSignatureReportPdfWithDialog({
                    reportDateTime: REPORT_DATE_TIME,
                })
            ).rejects.toThrow(STAGE_CHECK_WORKING_MODE);

            WorkingModeStore.actions.setWorkingMode(WORKING_MODE.SIGNATURE);
            await expect(
                generateSignatureReportPdfWithDialog({
                    reportDateTime: REPORT_DATE_TIME,
                })
            ).rejects.toThrow("compute-params");
        });

        it("generates 5-page signature PDF with Spearman rank correlation when segment counts match", async () => {
            const squareA = new PolygonMarking(
                1,
                { x: 0, y: 0 },
                outlineType.id,
                [
                    { x: 0, y: 0 },
                    { x: 100, y: 0 },
                    { x: 100, y: 80 },
                    { x: 0, y: 80 },
                ]
            );
            const squareB = new PolygonMarking(
                1,
                { x: 0, y: 0 },
                outlineType.id,
                [
                    { x: 0, y: 0 },
                    { x: 110, y: 0 },
                    { x: 110, y: 85 },
                    { x: 0, y: 85 },
                ]
            );
            const axisW1 = new LineSegmentMarking(
                2,
                { x: 0, y: 0 },
                w1Type.id,
                { x: 100, y: 0 }
            );
            const axisW2 = new LineSegmentMarking(
                3,
                { x: 0, y: 0 },
                w2Type.id,
                { x: 0, y: 80 }
            );

            MarkingsStore(CANVAS_ID.LEFT).actions.markings.addMany([
                squareA,
                axisW1,
                axisW2,
            ]);
            MarkingsStore(CANVAS_ID.RIGHT).actions.markings.addMany([
                squareB,
                axisW1,
                axisW2,
            ]);

            await generateSignatureReportPdfWithDialog({
                reportDateTime: REPORT_DATE_TIME,
                reportLanguage: "en",
                performedBy: "Dr Grafolog",
                department: "Zakład Pismoznawstwa",
                addressLines: ["ul. Pisma 5"],
            });

            expect(mockI18n.language).toBe("pl");
            const parsedPdf = await loadWrittenPdf();
            expect(parsedPdf.getPageCount()).toBe(5);
            expect(renderedPageHtmls[2]).toContain("Rank correlation analysis");
            expect(mockSaveDialog).toHaveBeenCalledWith(
                expect.objectContaining({
                    defaultPath: expect.stringMatching(
                        /^signature-report-[0-9a-f]{32}\.pdf$/
                    ),
                })
            );
        });

        it("omits Spearman rank correlation page when segment counts differ (4 pages)", async () => {
            const square = new PolygonMarking(
                1,
                { x: 0, y: 0 },
                outlineType.id,
                [
                    { x: 0, y: 0 },
                    { x: 100, y: 0 },
                    { x: 100, y: 100 },
                    { x: 0, y: 100 },
                ]
            );
            const triangle = new PolygonMarking(
                1,
                { x: 0, y: 0 },
                outlineType.id,
                [
                    { x: 0, y: 0 },
                    { x: 100, y: 0 },
                    { x: 50, y: 90 },
                ]
            );

            MarkingsStore(CANVAS_ID.LEFT).actions.markings.addOne(square);
            MarkingsStore(CANVAS_ID.RIGHT).actions.markings.addOne(triangle);

            await generateSignatureReportPdfWithDialog({
                reportDateTime: REPORT_DATE_TIME,
            });

            const parsedPdf = await loadWrittenPdf();
            expect(parsedPdf.getPageCount()).toBe(4);
        });
    });

    describe("generateShoeprintReportPdfWithDialog (shoeprint)", () => {
        const patternType = makeMarkingType(
            "sp-p",
            "pattern",
            "P: Herringbone",
            MARKING_CLASS.POINT,
            WORKING_MODE.SHOEPRINT
        );
        const groupType = makeMarkingType(
            "sp-g",
            "group",
            "G: Heel wear",
            MARKING_CLASS.POINT,
            WORKING_MODE.SHOEPRINT
        );
        const uniqueType = makeMarkingType(
            "sp-u",
            "unique",
            "U: Cut",
            MARKING_CLASS.LINE_SEGMENT,
            WORKING_MODE.SHOEPRINT
        );

        beforeEach(() => {
            WorkingModeStore.actions.setWorkingMode(WORKING_MODE.SHOEPRINT);
            MarkingTypesStore.actions.types.addMany([
                patternType,
                groupType,
                uniqueType,
            ]);
        });

        it("rejects outside shoeprint mode or when viewports/sprites are missing", async () => {
            WorkingModeStore.actions.setWorkingMode(WORKING_MODE.FINGERPRINT);
            await expect(
                generateShoeprintReportPdfWithDialog({
                    reportDateTime: REPORT_DATE_TIME,
                    performedBy: "Jan",
                    department: "Lab",
                    addressLines: [],
                })
            ).rejects.toThrow(STAGE_CHECK_WORKING_MODE);

            WorkingModeStore.actions.setWorkingMode(WORKING_MODE.SHOEPRINT);
            setupViewports(null, null);
            await expect(
                generateShoeprintReportPdfWithDialog({
                    reportDateTime: REPORT_DATE_TIME,
                    performedBy: "Jan",
                    department: "Lab",
                    addressLines: [],
                })
            ).rejects.toThrow("get-viewports");
        });

        it("generates full shoeprint PDF with P/G/U pages, comparison pages, custom title, and restores language", async () => {
            const leftMarkings = [
                new PointMarking(1, { x: 50, y: 60 }, patternType.id),
                new PointMarking(2, { x: 80, y: 90 }, groupType.id),
                new LineSegmentMarking(3, { x: 100, y: 100 }, uniqueType.id, {
                    x: 140,
                    y: 120,
                }),
                new LineSegmentMarking(4, { x: 160, y: 140 }, uniqueType.id, {
                    x: 190,
                    y: 160,
                }),
                new LineSegmentMarking(5, { x: 200, y: 180 }, uniqueType.id, {
                    x: 230,
                    y: 200,
                }),
            ];
            const rightMarkings = [
                new PointMarking(1, { x: 52, y: 62 }, patternType.id),
                new PointMarking(2, { x: 82, y: 92 }, groupType.id),
                new LineSegmentMarking(3, { x: 102, y: 102 }, uniqueType.id, {
                    x: 142,
                    y: 122,
                }),
                new LineSegmentMarking(4, { x: 162, y: 142 }, uniqueType.id, {
                    x: 192,
                    y: 162,
                }),
                new LineSegmentMarking(5, { x: 202, y: 182 }, uniqueType.id, {
                    x: 232,
                    y: 202,
                }),
            ];

            MarkingsStore(CANVAS_ID.LEFT).actions.markings.addMany(
                leftMarkings
            );
            MarkingsStore(CANVAS_ID.RIGHT).actions.markings.addMany(
                rightMarkings
            );
            ShoeprintComparisonStore.state.set(draft => {
                // eslint-disable-next-line no-param-reassign
                draft.run = createSampleShoeprintComparisonRun();
            });

            await generateShoeprintReportPdfWithDialog({
                reportDateTime: REPORT_DATE_TIME,
                reportLanguage: "en",
                performedBy: "Marek Traseolog",
                department: "Traseologia",
                addressLines: ["ul. Śladowa 2"],
                uniqueColor: "green",
                reportTitle: "Custom <Shoeprint> Report",
                includeComparison: true,
            });

            const parsedPdf = await loadWrittenPdf();
            expect(parsedPdf.getPageCount()).toBe(12);
            expect(renderedPageHtmls[0]).toContain(
                "Custom &lt;Shoeprint&gt; Report"
            );
            expect(mockI18n.language).toBe("pl");
            expect(document.querySelector(REPORT_ROOT_SELECTOR)).toBeNull();
            expect(mockSaveDialog).toHaveBeenCalledWith(
                expect.objectContaining({
                    defaultPath: expect.stringMatching(
                        /^shoeprint-report-[0-9a-f]{32}\.pdf$/
                    ),
                })
            );
        });

        it("renders fallback no-unique-features page and skips comparison when includeComparison is false", async () => {
            MarkingsStore(CANVAS_ID.LEFT).actions.markings.addOne(
                new PointMarking(1, { x: 50, y: 60 }, patternType.id)
            );
            MarkingsStore(CANVAS_ID.RIGHT).actions.markings.addOne(
                new PointMarking(1, { x: 52, y: 62 }, patternType.id)
            );
            ShoeprintComparisonStore.state.set(draft => {
                // eslint-disable-next-line no-param-reassign
                draft.run = createSampleShoeprintComparisonRun();
            });

            await generateShoeprintReportPdfWithDialog({
                reportDateTime: REPORT_DATE_TIME,
                performedBy: "Jan",
                department: "Lab",
                addressLines: [],
                includeComparison: false,
            });

            const parsedPdf = await loadWrittenPdf();
            expect(parsedPdf.getPageCount()).toBe(7);
            expect(renderedPageHtmls[6]).toContain(
                "Shoeprint no unique features"
            );
        });

        it("skips writeFile on save cancellation and restores i18n language on error", async () => {
            MarkingsStore(CANVAS_ID.LEFT).actions.markings.addOne(
                new PointMarking(1, { x: 50, y: 60 }, patternType.id)
            );
            MarkingsStore(CANVAS_ID.RIGHT).actions.markings.addOne(
                new PointMarking(1, { x: 52, y: 62 }, patternType.id)
            );

            mockSaveDialog.mockResolvedValueOnce(null);
            await generateShoeprintReportPdfWithDialog({
                reportDateTime: REPORT_DATE_TIME,
                performedBy: "Jan",
                department: "Lab",
                addressLines: [],
            });
            expect(mockWriteFile).not.toHaveBeenCalled();

            mockWriteFile.mockRejectedValueOnce(new Error("disk full"));
            await expect(
                generateShoeprintReportPdfWithDialog({
                    reportDateTime: REPORT_DATE_TIME,
                    reportLanguage: "en",
                    performedBy: "Jan",
                    department: "Lab",
                    addressLines: [],
                })
            ).rejects.toThrow("Shoeprint report failed at save-pdf: disk full");

            expect(mockI18n.language).toBe("pl");
            expect(document.querySelector(REPORT_ROOT_SELECTOR)).toBeNull();
        });
    });
});
