/* eslint-disable no-param-reassign */
import type { TFunction } from "i18next";
import { MarkingClass } from "@/lib/markings/MarkingClass";
import { MarkingType } from "@/lib/markings/MarkingType";
import { MARKING_CLASS } from "@/lib/markings/MARKING_CLASS";
import { PointMarking } from "@/lib/markings/PointMarking";
import { RayMarking } from "@/lib/markings/RayMarking";
import { LineSegmentMarking } from "@/lib/markings/LineSegmentMarking";
import { PolygonMarking } from "@/lib/markings/PolygonMarking";
import { WORKING_MODE } from "@/views/selectMode";
import { CANVAS_ID } from "@/components/pixi/canvas/hooks/useCanvasContext";
import { MarkingsStore } from "@/lib/stores/Markings";
import { MarkingTypesStore } from "@/lib/stores/MarkingTypes/MarkingTypes";
import type { ShoeprintComparisonRun } from "@/lib/shoeprint/shoeprint-comparison";

/**
 * Valid 1x1 red PNG as base64 data URL that pdf-lib can genuinely embed.
 */
export const TINY_PNG_DATA_URL =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

/**
 * Valid 1x1 PNG binary payload.
 */
export const TINY_PNG_BYTES = new Uint8Array(
    Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
        "base64"
    )
);

export type MockCanvasContext2D = {
    fillStyle: string;
    strokeStyle: string;
    lineWidth: number;
    font: string;
    textAlign: string;
    textBaseline: string;
    fillRect: jest.Mock;
    strokeRect: jest.Mock;
    drawImage: jest.Mock;
    translate: jest.Mock;
    rotate: jest.Mock;
    setTransform: jest.Mock;
    beginPath: jest.Mock;
    moveTo: jest.Mock;
    lineTo: jest.Mock;
    stroke: jest.Mock;
    arc: jest.Mock;
    fill: jest.Mock;
    fillText: jest.Mock;
};

export const createMockCanvasContext = (): MockCanvasContext2D => ({
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    font: "",
    textAlign: "start",
    textBaseline: "alphabetic",
    fillRect: jest.fn(),
    strokeRect: jest.fn(),
    drawImage: jest.fn(),
    translate: jest.fn(),
    rotate: jest.fn(),
    setTransform: jest.fn(),
    beginPath: jest.fn(),
    moveTo: jest.fn(),
    lineTo: jest.fn(),
    stroke: jest.fn(),
    arc: jest.fn(),
    fill: jest.fn(),
    fillText: jest.fn(),
});

export const installCanvasAndBitmapMocks = (
    bitmapWidth = 400,
    bitmapHeight = 300
) => {
    const mockCtx = createMockCanvasContext();

    const getContextSpy = jest
        .spyOn(HTMLCanvasElement.prototype, "getContext")
        .mockImplementation(((contextId: string) => {
            if (contextId === "2d") {
                return mockCtx as unknown as CanvasRenderingContext2D;
            }
            return null;
        }) as typeof HTMLCanvasElement.prototype.getContext);

    const toDataUrlSpy = jest
        .spyOn(HTMLCanvasElement.prototype, "toDataURL")
        .mockReturnValue(TINY_PNG_DATA_URL);

    const originalCreateImageBitmap = global.createImageBitmap;
    const createImageBitmapMock = jest.fn().mockResolvedValue({
        width: bitmapWidth,
        height: bitmapHeight,
        close: jest.fn(),
    } as unknown as ImageBitmap);

    Object.defineProperty(global, "createImageBitmap", {
        value: createImageBitmapMock,
        configurable: true,
        writable: true,
    });

    const originalImageCompleteDescriptor = Object.getOwnPropertyDescriptor(
        HTMLImageElement.prototype,
        "complete"
    );
    Object.defineProperty(HTMLImageElement.prototype, "complete", {
        get: () => true,
        configurable: true,
    });

    const restore = () => {
        getContextSpy.mockRestore();
        toDataUrlSpy.mockRestore();
        if (originalImageCompleteDescriptor) {
            Object.defineProperty(
                HTMLImageElement.prototype,
                "complete",
                originalImageCompleteDescriptor
            );
        }
        if (originalCreateImageBitmap) {
            Object.defineProperty(global, "createImageBitmap", {
                value: originalCreateImageBitmap,
                configurable: true,
                writable: true,
            });
        } else {
            delete (global as { createImageBitmap?: unknown })
                .createImageBitmap;
        }
    };

    return {
        mockCtx,
        getContextSpy,
        toDataUrlSpy,
        createImageBitmapMock,
        restore,
    };
};

export const makeMarkingType = (
    overrides: Partial<MarkingType> = {}
): MarkingType => ({
    id: overrides.id ?? "type-1",
    name: overrides.name ?? "RidgeEnding",
    displayName: overrides.displayName ?? "Ridge ending",
    markingClass: overrides.markingClass ?? MARKING_CLASS.POINT,
    backgroundColor: overrides.backgroundColor ?? "#cc0000",
    textColor: overrides.textColor ?? "#ffffff",
    size: overrides.size ?? 10,
    category: overrides.category ?? WORKING_MODE.FINGERPRINT,
});

export const makePointMarking = (
    label: number,
    x: number,
    y: number,
    typeId = "type-1",
    ids: string[] | undefined = undefined
) => new PointMarking(label, { x, y }, typeId, ids);

export const makeRayMarking = (
    label: number,
    x: number,
    y: number,
    angleRad: number,
    typeId = "type-1",
    ids: string[] | undefined = undefined
) => new RayMarking(label, { x, y }, typeId, angleRad, ids);

export const makeLineMarking = (
    label: number,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    typeId = "type-line",
    ids: string[] | undefined = undefined
) =>
    new LineSegmentMarking(
        label,
        { x: x1, y: y1 },
        typeId,
        { x: x2, y: y2 },
        ids
    );

export const makePolygonMarking = (
    label: number,
    points: Array<{ x: number; y: number }>,
    typeId = "type-outline",
    ids: string[] | undefined = undefined
) =>
    new PolygonMarking(label, points[0] ?? { x: 0, y: 0 }, typeId, points, ids);

export const createIdentityReportT = () =>
    ((key: string) => key) as unknown as TFunction<"report">;

export const createIdentityKeywordsT = () =>
    ((key: string) => key) as unknown as TFunction<"keywords">;

export const setStoreMarkings = (
    canvasId: CANVAS_ID,
    markings: MarkingClass[]
) => {
    MarkingsStore(canvasId).state.set(draft => {
        draft.markings = markings;
        draft.markingsHash = crypto.randomUUID();
    });
};

export const setStoreMarkingTypes = (types: MarkingType[]) => {
    MarkingTypesStore.state.set(draft => {
        draft.types = types;
    });
};

export const createMockHtml2Canvas = () =>
    jest.fn().mockImplementation(async (element: HTMLElement) => {
        const isLandscape = element.classList.contains("landscape");
        const canvas = document.createElement("canvas");
        canvas.width = isLandscape ? 1123 : 794;
        canvas.height = isLandscape ? 794 : 1123;
        return canvas;
    });

export const makeShoeprintComparisonRun = (
    overrides: Partial<ShoeprintComparisonRun> = {}
): ShoeprintComparisonRun => ({
    result: {
        schemaVersion: 1,
        status: "ok",
        engine: {
            library: "shoeprintr",
            libraryVersion: "0.2.0",
            rVersion: "4.4.1",
            cores: 2,
        },
        parameters: {
            maxRotationAngle: 15,
            circleRadius: 150,
            seed: 42,
        },
        questioned: { points: 1200, width: 600, height: 1200 },
        known: { points: 1300, width: 620, height: 1220 },
        regions: [
            {
                index: 1,
                inputCenter: { x: 100, y: 200 },
                inputRadius: 150,
                referenceCenter: { x: 105, y: 198 },
                referenceRadius: 150,
                cliqueSize: 45,
                rotationAngle: 1.25,
                referenceOverlap: 0.72,
                inputOverlap: 0.68,
                medianSquaredDistance: 0.425,
            },
            {
                index: 2,
                inputCenter: { x: 300, y: 500 },
                inputRadius: 150,
                referenceCenter: { x: 302, y: 505 },
                referenceRadius: 150,
                cliqueSize: 38,
                rotationAngle: 1.5,
                referenceOverlap: 0.64,
                inputOverlap: 0.61,
                medianSquaredDistance: 0.512,
            },
            {
                index: 3,
                inputCenter: { x: 200, y: 900 },
                inputRadius: 150,
                referenceCenter: { x: 204, y: 896 },
                referenceRadius: 150,
                cliqueSize: 41,
                rotationAngle: 1.1,
                referenceOverlap: 0.69,
                inputOverlap: 0.65,
                medianSquaredDistance: 0.489,
            },
        ],
        regionPairs: [
            {
                pair: "1-2",
                inputDistance: 360,
                referenceDistance: 365,
                absoluteDifference: 5,
            },
            {
                pair: "1-3",
                inputDistance: 707,
                referenceDistance: 705,
                absoluteDifference: 2,
            },
            {
                pair: "2-3",
                inputDistance: 412,
                referenceDistance: 403,
                absoluteDifference: 9,
            },
        ],
        summary: {
            meanCliqueSize: 41.3,
            meanInputOverlap: 0.85,
            meanReferenceOverlap: 0.82,
            meanMedianSquaredDistance: 0.475,
            sdRotationAngle: 0.2,
            meanAbsoluteTriangleDifference: 5.3,
        },
        durationSeconds: 1.2,
        ...(overrides.result ?? {}),
    },
    extraction: {
        left: {
            points: [],
            rawPointCount: 3000,
            width: 600,
            height: 1200,
            unitsPerMm: 5,
            calibrated: true,
            threshold: 128,
            inverted: false,
            foregroundRatio: 0.22,
        },
        right: {
            points: [],
            rawPointCount: 3100,
            width: 620,
            height: 1220,
            unitsPerMm: 5,
            calibrated: true,
            threshold: 128,
            inverted: false,
            foregroundRatio: 0.23,
        },
        ...(overrides.extraction ?? {}),
    },
    scaleWarning:
        overrides.scaleWarning !== undefined ? overrides.scaleWarning : null,
    plotDataUrl:
        overrides.plotDataUrl !== undefined
            ? overrides.plotDataUrl
            : TINY_PNG_DATA_URL,
    startedAt: overrides.startedAt ?? "2026-12-09T12:00:00.000Z",
    durationMs: overrides.durationMs ?? 1200,
});
