import "jest";
import { CANVAS_ID } from "@/components/pixi/canvas/hooks/useCanvasContext";
import {
    deserializeExpertMetadataFromXml,
    serializeExpertMetadataXml,
} from "@/lib/ansi-nist-itl/ExpertMetadataXmlSerializer";
import { serializeToType9AnsiRecordXml } from "@/lib/ansi-nist-itl/MinutiaeXmlSerializer";
import { Minutia } from "@/lib/ansi-nist-itl/Minutia";
import { MinutiaType } from "@/lib/ansi-nist-itl/InterpolMinutiaeTypes";
import {
    ExpertMetadata,
    MAX_EXPERT_ID_LENGTH,
    MAX_NOTE_LENGTH,
    TraceVerificationData,
    VerificationHistoryEntry,
    validateExpertMetadata,
} from "@/lib/expert-metadata";
import { ExpertMetadataStore } from "@/lib/stores/ExpertMetadata";
import { RayMarking } from "@/lib/markings/RayMarking";
import { buildAnsiNistXml } from "@/lib/utils/viewport/saveAnsiNistWithDialog";

const TEST_ANALYSIS_DATE = "2026-12-15";
const STORE_EXPERT_ID = "EXP-100 Janina Kowalska";
const STORE_NOTE = "Zgodność 12 minucji.";

describe("ExpertMetadata XML serialization and deserialization", () => {
    const sampleMetadata: ExpertMetadata = {
        expertId: "EXP-042 Jan Kowalski",
        analysisDate: TEST_ANALYSIS_DATE,
        confidenceLevel: 5,
        note: "Wyraźna bifurkacja i zakończenie linii papilarnej w strefie rdzenia.",
    };

    const sampleHistory: VerificationHistoryEntry[] = [
        {
            id: "entry-001",
            recordedAt: "2026-12-14T09:15:00.000Z",
            expertId: "EXP-010 Anna Nowak",
            analysisDate: "2026-12-14",
            confidenceLevel: 3,
            note: "Wstępna ocena śladu.",
        },
        {
            id: "entry-002",
            recordedAt: "2026-12-15T11:30:00.000Z",
            expertId: "EXP-042 Jan Kowalski",
            analysisDate: TEST_ANALYSIS_DATE,
            confidenceLevel: 5,
            note: "Potwierdzono zgodność minucji po ponownej weryfikacji.",
        },
    ];

    it("serializes expert metadata and verification history into Type-9 XML", () => {
        const minutia = new Minutia(
            120,
            240,
            45,
            1,
            MinutiaType.RidgeEnding,
            80
        );
        const xml = serializeToType9AnsiRecordXml([minutia], 1, {
            expertMetadata: sampleMetadata,
            verificationHistory: sampleHistory,
        });

        expect(xml).toContain("<fbs:ExpertVerificationData");
        expect(xml).toContain("<fbs:ExpertMetadata>");
        expect(xml).toContain(
            "<fbs:ExpertIdentifier>EXP-042 Jan Kowalski</fbs:ExpertIdentifier>"
        );
        expect(xml).toContain(
            `<fbs:AnalysisDate>${TEST_ANALYSIS_DATE}</fbs:AnalysisDate>`
        );
        expect(xml).toContain("<fbs:ConfidenceLevel>5</fbs:ConfidenceLevel>");
        expect(xml).toContain(`<fbs:Note>${sampleMetadata.note}</fbs:Note>`);
        expect(xml).toContain("<fbs:VerificationHistory>");
        expect(xml).toContain("<fbs:EntryID>entry-001</fbs:EntryID>");
        expect(xml).toContain(
            "<fbs:RecordedAt>2026-12-14T09:15:00.000Z</fbs:RecordedAt>"
        );
        expect(xml).toContain("<fbs:EntryID>entry-002</fbs:EntryID>");
    });

    it("omits expert verification section when metadata and history are empty", () => {
        const minutia = new Minutia(10, 20, 30, 1, MinutiaType.Other, 0);
        const xmlWithoutArg = serializeToType9AnsiRecordXml([minutia], 1);
        const xmlWithEmpty = serializeToType9AnsiRecordXml([minutia], 1, {
            expertMetadata: null,
            verificationHistory: [],
        });

        expect(xmlWithoutArg).not.toContain("ExpertVerificationData");
        expect(xmlWithEmpty).toBe(xmlWithoutArg);
        expect(serializeExpertMetadataXml(null)).toBe("");
    });

    it("round-trips expert metadata and verification history through XML serialization and deserialization", () => {
        const minutia = new Minutia(
            300,
            400,
            90,
            1,
            MinutiaType.RidgeBifurcation,
            95
        );
        const input: TraceVerificationData = {
            expertMetadata: sampleMetadata,
            verificationHistory: sampleHistory,
        };

        const type9Xml = serializeToType9AnsiRecordXml([minutia], 3, input);
        const parsed = deserializeExpertMetadataFromXml(type9Xml);

        expect(parsed).toEqual(input);
    });

    it("escapes and unescapes XML special characters in expertId and note", () => {
        const specialMetadata: ExpertMetadata = {
            expertId: "Dr. A&B <\"Kowalski\"> 'Lab-1'",
            analysisDate: TEST_ANALYSIS_DATE,
            confidenceLevel: 4,
            note: "Delta <5px & core > 10px: \"verified\" & 'approved'",
        };

        const xml = serializeExpertMetadataXml({
            expertMetadata: specialMetadata,
            verificationHistory: [],
        });

        expect(xml).toContain("&amp;");
        expect(xml).toContain("&lt;");
        expect(xml).toContain("&gt;");
        expect(xml).toContain("&quot;");
        expect(xml).toContain("&apos;");

        const parsed = deserializeExpertMetadataFromXml(xml);
        expect(parsed.expertMetadata).toEqual(specialMetadata);
    });

    it("maintains backward compatibility for legacy ANSI/NIST XML files without expert metadata", () => {
        const legacyXml = `<?xml version="1.0" encoding="UTF-8"?>
<itl:NISTBiometricInformationExchangePackage
    xmlns:itl="http://biometrics.nist.gov/standard/2011"
    xmlns:biom="http://niem.gov/niem/biometrics/1.0"
    xmlns:nc="http://niem.gov/niem/niem-core/2.0">
    <itl:PackageMinutiaeRecord>
        <biom:RecordCategoryCode>9</biom:RecordCategoryCode>
        <biom:FrictionRidgeDetail>
            <biom:MinutiaeFeature>
                <biom:MinutiaeID>1</biom:MinutiaeID>
                <biom:MinutiaeXCoordinate>100</biom:MinutiaeXCoordinate>
                <biom:MinutiaeYCoordinate>200</biom:MinutiaeYCoordinate>
                <biom:MinutiaeDirectionAngleMeasure>45</biom:MinutiaeDirectionAngleMeasure>
                <biom:MinutiaeCategoryCode>END</biom:MinutiaeCategoryCode>
            </biom:MinutiaeFeature>
        </biom:FrictionRidgeDetail>
    </itl:PackageMinutiaeRecord>
</itl:NISTBiometricInformationExchangePackage>`;

        const parsed = deserializeExpertMetadataFromXml(legacyXml);

        expect(parsed).toEqual({
            expertMetadata: null,
            verificationHistory: [],
        });
    });

    it("builds and deserializes a complete ANSI/NIST package XML with expert metadata", () => {
        const ray = new RayMarking(1, { x: 150, y: 250 }, "type-end", 0);
        const fullPackageXml = buildAnsiNistXml({
            minutiae: [ray],
            base64Image: "",
            verificationData: {
                expertMetadata: sampleMetadata,
                verificationHistory: sampleHistory,
            },
            existingTypes: [{ id: "type-end", name: "RidgeEnding" }],
            now: new Date("2026-12-15T12:00:00.000Z"),
        });

        expect(fullPackageXml).toContain(
            "<itl:NISTBiometricInformationExchangePackage"
        );
        expect(fullPackageXml).toContain("<fbs:ExpertVerificationData");

        const parsed = deserializeExpertMetadataFromXml(fullPackageXml);
        expect(parsed.expertMetadata).toEqual(sampleMetadata);
        expect(parsed.verificationHistory).toEqual(sampleHistory);
    });

    it("safely discards out-of-range confidence values during XML deserialization", () => {
        const invalidConfidenceXml = `
<fbs:ExpertVerificationData xmlns:fbs="http://biometrics-studio.org/ns/expert-metadata/1.0">
    <fbs:ExpertMetadata>
        <fbs:ExpertIdentifier>EXP-999</fbs:ExpertIdentifier>
        <fbs:AnalysisDate>2026-12-15</fbs:AnalysisDate>
        <fbs:ConfidenceLevel>9</fbs:ConfidenceLevel>
        <fbs:Note>Out of range</fbs:Note>
    </fbs:ExpertMetadata>
</fbs:ExpertVerificationData>`;

        const parsed = deserializeExpertMetadataFromXml(invalidConfidenceXml);
        expect(parsed.expertMetadata).toBeNull();
        expect(parsed.verificationHistory).toEqual([]);
    });

    it("throws when given malformed XML", () => {
        expect(() =>
            deserializeExpertMetadataFromXml("<unclosed><tag>")
        ).toThrow();
    });
});

describe("ExpertMetadata validation and store state management", () => {
    beforeEach(() => {
        ExpertMetadataStore(CANVAS_ID.LEFT).actions.reset();
        ExpertMetadataStore(CANVAS_ID.RIGHT).actions.reset();
    });

    it("validates required fields, date validity, confidence bounds (1-5), and max lengths", () => {
        const emptyResult = validateExpertMetadata({
            expertId: "   ",
            analysisDate: "",
            confidenceLevel: 0,
            note: "a".repeat(MAX_NOTE_LENGTH + 1),
        });

        expect(emptyResult.valid).toBe(false);
        expect(emptyResult.errors).toEqual({
            expertId: "EXPERT_ID_REQUIRED",
            analysisDate: "ANALYSIS_DATE_REQUIRED",
            confidenceLevel: "CONFIDENCE_LEVEL_INVALID",
            note: "NOTE_TOO_LONG",
        });

        const invalidCalendarResult = validateExpertMetadata({
            expertId: "x".repeat(MAX_EXPERT_ID_LENGTH + 1),
            analysisDate: "2026-02-30",
            confidenceLevel: 6,
            note: "Valid note",
        });

        expect(invalidCalendarResult.valid).toBe(false);
        expect(invalidCalendarResult.errors).toEqual({
            expertId: "EXPERT_ID_TOO_LONG",
            analysisDate: "ANALYSIS_DATE_INVALID",
            confidenceLevel: "CONFIDENCE_LEVEL_INVALID",
        });
    });

    it("saves validated metadata, records verification history, and isolates left/right canvases", () => {
        const leftStore = ExpertMetadataStore(CANVAS_ID.LEFT);
        const rightStore = ExpertMetadataStore(CANVAS_ID.RIGHT);

        const invalidSave = leftStore.actions.saveMetadata({
            expertId: "",
            analysisDate: TEST_ANALYSIS_DATE,
            confidenceLevel: 3,
            note: "",
        });
        expect(invalidSave.valid).toBe(false);
        expect(leftStore.state.expertMetadata).toBeNull();
        expect(leftStore.state.verificationHistory).toHaveLength(0);

        const validSave = leftStore.actions.saveMetadata(
            {
                expertId: `  ${STORE_EXPERT_ID}  `,
                analysisDate: TEST_ANALYSIS_DATE,
                confidenceLevel: 4,
                note: `  ${STORE_NOTE}  `,
            },
            {
                entryId: "hist-1",
                recordedAt: "2026-12-15T14:00:00.000Z",
            }
        );

        expect(validSave.valid).toBe(true);
        expect(leftStore.state.expertMetadata).toEqual({
            expertId: STORE_EXPERT_ID,
            analysisDate: TEST_ANALYSIS_DATE,
            confidenceLevel: 4,
            note: STORE_NOTE,
        });
        expect(leftStore.state.verificationHistory).toEqual([
            {
                id: "hist-1",
                recordedAt: "2026-12-15T14:00:00.000Z",
                expertId: STORE_EXPERT_ID,
                analysisDate: TEST_ANALYSIS_DATE,
                confidenceLevel: 4,
                note: STORE_NOTE,
            },
        ]);
        expect(rightStore.state.expertMetadata).toBeNull();

        leftStore.actions.removeHistoryEntry("hist-1");
        expect(leftStore.state.verificationHistory).toHaveLength(0);
    });
});
