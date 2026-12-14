/**
 * @file Unit tests for the MinutiaeXmlSerializer utility.
 * Validates the polymorphic serialization of fingerprint minutiae points into
 * ANSI/NIST-ITL 1-2011 compliant Type-9 PackageMinutiaeRecord XML elements.
 */

import "jest";
import {
    deserializeExpertMetadataFromXml,
    deserializeType9AnsiRecordXml,
    serializeExpertMetadataXml,
    serializeToType9AnsiRecordXml,
} from "../../src/lib/ansi-nist-itl/MinutiaeXmlSerializer";
import { Minutia } from "../../src/lib/ansi-nist-itl/Minutia";
import { CoreMinutia } from "../../src/lib/ansi-nist-itl/CoreMinutia";
import { DeltaMinutia } from "../../src/lib/ansi-nist-itl/DeltaMinutia";
import {
    ExpertMetadata,
    MinutiaType,
} from "../../src/lib/ansi-nist-itl/InterpolMinutiaeTypes";
import { MinutiaBase } from "../../src/lib/ansi-nist-itl/MinutiaBase";
import { buildAnsiNistXmlPackage } from "../../src/lib/utils/viewport/saveAnsiNistWithDialog";

const CoreLocationTag = "<biom:FingerprintPatternCoreLocation>";
const DeltaLocationTag = "<biom:FingerprintPatternDeltaLocation>";
const MOCK_ANALYSIS_DATE = "2026-12-14";

/**
 * Test suite focusing on the black-box validation of the XML serialization pipeline.
 * Ensures structural integrity, precise field assignment, and compliance with biometric data boundaries.
 */
describe("MinutiaeXmlSerializer - serializeToType9AnsiRecordXml", () => {
    /**
     * Standard mock Information Designation Character (IDC) used across test records.
     */
    const MOCK_IDC = 7;

    /**
     * @test Structural compliance for boundary edge case of zero inputs.
     */
    it("should generate a valid base Type-9 XML structure when the minutiae array is empty", () => {
        // Arrange
        const emptyList: MinutiaBase[] = [];

        // Act
        const xmlResult = serializeToType9AnsiRecordXml(emptyList, MOCK_IDC);

        // Assert
        expect(xmlResult).toContain("<itl:PackageMinutiaeRecord>");
        expect(xmlResult).toContain(
            "<biom:RecordCategoryCode>9</biom:RecordCategoryCode>"
        );
        expect(xmlResult).toContain(
            `<nc:IdentificationID>${MOCK_IDC}</nc:IdentificationID>`
        );
        expect(xmlResult).toContain(
            "<biom:MinutiaeQuantity>0</biom:MinutiaeQuantity>"
        );
        expect(xmlResult).not.toContain("<biom:INCITSMinutia>");
        expect(xmlResult).not.toContain(CoreLocationTag);
        expect(xmlResult).not.toContain(DeltaLocationTag);
    });

    /**
     * @test Schema validation for standard INCITS minutiae definitions (Field 09.137).
     */
    it("should correctly serialize standard INCITS minutiae and reflect accurate quantity", () => {
        // Arrange
        const m1 = new Minutia(100, 200, 45, 1, MinutiaType.RidgeEnding, 0);
        const m2 = new Minutia(
            150,
            250,
            90,
            2,
            MinutiaType.RidgeBifurcation,
            0
        );

        // Act
        const xmlResult = serializeToType9AnsiRecordXml([m1, m2], MOCK_IDC);

        // Assert
        expect(xmlResult).toContain(
            "<biom:MinutiaeQuantity>2</biom:MinutiaeQuantity>"
        );

        // Verifiy 1st minutia
        expect(xmlResult).toContain(
            "<nc:IdentificationID>1</nc:IdentificationID>"
        );
        expect(xmlResult).toContain(
            "<biom:PositionHorizontalCoordinateValue>100</biom:PositionHorizontalCoordinateValue>"
        );
        expect(xmlResult).toContain(
            "<biom:PositionVerticalCoordinateValue>200</biom:PositionVerticalCoordinateValue>"
        );
        expect(xmlResult).toContain(
            "<biom:ImageLocationThetaAngleMeasure>45</biom:ImageLocationThetaAngleMeasure>"
        );
        expect(xmlResult).toContain(
            `<biom:INCITSMinutiaCategoryCode>${MinutiaType.RidgeEnding}</biom:INCITSMinutiaCategoryCode>`
        );

        // Verifiy 2nd minutia
        expect(xmlResult).toContain(
            "<nc:IdentificationID>2</nc:IdentificationID>"
        );
        expect(xmlResult).toContain(
            "<biom:PositionHorizontalCoordinateValue>150</biom:PositionHorizontalCoordinateValue>"
        );
        expect(xmlResult).toContain(
            "<biom:PositionVerticalCoordinateValue>250</biom:PositionVerticalCoordinateValue>"
        );
        expect(xmlResult).toContain(
            "<biom:ImageLocationThetaAngleMeasure>90</biom:ImageLocationThetaAngleMeasure>"
        );
        expect(xmlResult).toContain(
            `<biom:INCITSMinutiaCategoryCode>${MinutiaType.RidgeBifurcation}</biom:INCITSMinutiaCategoryCode>`
        );
    });

    /**
     * @test Schema validation for Core coordinate points (Field 09.139).
     */
    it("should correctly serialize Core locations", () => {
        // Arrange
        const core = new CoreMinutia(500, 600, 120);

        // Act
        const xmlResult = serializeToType9AnsiRecordXml([core], MOCK_IDC);

        // Assert
        expect(xmlResult).toContain(CoreLocationTag);
        expect(xmlResult).toContain(
            "<biom:PositionHorizontalCoordinateValue>500</biom:PositionHorizontalCoordinateValue>"
        );
        expect(xmlResult).toContain(
            "<biom:PositionVerticalCoordinateValue>600</biom:PositionVerticalCoordinateValue>"
        );
        expect(xmlResult).toContain(
            "<biom:ImageLocationThetaAngleMeasure>120</biom:ImageLocationThetaAngleMeasure>"
        );
    });

    /**
     * @test Verification of single-angle default behavior for Delta structures (Field 09.140).
     */
    it("should serialize Delta location with only the primary angle when secondary angles are missing", () => {
        // Arrange
        const delta = new DeltaMinutia(800, 900, 30);

        // Act
        const xmlResult = serializeToType9AnsiRecordXml([delta], MOCK_IDC);

        // Assert
        expect(xmlResult).toContain(DeltaLocationTag);
        expect(xmlResult).toContain(
            "<biom:PositionHorizontalCoordinateValue>800</biom:PositionHorizontalCoordinateValue>"
        );
        // Assert that exactly one angle tag is present
        const angleTagCount = (
            xmlResult.match(
                /<biom:ImageLocationThetaAngleMeasure>30<\/biom:ImageLocationThetaAngleMeasure>/g
            ) || []
        ).length;
        expect(angleTagCount).toBe(1);
    });

    /**
     * @test Evaluation of conditional multi-angle data injection for standard up-to-three-angle Delta blocks.
     */
    it("should dynamically serialize Delta location with multiple angles (secondary and tertiary)", () => {
        // Arrange
        const delta = new DeltaMinutia(850, 950, 30);
        delta.secondAngle = 75;
        delta.thirdAngle = 150;

        // Act
        const xmlResult = serializeToType9AnsiRecordXml([delta], MOCK_IDC);

        // Assert
        expect(xmlResult).toContain(DeltaLocationTag);
        expect(xmlResult).toContain(
            "<biom:ImageLocationThetaAngleMeasure>30</biom:ImageLocationThetaAngleMeasure>"
        );
        expect(xmlResult).toContain(
            "<biom:ImageLocationThetaAngleMeasure>75</biom:ImageLocationThetaAngleMeasure>"
        );
        expect(xmlResult).toContain(
            "<biom:ImageLocationThetaAngleMeasure>150</biom:ImageLocationThetaAngleMeasure>"
        );
    });

    /**
     * @test Output layout validation ensuring strings are line-broken for optimal downstream parsing readability.
     */
    it("should separate multiple elements with newlines for human-readable formatting", () => {
        // Arrange
        const m1 = new Minutia(100, 200, 45, 1, MinutiaType.RidgeEnding, 0);
        const m2 = new Minutia(
            150,
            250,
            90,
            2,
            MinutiaType.RidgeBifurcation,
            0
        );

        // Act
        const xmlResult = serializeToType9AnsiRecordXml([m1, m2], MOCK_IDC);

        // Assert
        expect(xmlResult).toContain(
            "</biom:INCITSMinutia>\n      <biom:INCITSMinutia>"
        );
    });

    /**
     * @test Polymorphic collection routing. Confirms the array filters divide and process
     * distinct subclasses accurately even when merged inside a single input array.
     */
    it("should correctly handle a mixed array containing all minutiae classes simultaneously", () => {
        // Arrange
        const m = new Minutia(100, 100, 10, 1, MinutiaType.RidgeEnding, 0);
        const c = new CoreMinutia(200, 200, 20);
        const d = new DeltaMinutia(300, 300, 30);

        // Act
        const xmlResult = serializeToType9AnsiRecordXml([m, c, d], MOCK_IDC);

        // Assert
        expect(xmlResult).toContain(
            "<biom:MinutiaeQuantity>1</biom:MinutiaeQuantity>"
        );
        expect(xmlResult).toContain("<biom:INCITSMinutia>");
        expect(xmlResult).toContain(CoreLocationTag);
        expect(xmlResult).toContain(DeltaLocationTag);
    });

    it("should omit ExpertMetadata XML section when expertMetadata is not provided", () => {
        const xmlResult = serializeToType9AnsiRecordXml([], MOCK_IDC);

        expect(xmlResult).not.toContain("<fbs:ExpertMetadata");
    });

    it("should serialize expert metadata and verification history into Type-9 XML", () => {
        const m1 = new Minutia(120, 240, 35, 1, MinutiaType.RidgeEnding, 90);
        const expertMetadata: ExpertMetadata = {
            expertId: "Dr. Anna Nowak (EXP-104)",
            analysisDate: MOCK_ANALYSIS_DATE,
            confidenceLevel: 5,
            note: "Clear bifurcation & ending cluster <verified>.",
            verificationHistory: [
                {
                    id: "ver-001",
                    expertId: "Dr. Anna Nowak (EXP-104)",
                    analysisDate: "2026-12-13",
                    confidenceLevel: 4,
                    note: "Initial examination",
                    recordedAt: "2026-12-13T10:15:00.000Z",
                },
                {
                    id: "ver-002",
                    expertId: "Mgr. Piotr Zielinski (EXP-208)",
                    analysisDate: MOCK_ANALYSIS_DATE,
                    confidenceLevel: 5,
                    note: "Second-opinion peer review confirmed",
                    recordedAt: "2026-12-14T14:30:00.000Z",
                },
            ],
        };

        const xmlResult = serializeToType9AnsiRecordXml(
            [m1],
            MOCK_IDC,
            expertMetadata
        );

        expect(xmlResult).toContain("<fbs:ExpertMetadata");
        expect(xmlResult).toContain(
            "<fbs:ExpertIdentifier>Dr. Anna Nowak (EXP-104)</fbs:ExpertIdentifier>"
        );
        expect(xmlResult).toContain(
            `<fbs:AnalysisDate>${MOCK_ANALYSIS_DATE}</fbs:AnalysisDate>`
        );
        expect(xmlResult).toContain(
            "<fbs:ConfidenceLevel>5</fbs:ConfidenceLevel>"
        );
        expect(xmlResult).toContain(
            "<fbs:Note>Clear bifurcation &amp; ending cluster &lt;verified&gt;.</fbs:Note>"
        );
        expect(xmlResult).toContain("<fbs:VerificationHistory>");
        expect(xmlResult).toContain("<fbs:EntryID>ver-001</fbs:EntryID>");
        expect(xmlResult).toContain("<fbs:EntryID>ver-002</fbs:EntryID>");
    });
});

describe("MinutiaeXmlSerializer - deserialization & backwards compatibility", () => {
    it("should round-trip Type-9 minutiae, expert metadata, and verification history", () => {
        const m1 = new Minutia(
            110,
            220,
            45,
            1,
            MinutiaType.RidgeBifurcation,
            85
        );
        const core = new CoreMinutia(330, 440, 90);
        const delta = new DeltaMinutia(550, 660, 15);
        delta.secondAngle = 70;
        delta.thirdAngle = 140;

        const expertMetadata: ExpertMetadata = {
            expertId: 'Jan Kowalski "K&P" <EXP-7>',
            analysisDate: MOCK_ANALYSIS_DATE,
            confidenceLevel: 4,
            note: "Ridge endings & bifurcations verified; quality 'high'.",
            verificationHistory: [
                {
                    id: "hist-1",
                    expertId: "Jan Kowalski",
                    analysisDate: MOCK_ANALYSIS_DATE,
                    confidenceLevel: 4,
                    note: "Peer verified & signed",
                    recordedAt: "2026-12-14T18:00:00.000Z",
                },
            ],
        };

        const xml = serializeToType9AnsiRecordXml(
            [m1, core, delta],
            3,
            expertMetadata
        );

        const parsed = deserializeType9AnsiRecordXml(xml);

        expect(parsed.idc).toBe(3);
        expect(parsed.minutiae).toHaveLength(3);
        expect(parsed.expertMetadata).toEqual(expertMetadata);
    });

    it("should stay backwards-compatible when deserializing legacy XML without ExpertMetadata", () => {
        const m1 = new Minutia(100, 200, 45, 1, MinutiaType.RidgeEnding, 75);
        const legacyXml = serializeToType9AnsiRecordXml([m1], 9);

        const parsedRecord = deserializeType9AnsiRecordXml(legacyXml);
        const parsedMetadata = deserializeExpertMetadataFromXml(legacyXml);

        expect(parsedRecord.idc).toBe(9);
        expect(parsedRecord.minutiae).toHaveLength(1);
        expect(parsedRecord.expertMetadata).toBeUndefined();
        expect(parsedMetadata).toBeNull();
    });

    it("should round-trip ExpertMetadata inside a full ANSI/NIST XML package", () => {
        const expertMetadata: ExpertMetadata = {
            expertId: "EXP-999",
            analysisDate: MOCK_ANALYSIS_DATE,
            confidenceLevel: 3,
            note: "Partial latent print with moderate ridge clarity.",
            verificationHistory: [],
        };

        const packageXml = buildAnsiNistXmlPackage({
            minutiaeXml: "",
            base64Image: null,
            expertMetadata,
            currentDate: MOCK_ANALYSIS_DATE,
            currentDateTime: "2026-12-14T12:00:00.000Z",
        });

        const parsed = deserializeExpertMetadataFromXml(packageXml);
        expect(parsed).toEqual(expertMetadata);
    });

    it("should normalize malformed confidence levels and missing VerificationHistory on import", () => {
        const partialXml = `<?xml version="1.0" encoding="UTF-8"?>
        <itl:NISTBiometricInformationExchangePackage
            xmlns:itl="http://biometrics.nist.gov/standard/2011"
            xmlns:fbs="http://biometrics-studio.org/ns/expert-metadata/1.0">
            <fbs:ExpertMetadata>
                <fbs:ExpertIdentifier>Legacy Expert</fbs:ExpertIdentifier>
                <fbs:AnalysisDate>2025-05-10</fbs:AnalysisDate>
                <fbs:ConfidenceLevel>99</fbs:ConfidenceLevel>
                <fbs:Note>Clamped confidence test</fbs:Note>
            </fbs:ExpertMetadata>
        </itl:NISTBiometricInformationExchangePackage>`;

        const parsed = deserializeExpertMetadataFromXml(partialXml);

        expect(parsed).toEqual({
            expertId: "Legacy Expert",
            analysisDate: "2025-05-10",
            confidenceLevel: 5,
            note: "Clamped confidence test",
            verificationHistory: [],
        });

        const standaloneXml = serializeExpertMetadataXml(parsed!);
        expect(deserializeExpertMetadataFromXml(standaloneXml)).toEqual(parsed);
    });
});
