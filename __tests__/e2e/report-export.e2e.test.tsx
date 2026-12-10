// eslint-disable-next-line import/order
import {
    mockExtractCanvas,
    mockGetCanvas,
    mockGetVersion,
    mockHtml2Canvas,
    mockI18n,
    mockInvoke,
    mockMessageDialog,
    mockReadFile,
    mockSaveDialog,
    mockWriteFile,
} from "../__helpers__/reportModuleMocks";
// eslint-disable-next-line import/order
import {
    mockToastError,
    mockToastSuccess,
} from "../__helpers__/reportE2eMocks";
import React from "react";
import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
} from "@testing-library/react";
import { PDFDocument } from "pdf-lib";
import * as PIXI from "pixi.js";
import { ReportDialog } from "@/components/dialogs/report/report-dialog";
import { ReportShoeprintDialog } from "@/components/dialogs/report/report-shoeprint-dialog";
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
    TINY_PNG_BYTES,
    createSampleShoeprintComparisonRun,
    installCanvasAndBitmapMocks,
    type CanvasMockHandle,
} from "../__helpers__/reportTestHelpers";

const GENERATE_REPORT_LABEL = "Generate report";
const REPORT_GENERATION_TITLE = "Report generation";
const REPORT_GENERATED_TOAST = "Report generated";
const REPORT_ROOT_SELECTOR = ".report-root";
const PERMISSION_DENIED_ERROR = "permission denied";

const makeSprite = (name: string, path: string) => {
    const sprite = new PIXI.Sprite();
    sprite.name = name;
    (sprite as unknown as { path: string }).path = path;
    return sprite;
};

const makeType = (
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

const parseWrittenPdf = async (callIndex = 0) => {
    const call = mockWriteFile.mock.calls.at(callIndex);
    const writtenPath = call?.[0];
    const writtenBytes = call?.[1];
    expect(typeof writtenPath).toBe("string");
    expect(writtenBytes).toBeInstanceOf(Uint8Array);
    const bytes = writtenBytes as Uint8Array;
    const header = Buffer.from(bytes.subarray(0, 5)).toString("ascii");
    expect(header).toBe("%PDF-");
    const pdf = await PDFDocument.load(bytes);
    return { writtenPath: writtenPath as string, pdf };
};

describe("Report generation and PDF export E2E flows", () => {
    let canvasMocks: CanvasMockHandle;
    let renderedPages: string[];
    let consoleErrorSpy: jest.SpyInstance;
    let originalResizeObserver: typeof ResizeObserver | undefined;

    beforeAll(() => {
        const globalWithObserver = global as typeof global & {
            ResizeObserver?: typeof ResizeObserver;
        };
        originalResizeObserver = globalWithObserver.ResizeObserver;
        if (!globalWithObserver.ResizeObserver) {
            class MockResizeObserver {
                observe = jest.fn();

                unobserve = jest.fn();

                disconnect = jest.fn();
            }
            globalWithObserver.ResizeObserver =
                MockResizeObserver as unknown as typeof ResizeObserver;
        }
    });

    afterAll(() => {
        const globalWithObserver = global as typeof global & {
            ResizeObserver?: typeof ResizeObserver;
        };
        if (originalResizeObserver) {
            globalWithObserver.ResizeObserver = originalResizeObserver;
        }
    });

    beforeEach(() => {
        jest.clearAllMocks();
        renderedPages = [];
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
            renderedPages.push(element.innerHTML);
            const canvas = document.createElement("canvas");
            canvas.width = element.classList.contains("landscape") ? 1123 : 794;
            canvas.height = element.classList.contains("landscape")
                ? 794
                : 1123;
            return canvas;
        });

        mockGetCanvas.mockImplementation((id: CANVAS_ID) => {
            const sprite =
                id === CANVAS_ID.LEFT
                    ? makeSprite("left-sample.png", "/case/left-sample.png")
                    : makeSprite("right-sample.png", "/case/right-sample.png");
            return { viewport: { children: [sprite] } };
        });

        mockReadFile.mockResolvedValue(TINY_PNG_BYTES);
        mockWriteFile.mockResolvedValue(undefined);
        mockSaveDialog.mockResolvedValue("/exports/final-report.pdf");
        mockMessageDialog.mockResolvedValue("ok");
        mockGetVersion.mockResolvedValue("0.6.12");
        mockInvoke.mockResolvedValue("E2E-HOST-001");

        mockI18n.language = "pl";
        GlobalSettingsStore.actions.settings.language.setLanguage(
            LANGUAGES.POLISH
        );
        GlobalSettingsStore.actions.settings.report.setReportSettings({
            performedBy: "Jan Kowalski",
            department: "Wydział Badań Kryminalistycznych",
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
    });

    afterEach(() => {
        cleanup();
        canvasMocks.restore();
        consoleErrorSpy.mockRestore();
    });

    describe("Fingerprint workflow (ReportDialog -> PDF)", () => {
        const ridgeType = makeType(
            "fp-ridge",
            "ridgeending",
            "Ridge ending",
            MARKING_CLASS.RAY,
            WORKING_MODE.FINGERPRINT
        );

        beforeEach(() => {
            WorkingModeStore.actions.setWorkingMode(WORKING_MODE.FINGERPRINT);
            MarkingTypesStore.actions.types.addMany([ridgeType]);
        });

        it("completes full user flow from dialog open, editing options, feature selection, to valid PDF export", async () => {
            const { rerender } = render(<ReportDialog />);

            const trigger = screen.getByTitle(GENERATE_REPORT_LABEL);
            expect(trigger).toBeDisabled();

            MarkingsStore(CANVAS_ID.LEFT).actions.markings.addMany([
                new RayMarking(1, { x: 80, y: 80 }, ridgeType.id, 0.3, [
                    "match-1",
                ]),
                new RayMarking(2, { x: 140, y: 120 }, ridgeType.id, 0.7, [
                    "left-only-id",
                ]),
            ]);
            MarkingsStore(CANVAS_ID.RIGHT).actions.markings.addMany([
                new RayMarking(1, { x: 82, y: 82 }, ridgeType.id, 0.1, [
                    "match-1",
                ]),
                new RayMarking(2, { x: 145, y: 122 }, ridgeType.id, 0.5, [
                    "right-only-id",
                ]),
            ]);

            rerender(<ReportDialog />);
            expect(trigger).toBeEnabled();

            fireEvent.click(trigger);

            await screen.findByText(REPORT_GENERATION_TITLE);

            const performedByInput = screen.getByLabelText("Performed by");
            expect(performedByInput).toHaveValue("Jan Kowalski");
            fireEvent.change(performedByInput, {
                target: { value: "Ewa Ekspert" },
            });

            const departmentInput = screen.getByLabelText("Department");
            fireEvent.change(departmentInput, {
                target: { value: "Laboratorium Daktyloskopii" },
            });

            const languageSelect = screen.getByLabelText("Language");
            fireEvent.change(languageSelect, { target: { value: "en" } });

            const matchedOnlyCheckbox = screen.getByLabelText(
                "Include matched only"
            );
            expect(matchedOnlyCheckbox).toBeChecked();
            fireEvent.click(matchedOnlyCheckbox);
            expect(matchedOnlyCheckbox).not.toBeChecked();

            const feature2Card = screen.getByText("Feature #2").closest("div");
            expect(feature2Card).not.toBeNull();
            fireEvent.click(feature2Card as HTMLElement);

            const submitButton = screen.getByRole("button", {
                name: GENERATE_REPORT_LABEL,
            });
            fireEvent.click(submitButton);

            await waitFor(() => {
                expect(mockWriteFile).toHaveBeenCalledTimes(1);
            });

            const { writtenPath, pdf } = await parseWrittenPdf(0);
            expect(writtenPath).toBe("/exports/final-report.pdf");
            expect(pdf.getPageCount()).toBe(7);
            expect(renderedPages[0]).toContain("Ewa Ekspert");
            expect(renderedPages[0]).toContain("Laboratorium Daktyloskopii");

            await waitFor(() => {
                expect(mockToastSuccess).toHaveBeenCalledWith(
                    REPORT_GENERATED_TOAST
                );
            });
            await waitFor(() => {
                expect(
                    screen.queryByText(REPORT_GENERATION_TITLE)
                ).not.toBeInTheDocument();
            });
            expect(mockI18n.language).toBe("pl");
            expect(document.querySelector(REPORT_ROOT_SELECTOR)).toBeNull();
        });

        it("surfaces error dialog and toast when PDF write fails and restores i18n language", async () => {
            MarkingsStore(CANVAS_ID.LEFT).actions.markings.addOne(
                new PointMarking(1, { x: 50, y: 50 }, ridgeType.id, ["m-1"])
            );
            MarkingsStore(CANVAS_ID.RIGHT).actions.markings.addOne(
                new PointMarking(1, { x: 55, y: 55 }, ridgeType.id, ["m-1"])
            );

            mockWriteFile.mockRejectedValueOnce(
                new Error(PERMISSION_DENIED_ERROR)
            );

            render(<ReportDialog />);
            fireEvent.click(screen.getByTitle(GENERATE_REPORT_LABEL));
            await screen.findByText(REPORT_GENERATION_TITLE);

            fireEvent.change(screen.getByLabelText("Language"), {
                target: { value: "en" },
            });
            fireEvent.click(
                screen.getByRole("button", { name: GENERATE_REPORT_LABEL })
            );

            await waitFor(() => {
                expect(mockToastError).toHaveBeenCalledWith(
                    expect.stringContaining(PERMISSION_DENIED_ERROR)
                );
            });
            expect(mockMessageDialog).toHaveBeenCalledWith(
                expect.stringContaining(PERMISSION_DENIED_ERROR),
                { kind: "error" }
            );
            expect(
                screen.getByText(REPORT_GENERATION_TITLE)
            ).toBeInTheDocument();
            expect(mockI18n.language).toBe("pl");
        });
    });

    describe("Signature workflow (ReportDialog -> Signature PDF)", () => {
        const outlineType = makeType(
            "sig-outline",
            SIGNATURE_TYPE_NAME.OUTLINE,
            SIGNATURE_TYPE_NAME.OUTLINE,
            MARKING_CLASS.POLYGON,
            WORKING_MODE.SIGNATURE
        );
        const w1Type = makeType(
            "sig-w1",
            SIGNATURE_TYPE_NAME.W1,
            SIGNATURE_TYPE_NAME.W1,
            MARKING_CLASS.LINE_SEGMENT,
            WORKING_MODE.SIGNATURE
        );

        beforeEach(() => {
            WorkingModeStore.actions.setWorkingMode(WORKING_MODE.SIGNATURE);
            MarkingTypesStore.actions.types.addMany([outlineType, w1Type]);
        });

        it("enables trigger only once both signature outlines exist and exports 5-page GRAFOTYP PDF", async () => {
            const { rerender } = render(<ReportDialog />);
            const trigger = screen.getByTitle(GENERATE_REPORT_LABEL);
            expect(trigger).toBeDisabled();

            MarkingsStore(CANVAS_ID.LEFT).actions.markings.addMany([
                new PolygonMarking(1, { x: 0, y: 0 }, outlineType.id, [
                    { x: 0, y: 0 },
                    { x: 120, y: 0 },
                    { x: 120, y: 60 },
                    { x: 0, y: 60 },
                ]),
                new LineSegmentMarking(2, { x: 0, y: 0 }, w1Type.id, {
                    x: 120,
                    y: 0,
                }),
            ]);
            rerender(<ReportDialog />);
            expect(trigger).toBeDisabled();

            MarkingsStore(CANVAS_ID.RIGHT).actions.markings.addMany([
                new PolygonMarking(1, { x: 0, y: 0 }, outlineType.id, [
                    { x: 0, y: 0 },
                    { x: 115, y: 0 },
                    { x: 115, y: 58 },
                    { x: 0, y: 58 },
                ]),
                new LineSegmentMarking(2, { x: 0, y: 0 }, w1Type.id, {
                    x: 115,
                    y: 0,
                }),
            ]);
            rerender(<ReportDialog />);
            expect(trigger).toBeEnabled();

            fireEvent.click(trigger);
            await screen.findByText(REPORT_GENERATION_TITLE);

            expect(
                screen.queryByLabelText("Include matched only")
            ).not.toBeInTheDocument();

            fireEvent.click(
                screen.getByRole("button", { name: GENERATE_REPORT_LABEL })
            );

            await waitFor(() => {
                expect(mockWriteFile).toHaveBeenCalledTimes(1);
            });

            const { pdf } = await parseWrittenPdf(0);
            expect(pdf.getPageCount()).toBe(5);
            expect(mockSaveDialog).toHaveBeenCalledWith(
                expect.objectContaining({
                    defaultPath: expect.stringMatching(
                        /^signature-report-[0-9a-f]{32}\.pdf$/
                    ),
                })
            );
            await waitFor(() => {
                expect(mockToastSuccess).toHaveBeenCalledWith(
                    REPORT_GENERATED_TOAST
                );
            });
        });
    });

    describe("Shoeprint workflow (ReportShoeprintDialog -> Shoeprint PDF)", () => {
        const patternType = makeType(
            "sp-p",
            "pattern",
            "P: Zigzag",
            MARKING_CLASS.POINT,
            WORKING_MODE.SHOEPRINT
        );
        const groupType = makeType(
            "sp-g",
            "group",
            "G: Heel wear",
            MARKING_CLASS.POINT,
            WORKING_MODE.SHOEPRINT
        );
        const uniqueType = makeType(
            "sp-u",
            "unique",
            "U: Notch",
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

        it("runs end-to-end shoeprint export with custom title, green callouts, and comparison pages", async () => {
            const { rerender } = render(<ReportShoeprintDialog />);
            const trigger = screen.getByTitle(GENERATE_REPORT_LABEL);
            expect(trigger).toBeDisabled();

            MarkingsStore(CANVAS_ID.LEFT).actions.markings.addMany([
                new PointMarking(1, { x: 40, y: 50 }, patternType.id),
                new PointMarking(2, { x: 90, y: 100 }, groupType.id),
                new LineSegmentMarking(3, { x: 140, y: 140 }, uniqueType.id, {
                    x: 180,
                    y: 160,
                }),
            ]);
            MarkingsStore(CANVAS_ID.RIGHT).actions.markings.addMany([
                new PointMarking(1, { x: 42, y: 52 }, patternType.id),
                new PointMarking(2, { x: 92, y: 102 }, groupType.id),
                new LineSegmentMarking(3, { x: 142, y: 142 }, uniqueType.id, {
                    x: 182,
                    y: 162,
                }),
            ]);
            ShoeprintComparisonStore.state.set(draft => {
                // eslint-disable-next-line no-param-reassign
                draft.run = createSampleShoeprintComparisonRun();
            });

            rerender(<ReportShoeprintDialog />);
            expect(trigger).toBeEnabled();

            fireEvent.click(trigger);
            await screen.findByText(REPORT_GENERATION_TITLE);

            const comparisonSwitch = screen.getByRole("switch");
            expect(comparisonSwitch).toBeEnabled();
            expect(comparisonSwitch).toHaveAttribute("data-state", "checked");

            fireEvent.change(screen.getByLabelText("Report title"), {
                target: { value: "Opinia traseologiczna #42" },
            });
            fireEvent.change(screen.getByLabelText("Unique features color"), {
                target: { value: "green" },
            });
            fireEvent.change(screen.getByLabelText("Language"), {
                target: { value: "en" },
            });

            fireEvent.click(
                screen.getByRole("button", { name: GENERATE_REPORT_LABEL })
            );

            await waitFor(() => {
                expect(mockWriteFile).toHaveBeenCalledTimes(1);
            });

            const { pdf } = await parseWrittenPdf(0);
            expect(pdf.getPageCount()).toBe(11);
            expect(renderedPages[0]).toContain("Opinia traseologiczna #42");
            expect(mockI18n.language).toBe("pl");
            expect(document.querySelector(REPORT_ROOT_SELECTOR)).toBeNull();

            await waitFor(() => {
                expect(mockToastSuccess).toHaveBeenCalledWith(
                    REPORT_GENERATED_TOAST
                );
            });
            await waitFor(() => {
                expect(
                    screen.queryByText(REPORT_GENERATION_TITLE)
                ).not.toBeInTheDocument();
            });
        });

        it("disables comparison switch when no comparison run exists and handles export failure", async () => {
            MarkingsStore(CANVAS_ID.LEFT).actions.markings.addOne(
                new PointMarking(1, { x: 40, y: 50 }, patternType.id)
            );
            MarkingsStore(CANVAS_ID.RIGHT).actions.markings.addOne(
                new PointMarking(1, { x: 42, y: 52 }, patternType.id)
            );

            mockWriteFile.mockRejectedValueOnce(new Error("io error"));

            render(<ReportShoeprintDialog />);
            fireEvent.click(screen.getByTitle(GENERATE_REPORT_LABEL));
            await screen.findByText(REPORT_GENERATION_TITLE);

            const comparisonSwitch = screen.getByRole("switch");
            expect(comparisonSwitch).toBeDisabled();

            fireEvent.click(
                screen.getByRole("button", { name: GENERATE_REPORT_LABEL })
            );

            await waitFor(() => {
                expect(mockMessageDialog).toHaveBeenCalledWith(
                    expect.stringContaining("io error"),
                    { kind: "error" }
                );
            });
            expect(document.querySelector(REPORT_ROOT_SELECTOR)).toBeNull();
        });
    });
});
