/* eslint-disable max-classes-per-file, no-param-reassign, sonarjs/no-duplicate-string */
import {
    act,
    cleanup,
    render,
    screen,
    fireEvent,
    waitFor,
} from "@testing-library/react";
import { PDFDocument } from "pdf-lib";
import * as PIXI from "pixi.js";
import html2canvas from "html2canvas";
import { save } from "@tauri-apps/plugin-dialog";
import { readFile, writeFile } from "@tauri-apps/plugin-fs";
import { getVersion } from "@tauri-apps/api/app";
import { invoke } from "@tauri-apps/api/core";
import { toast } from "sonner";
import { showErrorDialog } from "@/lib/errors/showErrorDialog";
import { getCanvas } from "@/components/pixi/canvas/hooks/useCanvas";
import { CANVAS_ID } from "@/components/pixi/canvas/hooks/useCanvasContext";
import { WorkingModeStore } from "@/lib/stores/WorkingMode";
import { MarkingsStore } from "@/lib/stores/Markings";
import { GlobalSettingsStore, LANGUAGES } from "@/lib/stores/GlobalSettings";
import { ShoeprintComparisonStore } from "@/lib/stores/ShoeprintComparison";
import { TracingStore } from "@/lib/stores/Tracing/Tracing.store";
import { WORKING_MODE } from "@/views/selectMode";
import { MARKING_CLASS } from "@/lib/markings/MARKING_CLASS";
import { SIGNATURE_TYPE_NAME } from "@/lib/signature/signature-constants";
import { ReportDialog } from "@/components/dialogs/report/report-dialog";
import { ReportShoeprintDialog } from "@/components/dialogs/report/report-shoeprint-dialog";
import {
    TINY_PNG_BYTES,
    createMockHtml2Canvas,
    installCanvasAndBitmapMocks,
    makeLineMarking,
    makeMarkingType,
    makePointMarking,
    makePolygonMarking,
    makeShoeprintComparisonRun,
    setStoreMarkingTypes,
    setStoreMarkings,
} from "../helpers/reportTestUtils";

jest.mock("@/lib/utils/const", () => ({
    IS_DEV_ENVIRONMENT: false,
    ICON: {
        SIZE: 20,
        STROKE_WIDTH: 2,
    },
}));

jest.mock("react-i18next", () => ({
    useTranslation: () => ({
        t: (key: string) => key,
    }),
    initReactI18next: {
        type: "3rdParty",
        init: jest.fn(),
    },
}));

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

jest.mock("sonner", () => ({
    toast: {
        success: jest.fn(),
        error: jest.fn(),
    },
}));

jest.mock("@/lib/errors/showErrorDialog", () => ({
    showErrorDialog: jest.fn(),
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
const mockToastSuccess = toast.success as unknown as jest.Mock;
const mockToastError = toast.error as unknown as jest.Mock;
const mockShowErrorDialog = showErrorDialog as unknown as jest.Mock;

const makeSprite = (name: string, path: string | null) => {
    const sprite = new PIXI.Sprite();
    sprite.name = name;
    (sprite as unknown as { path: string | null }).path = path;
    return sprite;
};

describe("Report generation & PDF export E2E flows", () => {
    let restoreCanvasMocks: (() => void) | undefined;

    beforeEach(() => {
        jest.clearAllMocks();
        const mocks = installCanvasAndBitmapMocks(400, 300);
        restoreCanvasMocks = mocks.restore;

        mockHtml2Canvas.mockImplementation(createMockHtml2Canvas());
        mockGetVersion.mockResolvedValue("0.6.12");
        mockInvoke.mockResolvedValue("e2e-machine-id");
        mockReadFile.mockResolvedValue(TINY_PNG_BYTES);
        mockSave.mockResolvedValue("C:\\reports\\exported.pdf");
        mockWriteFile.mockResolvedValue(undefined);

        const leftSprite = makeSprite("evidence_left.png", "C:\\left.png");
        const rightSprite = makeSprite("evidence_right.png", "C:\\right.png");
        mockGetCanvas.mockImplementation((id: string) => ({
            viewport: {
                children: [id === CANVAS_ID.LEFT ? leftSprite : rightSprite],
            },
        }));

        GlobalSettingsStore.actions.settings.language.setLanguage(
            LANGUAGES.ENGLISH
        );
        GlobalSettingsStore.actions.settings.report.setReportSettings({
            performedBy: "Jan Kowalski",
            department: "Forensic Lab",
            addressLine1: "ul. Testowa 10",
            addressLine2: "00-001 Warszawa",
            addressLine3: "",
            addressLine4: "",
        });
    });

    afterEach(() => {
        cleanup();
        restoreCanvasMocks?.();
        MarkingsStore(CANVAS_ID.LEFT).actions.markings.reset();
        MarkingsStore(CANVAS_ID.RIGHT).actions.markings.reset();
        TracingStore(CANVAS_ID.LEFT).getState().clearPaths();
        TracingStore(CANVAS_ID.RIGHT).getState().clearPaths();
        ShoeprintComparisonStore.actions.clearResult();
    });

    it("completes full fingerprint report flow from ReportDialog to valid multi-page PDF", async () => {
        WorkingModeStore.actions.setWorkingMode(WORKING_MODE.FINGERPRINT);
        setStoreMarkingTypes([
            makeMarkingType({
                id: "fp-type-1",
                name: "RidgeEnding",
                displayName: "Ridge ending",
                markingClass: MARKING_CLASS.POINT,
                category: WORKING_MODE.FINGERPRINT,
            }),
        ]);

        // Initially disabled when no markings exist
        const { rerender } = render(<ReportDialog />);
        const triggerButton = screen.getByTitle("Generate report");
        expect(triggerButton).toBeDisabled();

        // Populate matched markings on both canvases
        act(() => {
            setStoreMarkings(CANVAS_ID.LEFT, [
                makePointMarking(1, 80, 90, "fp-type-1", ["pair-1"]),
                makePointMarking(2, 160, 140, "fp-type-1", ["pair-2"]),
            ]);
            setStoreMarkings(CANVAS_ID.RIGHT, [
                makePointMarking(1, 85, 92, "fp-type-1", ["pair-1"]),
                makePointMarking(2, 162, 145, "fp-type-1", ["pair-2"]),
            ]);
        });
        rerender(<ReportDialog />);

        expect(triggerButton).toBeEnabled();
        fireEvent.click(triggerButton);

        // Dialog opens with defaults from GlobalSettingsStore
        expect(
            await screen.findByText("Report generation")
        ).toBeInTheDocument();
        expect(screen.getByLabelText("Performed by")).toHaveValue(
            "Jan Kowalski"
        );

        // Deselect feature #2 so only feature #1 remains selected
        fireEvent.click(screen.getByText("Feature #2"));

        // Customize metadata and select English report language
        fireEvent.change(screen.getByLabelText("Performed by"), {
            target: { value: "Dr. Anna Nowak" },
        });
        fireEvent.change(screen.getByLabelText("Language"), {
            target: { value: "en" },
        });

        // Submit generation
        const generateButtons = screen.getAllByRole("button", {
            name: "Generate report",
        });
        const submitButton = generateButtons[generateButtons.length - 1];
        expect(submitButton).toBeDefined();
        fireEvent.click(submitButton!);

        await waitFor(() => {
            expect(mockWriteFile).toHaveBeenCalledTimes(1);
        });

        expect(mockSave).toHaveBeenCalledWith(
            expect.objectContaining({
                defaultPath: expect.stringMatching(
                    /^report-[a-f0-9]{32}\.pdf$/
                ),
            })
        );

        const [savedPath, pdfBytes] = mockWriteFile.mock.calls[0] as [
            string,
            Uint8Array,
        ];
        expect(savedPath).toBe("C:\\reports\\exported.pdf");
        expect(Buffer.from(pdfBytes.slice(0, 5)).toString("ascii")).toBe(
            "%PDF-"
        );

        const pdf = await PDFDocument.load(pdfBytes);
        // 1 meta + 4 figures + 1 landscape overview + 1 detail table = 7 pages
        expect(pdf.getPageCount()).toBe(7);
        const overviewSize = pdf.getPage(5).getSize();
        expect(overviewSize.width).toBeGreaterThan(overviewSize.height);

        expect(mockToastSuccess).toHaveBeenCalledWith("Report generated");
        expect(document.querySelector(".report-root")).toBeNull();
    });

    it("completes full signature report flow from ReportDialog to 5-page PDF", async () => {
        WorkingModeStore.actions.setWorkingMode(WORKING_MODE.SIGNATURE);
        setStoreMarkingTypes([
            makeMarkingType({
                id: "sig-outline",
                name: SIGNATURE_TYPE_NAME.OUTLINE,
                displayName: "Outline",
                markingClass: MARKING_CLASS.POLYGON,
                category: WORKING_MODE.SIGNATURE,
            }),
            makeMarkingType({
                id: "sig-w1",
                name: SIGNATURE_TYPE_NAME.W1,
                displayName: "W1",
                markingClass: MARKING_CLASS.LINE_SEGMENT,
                category: WORKING_MODE.SIGNATURE,
            }),
            makeMarkingType({
                id: "sig-w2",
                name: SIGNATURE_TYPE_NAME.W2,
                displayName: "W2",
                markingClass: MARKING_CLASS.LINE_SEGMENT,
                category: WORKING_MODE.SIGNATURE,
            }),
        ]);

        setStoreMarkings(CANVAS_ID.LEFT, [
            makePolygonMarking(
                1,
                [
                    { x: 10, y: 10 },
                    { x: 110, y: 10 },
                    { x: 110, y: 90 },
                    { x: 10, y: 90 },
                ],
                "sig-outline"
            ),
            makeLineMarking(2, 10, 10, 110, 10, "sig-w1"),
            makeLineMarking(3, 10, 10, 10, 90, "sig-w2"),
        ]);
        setStoreMarkings(CANVAS_ID.RIGHT, [
            makePolygonMarking(
                1,
                [
                    { x: 15, y: 15 },
                    { x: 115, y: 15 },
                    { x: 115, y: 85 },
                    { x: 15, y: 85 },
                ],
                "sig-outline"
            ),
            makeLineMarking(2, 15, 15, 115, 15, "sig-w1"),
            makeLineMarking(3, 15, 15, 15, 85, "sig-w2"),
        ]);

        render(<ReportDialog />);
        const triggerButton = screen.getByTitle("Generate report");
        expect(triggerButton).toBeEnabled();
        fireEvent.click(triggerButton);

        expect(
            await screen.findByText("Report generation")
        ).toBeInTheDocument();
        // Fingerprint-only feature selection column must not appear in signature mode
        expect(screen.queryByText("Include matched only")).toBeNull();

        const generateButtons = screen.getAllByRole("button", {
            name: "Generate report",
        });
        fireEvent.click(generateButtons[generateButtons.length - 1]!);

        await waitFor(() => {
            expect(mockWriteFile).toHaveBeenCalledTimes(1);
        });

        expect(mockSave).toHaveBeenCalledWith(
            expect.objectContaining({
                defaultPath: expect.stringMatching(
                    /^signature-report-[a-f0-9]{32}\.pdf$/
                ),
            })
        );

        const [, pdfBytes] = mockWriteFile.mock.calls[0] as [
            string,
            Uint8Array,
        ];
        const pdf = await PDFDocument.load(pdfBytes);
        expect(pdf.getPageCount()).toBe(5);
        expect(mockToastSuccess).toHaveBeenCalledWith("Report generated");
        expect(document.querySelector(".report-root")).toBeNull();
    });

    it("completes full shoeprint report flow including comparison pages from ReportShoeprintDialog", async () => {
        WorkingModeStore.actions.setWorkingMode(WORKING_MODE.SHOEPRINT);
        setStoreMarkingTypes([
            makeMarkingType({
                id: "sp-p",
                displayName: "P: Wave pattern",
                markingClass: MARKING_CLASS.POINT,
                category: WORKING_MODE.SHOEPRINT,
            }),
            makeMarkingType({
                id: "sp-g",
                displayName: "G: Heel wear",
                markingClass: MARKING_CLASS.POINT,
                category: WORKING_MODE.SHOEPRINT,
            }),
            makeMarkingType({
                id: "sp-u",
                displayName: "U: Deep cut",
                markingClass: MARKING_CLASS.POINT,
                category: WORKING_MODE.SHOEPRINT,
            }),
        ]);

        setStoreMarkings(CANVAS_ID.LEFT, [
            makePointMarking(1, 50, 60, "sp-p"),
            makePointMarking(2, 120, 130, "sp-g"),
            makePointMarking(3, 210, 180, "sp-u"),
        ]);
        setStoreMarkings(CANVAS_ID.RIGHT, [
            makePointMarking(1, 52, 61, "sp-p"),
            makePointMarking(2, 122, 132, "sp-g"),
            makePointMarking(3, 212, 182, "sp-u"),
        ]);

        ShoeprintComparisonStore.state.set(draft => {
            draft.run = makeShoeprintComparisonRun();
        });

        render(<ReportShoeprintDialog />);
        const triggerButton = screen.getByTitle("Generate report");
        expect(triggerButton).toBeEnabled();
        fireEvent.click(triggerButton);

        expect(
            await screen.findByText("Report generation")
        ).toBeInTheDocument();

        fireEvent.change(screen.getByLabelText("Report title"), {
            target: { value: "Custom Footwear Analysis Report" },
        });
        fireEvent.change(screen.getByLabelText("Unique features color"), {
            target: { value: "green" },
        });

        const generateButtons = screen.getAllByRole("button", {
            name: "Generate report",
        });
        fireEvent.click(generateButtons[generateButtons.length - 1]!);

        await waitFor(() => {
            expect(mockWriteFile).toHaveBeenCalledTimes(1);
        });

        expect(mockSave).toHaveBeenCalledWith(
            expect.objectContaining({
                defaultPath: expect.stringMatching(
                    /^shoeprint-report-[a-f0-9]{32}\.pdf$/
                ),
            })
        );

        const [, pdfBytes] = mockWriteFile.mock.calls[0] as [
            string,
            Uint8Array,
        ];
        const pdf = await PDFDocument.load(pdfBytes);
        // 1 meta + 4 figures + 1 P: + 1 G: + 1 U: overview + 1 U: details + 2 comparison = 11 pages
        expect(pdf.getPageCount()).toBe(11);
        expect(mockToastSuccess).toHaveBeenCalledWith("Report generated");
        expect(document.querySelector(".report-root")).toBeNull();
    });

    it("handles canceled save dialog without writing file or leaving DOM artifacts", async () => {
        WorkingModeStore.actions.setWorkingMode(WORKING_MODE.FINGERPRINT);
        setStoreMarkingTypes([
            makeMarkingType({
                id: "fp-type-1",
                category: WORKING_MODE.FINGERPRINT,
            }),
        ]);
        setStoreMarkings(CANVAS_ID.LEFT, [
            makePointMarking(1, 50, 50, "fp-type-1", ["m-1"]),
        ]);
        setStoreMarkings(CANVAS_ID.RIGHT, [
            makePointMarking(1, 55, 55, "fp-type-1", ["m-1"]),
        ]);

        mockSave.mockResolvedValueOnce(null);
        render(<ReportDialog />);
        fireEvent.click(screen.getByTitle("Generate report"));
        expect(
            await screen.findByText("Report generation")
        ).toBeInTheDocument();

        const generateButtons = screen.getAllByRole("button", {
            name: "Generate report",
        });
        fireEvent.click(generateButtons[generateButtons.length - 1]!);

        await waitFor(() => {
            expect(mockSave).toHaveBeenCalledTimes(1);
        });
        await waitFor(() => {
            expect(screen.queryByText("Report generation")).toBeNull();
        });
        expect(mockWriteFile).not.toHaveBeenCalled();
        expect(mockShowErrorDialog).not.toHaveBeenCalled();
        expect(document.querySelector(".report-root")).toBeNull();
    });

    it("surfaces export errors via toast and error dialog and re-enables retry", async () => {
        const consoleErrorSpy = jest
            .spyOn(console, "error")
            .mockImplementation(() => undefined);

        WorkingModeStore.actions.setWorkingMode(WORKING_MODE.FINGERPRINT);
        setStoreMarkingTypes([
            makeMarkingType({
                id: "fp-type-1",
                category: WORKING_MODE.FINGERPRINT,
            }),
        ]);
        setStoreMarkings(CANVAS_ID.LEFT, [
            makePointMarking(1, 50, 50, "fp-type-1", ["m-1"]),
        ]);
        setStoreMarkings(CANVAS_ID.RIGHT, [
            makePointMarking(1, 55, 55, "fp-type-1", ["m-1"]),
        ]);

        mockReadFile.mockRejectedValueOnce(new Error("disk read failed"));
        render(<ReportDialog />);
        fireEvent.click(screen.getByTitle("Generate report"));
        expect(
            await screen.findByText("Report generation")
        ).toBeInTheDocument();

        const generateButtons = screen.getAllByRole("button", {
            name: "Generate report",
        });
        const submitButton = generateButtons[generateButtons.length - 1]!;
        fireEvent.click(submitButton);

        await waitFor(() => {
            expect(mockShowErrorDialog).toHaveBeenCalledWith(
                expect.stringContaining("disk read failed"),
                "error"
            );
        });
        expect(mockToastError).toHaveBeenCalled();
        expect(submitButton).toBeEnabled();

        consoleErrorSpy.mockRestore();
    });
});
