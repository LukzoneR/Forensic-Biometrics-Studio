/* eslint-disable max-classes-per-file */
import * as PIXI from "pixi.js";
import { PDFDocument } from "pdf-lib";
import html2canvas from "html2canvas";
import { save } from "@tauri-apps/plugin-dialog";
import { readFile, writeFile } from "@tauri-apps/plugin-fs";
import { getVersion } from "@tauri-apps/api/app";
import { invoke } from "@tauri-apps/api/core";
import i18n from "@/lib/locales/i18n";
import { getCanvas } from "@/components/pixi/canvas/hooks/useCanvas";
import { CANVAS_ID } from "@/components/pixi/canvas/hooks/useCanvasContext";
import { WorkingModeStore } from "@/lib/stores/WorkingMode";
import { MarkingsStore } from "@/lib/stores/Markings";
import { WORKING_MODE } from "@/views/selectMode";
import { MARKING_CLASS } from "@/lib/markings/MARKING_CLASS";
import { SIGNATURE_TYPE_NAME } from "@/lib/signature/signature-constants";
import { generateSignatureReportPdfWithDialog } from "@/lib/report/generate-signature-report-pdf";
import {
    TINY_PNG_BYTES,
    createMockHtml2Canvas,
    installCanvasAndBitmapMocks,
    makeLineMarking,
    makeMarkingType,
    makePolygonMarking,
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

const makeSprite = (name: string, path: string | null) => {
    const sprite = new PIXI.Sprite();
    sprite.name = name;
    (sprite as unknown as { path: string | null }).path = path;
    return sprite;
};

const SIG_OUTLINE_ID = "sig-outline";

const setupSignatureTypes = () => {
    const outlineType = makeMarkingType({
        id: SIG_OUTLINE_ID,
        name: SIGNATURE_TYPE_NAME.OUTLINE,
        displayName: "Outline",
        markingClass: MARKING_CLASS.POLYGON,
        category: WORKING_MODE.SIGNATURE,
    });
    const w1Type = makeMarkingType({
        id: "sig-w1",
        name: SIGNATURE_TYPE_NAME.W1,
        displayName: "W1",
        markingClass: MARKING_CLASS.LINE_SEGMENT,
        category: WORKING_MODE.SIGNATURE,
    });
    const w2Type = makeMarkingType({
        id: "sig-w2",
        name: SIGNATURE_TYPE_NAME.W2,
        displayName: "W2",
        markingClass: MARKING_CLASS.LINE_SEGMENT,
        category: WORKING_MODE.SIGNATURE,
    });
    setStoreMarkingTypes([outlineType, w1Type, w2Type]);
};

describe("generateSignatureReportPdfWithDialog", () => {
    let restoreCanvasMocks: (() => void) | undefined;

    beforeEach(() => {
        jest.clearAllMocks();
        const mocks = installCanvasAndBitmapMocks(400, 300);
        restoreCanvasMocks = mocks.restore;

        mockHtml2Canvas.mockImplementation(createMockHtml2Canvas());
        mockGetVersion.mockResolvedValue("0.6.12");
        mockInvoke.mockResolvedValue("sig-machine-id");
        mockReadFile.mockResolvedValue(TINY_PNG_BYTES);
        mockSave.mockResolvedValue("C:\\reports\\signature.pdf");
        mockWriteFile.mockResolvedValue(undefined);

        const leftSprite = makeSprite("sigA.png", "C:\\sigA.png");
        const rightSprite = makeSprite("sigB.png", "C:\\sigB.png");
        mockGetCanvas.mockImplementation((id: string) => ({
            viewport: {
                children: [id === CANVAS_ID.LEFT ? leftSprite : rightSprite],
            },
        }));

        setupSignatureTypes();
    });

    afterEach(() => {
        restoreCanvasMocks?.();
        MarkingsStore(CANVAS_ID.LEFT).actions.markings.reset();
        MarkingsStore(CANVAS_ID.RIGHT).actions.markings.reset();
    });

    it("rejects non-SIGNATURE mode, missing viewports/sprites, and missing outlines", async () => {
        const consoleErrorSpy = jest
            .spyOn(console, "error")
            .mockImplementation(() => undefined);

        WorkingModeStore.actions.setWorkingMode(WORKING_MODE.FINGERPRINT);
        await expect(
            generateSignatureReportPdfWithDialog({ reportLanguage: "en" })
        ).rejects.toThrow("check-working-mode");

        WorkingModeStore.actions.setWorkingMode(WORKING_MODE.SIGNATURE);
        mockGetCanvas.mockReturnValueOnce({ viewport: null });
        await expect(
            generateSignatureReportPdfWithDialog({ reportLanguage: "en" })
        ).rejects.toThrow("get-viewports");

        mockGetCanvas.mockReturnValueOnce({ viewport: { children: [] } });
        await expect(
            generateSignatureReportPdfWithDialog({ reportLanguage: "en" })
        ).rejects.toThrow("get-sprites");

        // No outlines in MarkingsStore -> compute-params error
        await expect(
            generateSignatureReportPdfWithDialog({ reportLanguage: "en" })
        ).rejects.toThrow("compute-params");

        consoleErrorSpy.mockRestore();
    });

    it("generates 5-page PDF including Spearman rank correlation when segment counts match", async () => {
        WorkingModeStore.actions.setWorkingMode(WORKING_MODE.SIGNATURE);
        await i18n.changeLanguage("pl");

        const squareA = [
            { x: 0, y: 0 },
            { x: 120, y: 0 },
            { x: 120, y: 80 },
            { x: 0, y: 80 },
        ];
        const squareB = [
            { x: 0, y: 0 },
            { x: 110, y: 0 },
            { x: 110, y: 75 },
            { x: 0, y: 75 },
        ];

        setStoreMarkings(CANVAS_ID.LEFT, [
            makePolygonMarking(1, squareA, SIG_OUTLINE_ID),
            makeLineMarking(2, 0, 0, 120, 0, "sig-w1"),
            makeLineMarking(3, 0, 0, 0, 80, "sig-w2"),
        ]);
        setStoreMarkings(CANVAS_ID.RIGHT, [
            makePolygonMarking(1, squareB, SIG_OUTLINE_ID),
            makeLineMarking(2, 0, 0, 110, 0, "sig-w1"),
            makeLineMarking(3, 0, 0, 0, 75, "sig-w2"),
        ]);

        await generateSignatureReportPdfWithDialog({
            reportDateTime: "09.12.2026 - 15:00:00",
            reportLanguage: "en",
            performedBy: "Dr. Forensics",
            department: "Graphology",
            addressLines: ["Main St 1"],
        });

        expect(i18n.language).toBe("pl");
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
        // Page 1 (meta) + Page 2 (params summary) + Page 3 (Spearman table) + 2 figure pages = 5
        expect(pdf.getPageCount()).toBe(5);
    });

    it("omits rank correlation page when segment counts differ and handles missing axes", async () => {
        WorkingModeStore.actions.setWorkingMode(WORKING_MODE.SIGNATURE);

        const quad = [
            { x: 0, y: 0 },
            { x: 100, y: 0 },
            { x: 100, y: 100 },
            { x: 0, y: 100 },
        ];
        const triangle = [
            { x: 0, y: 0 },
            { x: 100, y: 0 },
            { x: 50, y: 90 },
        ];

        setStoreMarkings(CANVAS_ID.LEFT, [
            makePolygonMarking(1, quad, SIG_OUTLINE_ID),
        ]);
        setStoreMarkings(CANVAS_ID.RIGHT, [
            makePolygonMarking(1, triangle, SIG_OUTLINE_ID),
        ]);

        await generateSignatureReportPdfWithDialog({
            reportDateTime: "09.12.2026 - 15:05:00",
            reportLanguage: "en",
        });

        const [, pdfBytes] = mockWriteFile.mock.calls[0] as [
            string,
            Uint8Array,
        ];
        const pdf = await PDFDocument.load(pdfBytes);
        // Page 1 (meta) + Page 2 (params summary) + 2 figure pages = 4 (no Spearman page)
        expect(pdf.getPageCount()).toBe(4);
    });
});
