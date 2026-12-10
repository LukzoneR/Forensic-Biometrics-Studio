export const mockExtractCanvas = jest.fn<HTMLCanvasElement, []>();
export const mockPixiDestroy = jest.fn();
export const mockStageAddChild = jest.fn();
export const mockDrawMarking = jest.fn();
export const mockGetCanvas = jest.fn();
export const mockHtml2Canvas = jest.fn<
    Promise<HTMLCanvasElement>,
    [HTMLElement, Record<string, unknown>?]
>();
export const mockSaveDialog = jest.fn<
    Promise<string | null>,
    [Record<string, unknown>?]
>();
export const mockMessageDialog = jest.fn<
    Promise<string>,
    [string, Record<string, unknown>?]
>();
export const mockReadFile = jest.fn<Promise<Uint8Array>, [string]>();
export const mockWriteFile = jest.fn<Promise<void>, [string, Uint8Array]>();
export const mockGetVersion = jest.fn<Promise<string>, []>();
export const mockInvoke = jest.fn<
    Promise<unknown>,
    [string, Record<string, unknown>?]
>();

export const mockI18n = {
    language: "pl",
    changeLanguage: jest.fn(async (lng: string) => {
        mockI18n.language = lng;
    }),
    loadNamespaces: jest.fn(async () => undefined),
    getFixedT: jest.fn(
        (lng: string, ns: string) =>
            (key: string, opts?: { defaultValue?: string }) =>
                opts?.defaultValue ?? `[${lng}:${ns}] ${key}`
    ),
    t: jest.fn(
        (key: string, opts?: { defaultValue?: string }) =>
            opts?.defaultValue ?? key
    ),
};

jest.mock("pixi.js", () => {
    class MockSprite {
        name?: string;

        path?: string | null;

        position = { set: jest.fn() };
    }

    const createContainer = () => {
        const children: unknown[] = [];
        return {
            children,
            addChild: jest.fn((child: unknown) => {
                mockStageAddChild(child);
                children.push(child);
                return child;
            }),
        };
    };

    const MockGraphics = jest.fn(() => ({
        alpha: 1,
        lineStyle: jest.fn(),
        moveTo: jest.fn(),
        lineTo: jest.fn(),
    }));

    const MockContainer = jest.fn(() => createContainer());

    const MockApplication = jest.fn(() => ({
        stage: createContainer(),
        renderer: {
            extract: {
                canvas: () => mockExtractCanvas(),
            },
        },
        destroy: mockPixiDestroy,
    }));

    return {
        Application: MockApplication,
        Sprite: MockSprite,
        Graphics: MockGraphics,
        Container: MockContainer,
        Texture: {
            from: jest.fn(() => ({ mockTexture: true })),
        },
        LINE_JOIN: { ROUND: "round" },
        LINE_CAP: { ROUND: "round" },
    };
});

jest.mock("html2canvas", () => ({
    __esModule: true,
    default: (...args: [HTMLElement, Record<string, unknown>?]) =>
        mockHtml2Canvas(...args),
}));

jest.mock("@tauri-apps/plugin-dialog", () => ({
    save: (...args: [Record<string, unknown>?]) => mockSaveDialog(...args),
    message: (...args: [string, Record<string, unknown>?]) =>
        mockMessageDialog(...args),
}));

jest.mock("@tauri-apps/plugin-fs", () => ({
    readFile: (...args: [string]) => mockReadFile(...args),
    writeFile: (...args: [string, Uint8Array]) => mockWriteFile(...args),
}));

jest.mock("@tauri-apps/api/app", () => ({
    getVersion: () => mockGetVersion(),
}));

jest.mock("@tauri-apps/api/core", () => ({
    invoke: (...args: [string, Record<string, unknown>?]) =>
        mockInvoke(...args),
}));

jest.mock("@tauri-apps/plugin-store", () => ({
    LazyStore: jest.fn().mockImplementation(() => ({
        get: jest.fn().mockResolvedValue(null),
        set: jest.fn().mockResolvedValue(undefined),
        save: jest.fn().mockResolvedValue(undefined),
        delete: jest.fn().mockResolvedValue(true),
    })),
}));

jest.mock("@/components/pixi/overlays/markings/marking.utils", () => ({
    drawMarking: (...args: unknown[]) => mockDrawMarking(...args),
}));

jest.mock("@/components/pixi/canvas/hooks/useCanvas", () => ({
    getCanvas: (...args: unknown[]) => mockGetCanvas(...args),
}));

jest.mock("@/lib/locales/i18n", () => ({
    __esModule: true,
    default: mockI18n,
}));
