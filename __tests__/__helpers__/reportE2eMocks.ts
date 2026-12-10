export const mockToastSuccess = jest.fn<void, [string]>();
export const mockToastError = jest.fn<void, [string]>();

jest.mock("sonner", () => ({
    toast: {
        success: (msg: string) => mockToastSuccess(msg),
        error: (msg: string) => mockToastError(msg),
    },
}));

jest.mock("@/lib/utils/const", () => ({
    IS_DEV_ENVIRONMENT: false,
    ICON: {
        SIZE: 20,
        STROKE_WIDTH: 2,
    },
}));

jest.mock("react-i18next", () => ({
    useTranslation: () => ({
        t: (key: string, opts?: { defaultValue?: string }) =>
            opts?.defaultValue ?? key,
        i18n: {
            language: "pl",
            changeLanguage: jest.fn(),
        },
    }),
}));
