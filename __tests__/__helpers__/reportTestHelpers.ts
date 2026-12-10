import type { TFunction } from "i18next";
import type { ShoeprintComparisonRun } from "@/lib/shoeprint/shoeprint-comparison";

export const TINY_PNG_BASE64 =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

export const TINY_PNG_DATA_URL = `data:image/png;base64,${TINY_PNG_BASE64}`;

export const TINY_PNG_BYTES = Uint8Array.from(
    Buffer.from(TINY_PNG_BASE64, "base64")
);

export interface MockCanvas2DContext {
    fillStyle: string;
    strokeStyle: string;
    lineWidth: number;
    font: string;
    textAlign: string;
    textBaseline: string;
    fillRect: jest.Mock;
    strokeRect: jest.Mock;
    drawImage: jest.Mock;
    beginPath: jest.Mock;
    moveTo: jest.Mock;
    lineTo: jest.Mock;
    arc: jest.Mock;
    fill: jest.Mock;
    stroke: jest.Mock;
    fillText: jest.Mock;
    translate: jest.Mock;
    rotate: jest.Mock;
    setTransform: jest.Mock;
}

export const createMockCanvas2DContext = (): MockCanvas2DContext => ({
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    font: "",
    textAlign: "left",
    textBaseline: "alphabetic",
    fillRect: jest.fn(),
    strokeRect: jest.fn(),
    drawImage: jest.fn(),
    beginPath: jest.fn(),
    moveTo: jest.fn(),
    lineTo: jest.fn(),
    arc: jest.fn(),
    fill: jest.fn(),
    stroke: jest.fn(),
    fillText: jest.fn(),
    translate: jest.fn(),
    rotate: jest.fn(),
    setTransform: jest.fn(),
});

export interface CanvasMockHandle {
    contexts: MockCanvas2DContext[];
    createImageBitmapMock: jest.Mock<Promise<ImageBitmap>, [Blob]>;
    restore: () => void;
}

export const installCanvasAndBitmapMocks = (
    bitmapSize?: { width: number; height: number },
    options?: { returnNullContext?: boolean }
): CanvasMockHandle => {
    const resolvedSize = bitmapSize ?? { width: 400, height: 300 };
    const contexts: MockCanvas2DContext[] = [];
    const originalGetContext = HTMLCanvasElement.prototype.getContext;
    const originalToDataURL = HTMLCanvasElement.prototype.toDataURL;
    const originalImgCompleteDesc = Object.getOwnPropertyDescriptor(
        HTMLImageElement.prototype,
        "complete"
    );
    const globalWithBitmap = global as unknown as {
        createImageBitmap?: (source: Blob) => Promise<ImageBitmap>;
    };
    const originalCreateImageBitmap = globalWithBitmap.createImageBitmap;

    Object.defineProperty(HTMLImageElement.prototype, "complete", {
        configurable: true,
        get: () => true,
    });

    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
        configurable: true,
        writable: true,
        value: jest.fn((contextId: string) => {
            if (contextId !== "2d" || options?.returnNullContext) {
                return null;
            }
            const ctx = createMockCanvas2DContext();
            contexts.push(ctx);
            return ctx as unknown as CanvasRenderingContext2D;
        }),
    });

    Object.defineProperty(HTMLCanvasElement.prototype, "toDataURL", {
        configurable: true,
        writable: true,
        value: jest.fn(() => TINY_PNG_DATA_URL),
    });

    const createImageBitmapMock = jest.fn<Promise<ImageBitmap>, [Blob]>(
        async () => ({
            width: resolvedSize.width,
            height: resolvedSize.height,
            close: jest.fn(),
        })
    );

    globalWithBitmap.createImageBitmap = createImageBitmapMock;

    return {
        contexts,
        createImageBitmapMock,
        restore: () => {
            Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
                configurable: true,
                writable: true,
                value: originalGetContext,
            });
            Object.defineProperty(HTMLCanvasElement.prototype, "toDataURL", {
                configurable: true,
                writable: true,
                value: originalToDataURL,
            });
            if (originalImgCompleteDesc) {
                Object.defineProperty(
                    HTMLImageElement.prototype,
                    "complete",
                    originalImgCompleteDesc
                );
            }
            if (originalCreateImageBitmap) {
                globalWithBitmap.createImageBitmap = originalCreateImageBitmap;
            } else {
                Reflect.deleteProperty(globalWithBitmap, "createImageBitmap");
            }
        },
    };
};

export const createIdentityT = <NS extends "report" | "keywords">(
    overrides?: Record<string, string>
): TFunction<NS> => {
    const fn = (key: string, opts?: { defaultValue?: string }): string => {
        const entry = overrides
            ? Object.entries(overrides).find(([k]) => k === key)
            : undefined;
        if (entry) return entry[1];
        return opts?.defaultValue ?? key;
    };
    return fn as unknown as TFunction<NS>;
};

export const createSampleShoeprintComparisonRun = (
    overrides?: Partial<ShoeprintComparisonRun>
): ShoeprintComparisonRun => ({
    result: {
        schemaVersion: 1,
        status: "ok",
        engine: {
            library: "shoeprintr",
            libraryVersion: "0.2.0",
            rVersion: "4.4.1",
            cores: 4,
        },
        parameters: {
            maxRotationAngle: 30,
            circleRadius: 48,
            seed: 42,
        },
        questioned: { points: 1200, width: 240, height: 720 },
        known: { points: 1350, width: 245, height: 725 },
        regions: [
            {
                index: 1,
                inputCenter: { x: 100, y: 200 },
                inputRadius: 48,
                referenceCenter: { x: 102, y: 198 },
                referenceRadius: 48,
                cliqueSize: 18,
                rotationAngle: 1.25,
                referenceOverlap: 0.88,
                inputOverlap: 0.91,
                medianSquaredDistance: 0.452,
            },
            {
                index: 2,
                inputCenter: { x: 140, y: 400 },
                inputRadius: 48,
                referenceCenter: { x: 141, y: 401 },
                referenceRadius: 48,
                cliqueSize: 21,
                rotationAngle: -0.75,
                referenceOverlap: 0.84,
                inputOverlap: 0.86,
                medianSquaredDistance: 0.318,
            },
        ],
        regionPairs: [
            {
                pair: "1-2",
                inputDistance: 240,
                referenceDistance: 235.2,
                absoluteDifference: 4.8,
            },
        ],
        summary: {
            meanCliqueSize: 19.5,
            meanInputOverlap: 0.885,
            meanReferenceOverlap: 0.86,
            meanMedianSquaredDistance: 0.385,
            sdRotationAngle: 1.4,
            meanAbsoluteTriangleDifference: 4.8,
        },
        durationSeconds: 3.2,
    },
    plotDataUrl: TINY_PNG_DATA_URL,
    extraction: {
        left: {
            points: [],
            width: 240,
            height: 720,
            unitsPerMm: 2.4,
            calibrated: true,
            threshold: 128,
            inverted: false,
            foregroundRatio: 0.25,
            rawPointCount: 1200,
        },
        right: {
            points: [],
            width: 245,
            height: 725,
            unitsPerMm: 2.4,
            calibrated: true,
            threshold: 128,
            inverted: false,
            foregroundRatio: 0.25,
            rawPointCount: 1350,
        },
    },
    scaleWarning: null,
    startedAt: "2025-12-30T15:28:31.000Z",
    durationMs: 3200,
    ...overrides,
});
