/**
 * @file XML serialization utility for fingerprint minutiae data conforming to the
 * "ANSI/NIST-ITL 1-2011: UPDATE 2015" standard (specifically Type-9 PackageMinutiaeRecord).
 */

import {
    createDefaultExpertMetadata,
    isValidIsoDate,
    normalizeConfidenceLevel,
    sanitizeExpertMetadata,
} from "@/lib/expert-metadata/expertMetadataService";
import {
    ExpertMetadata,
    ExpertVerificationData,
    VerificationHistoryEntry,
} from "@/lib/types/expertMetadata";
import { DeltaMinutia } from "./DeltaMinutia";
import { CoreMinutia } from "./CoreMinutia";
import { Minutia } from "./Minutia";
import { MINUTIA_CLASS, MinutiaBase } from "./MinutiaBase";

export interface DeserializedExpertVerificationData {
    expertMetadata: ExpertMetadata;
    verificationHistory: VerificationHistoryEntry[];
    hasExpertSection: boolean;
}

/**
 * Escapes special XML characters in text nodes.
 */
export function escapeXml(value: string): string {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
}

function serializeVerificationHistoryEntry(
    entry: VerificationHistoryEntry
): string {
    return `        <biom:VerificationEntry>
          <biom:EntryID>${escapeXml(entry.id)}</biom:EntryID>
          <biom:EntryTimestamp>${escapeXml(entry.timestamp)}</biom:EntryTimestamp>
          <biom:ExpertIdentifier>${escapeXml(entry.expertName)}</biom:ExpertIdentifier>
          <biom:AnalysisDate>${escapeXml(entry.analysisDate)}</biom:AnalysisDate>
          <biom:ConfidenceLevel>${normalizeConfidenceLevel(entry.confidenceLevel)}</biom:ConfidenceLevel>
          <biom:AnalysisNote>${escapeXml(entry.note)}</biom:AnalysisNote>
        </biom:VerificationEntry>`;
}

/**
 * Serializes expert metadata and verification history into an XML block.
 */
export function serializeExpertMetadataXml(
    expertData: ExpertVerificationData
): string {
    const safeMetadata = sanitizeExpertMetadata(expertData.metadata);
    const historyEntries = expertData.verificationHistory ?? [];
    const historyXml =
        historyEntries.length > 0
            ? `\n      <biom:VerificationHistory>\n${historyEntries
                  .map(entry => serializeVerificationHistoryEntry(entry))
                  .join("\n")}\n      </biom:VerificationHistory>`
            : "";

    return `    <biom:ExpertVerificationMetadata>
      <biom:ExpertIdentifier>${escapeXml(safeMetadata.expertName)}</biom:ExpertIdentifier>
      <biom:AnalysisDate>${escapeXml(safeMetadata.analysisDate)}</biom:AnalysisDate>
      <biom:ConfidenceLevel>${safeMetadata.confidenceLevel}</biom:ConfidenceLevel>
      <biom:AnalysisNote>${escapeXml(safeMetadata.note)}</biom:AnalysisNote>${historyXml}
    </biom:ExpertVerificationMetadata>`;
}

function findDirectChildText(
    parent: Element,
    localName: string
): string | null {
    const children = Array.from(parent.children);
    const match = children.find(
        child =>
            child.localName === localName ||
            child.tagName === localName ||
            child.tagName === `biom:${localName}` ||
            child.tagName === `nc:${localName}`
    );
    return match?.textContent ?? null;
}

function findElementsByLocalName(
    root: Document | Element,
    localName: string
): Element[] {
    const byNs = Array.from(root.getElementsByTagNameNS("*", localName));
    if (byNs.length > 0) {
        return byNs;
    }

    const byTag = Array.from(root.getElementsByTagName(localName));
    if (byTag.length > 0) {
        return byTag;
    }

    return Array.from(root.getElementsByTagName(`biom:${localName}`));
}

function parseXmlInput(
    xmlInput: string | Document | Element
): Document | Element | null {
    if (typeof xmlInput !== "string") {
        return xmlInput;
    }

    const trimmed = xmlInput.trim();
    if (!trimmed) {
        return null;
    }

    const parser = new DOMParser();
    const doc = parser.parseFromString(trimmed, "text/xml");
    if (!doc.querySelector("parsererror")) {
        return doc;
    }

    // Retry wrapping standalone XML fragments that reference standard ANSI/NIST prefixes
    const wrappedXml = `<root xmlns:itl="http://biometrics.nist.gov/standard/2011" xmlns:biom="http://niem.gov/niem/biometrics/1.0" xmlns:nc="http://niem.gov/niem/niem-core/2.0">${trimmed}</root>`;
    const wrappedDoc = parser.parseFromString(wrappedXml, "text/xml");
    if (!wrappedDoc.querySelector("parsererror")) {
        return wrappedDoc;
    }

    return null;
}

/**
 * Deserializes expert metadata and verification history from an XML document, element, or string.
 * Maintains full backward compatibility: returns default metadata and empty history when the section is absent.
 */
export function deserializeExpertMetadataXml(
    xmlInput: string | Document | Element
): DeserializedExpertVerificationData {
    const defaultResult: DeserializedExpertVerificationData = {
        expertMetadata: createDefaultExpertMetadata(),
        verificationHistory: [],
        hasExpertSection: false,
    };

    const parsedRoot = parseXmlInput(xmlInput);
    if (!parsedRoot) {
        return defaultResult;
    }

    const metadataNode = findElementsByLocalName(
        parsedRoot,
        "ExpertVerificationMetadata"
    )[0];

    if (!metadataNode) {
        return defaultResult;
    }

    const rawName = findDirectChildText(metadataNode, "ExpertIdentifier") ?? "";
    const rawDate = findDirectChildText(metadataNode, "AnalysisDate") ?? "";
    const rawConfidence = findDirectChildText(metadataNode, "ConfidenceLevel");
    const rawNote = findDirectChildText(metadataNode, "AnalysisNote") ?? "";

    const fallback = createDefaultExpertMetadata();
    const expertMetadata = sanitizeExpertMetadata(
        {
            expertName: rawName,
            analysisDate:
                rawDate === "" || isValidIsoDate(rawDate.trim())
                    ? rawDate.trim()
                    : fallback.analysisDate,
            confidenceLevel: normalizeConfidenceLevel(
                rawConfidence,
                fallback.confidenceLevel
            ),
            note: rawNote,
        },
        fallback
    );

    const entryNodes = findElementsByLocalName(
        metadataNode,
        "VerificationEntry"
    );
    const verificationHistory: VerificationHistoryEntry[] = entryNodes.map(
        (entryNode, idx) => {
            const entryId =
                findDirectChildText(entryNode, "EntryID")?.trim() ||
                `imported-entry-${idx + 1}`;
            const entryTimestamp =
                findDirectChildText(entryNode, "EntryTimestamp")?.trim() ||
                new Date().toISOString();
            const entryName =
                findDirectChildText(entryNode, "ExpertIdentifier") ?? "";
            const entryRawDate =
                findDirectChildText(entryNode, "AnalysisDate")?.trim() ?? "";
            const entryConfidence = findDirectChildText(
                entryNode,
                "ConfidenceLevel"
            );
            const entryNote =
                findDirectChildText(entryNode, "AnalysisNote") ?? "";

            const sanitized = sanitizeExpertMetadata({
                expertName: entryName,
                analysisDate: isValidIsoDate(entryRawDate)
                    ? entryRawDate
                    : expertMetadata.analysisDate,
                confidenceLevel: normalizeConfidenceLevel(entryConfidence),
                note: entryNote,
            });

            return {
                id: entryId,
                timestamp: entryTimestamp,
                ...sanitized,
            };
        }
    );

    return {
        expertMetadata,
        verificationHistory,
        hasExpertSection: true,
    };
}

/**
 * Serializes a standard minutia point into an ANSI/NIST-ITL `<biom:INCITSMinutia>` structure.
 * Matches standard fields for fingerprint ridge endings, bifurcations, or unspecified types.
 *
 * @param otherMinutia - The source standard minutia instance containing position, type, and quality.
 * @returns Formatted XML segment representing a single INCITS minutia node.
 */
function serializeStandardMinutia(otherMinutia: Minutia): string {
    return `      <biom:INCITSMinutia>
        <biom:MinutiaIdentification>
          <nc:IdentificationID>${otherMinutia.id}</nc:IdentificationID>
        </biom:MinutiaIdentification>
        <biom:INCITSMinutiaLocation>
          <biom:PositionHorizontalCoordinateValue>${otherMinutia.x}</biom:PositionHorizontalCoordinateValue>
          <biom:PositionVerticalCoordinateValue>${otherMinutia.y}</biom:PositionVerticalCoordinateValue>
          <biom:ImageLocationThetaAngleMeasure>${otherMinutia.angle}</biom:ImageLocationThetaAngleMeasure>
        </biom:INCITSMinutiaLocation>
        <biom:INCITSMinutiaCategoryCode>${otherMinutia.type}</biom:INCITSMinutiaCategoryCode>
        <biom:MinutiaQualityValue>${otherMinutia.quality}</biom:MinutiaQualityValue>
      </biom:INCITSMinutia>`;
}

/**
 * Serializes a core point location into an ANSI/NIST-ITL `<biom:FingerprintPatternCoreLocation>` structure.
 * Corresponds to biometric Field 09.139 (CORE).
 *
 * @param coreMinutia - The source core point instance containing coordinate positions and orientation angle.
 * @returns Formatted XML segment representing a single core location node.
 */
function serializeCoreLocation(coreMinutia: CoreMinutia): string {
    return `<biom:FingerprintPatternCoreLocation>
      <biom:PositionHorizontalCoordinateValue>${coreMinutia.x}</biom:PositionHorizontalCoordinateValue>
      <biom:PositionVerticalCoordinateValue>${coreMinutia.y}</biom:PositionVerticalCoordinateValue>
      <biom:ImageLocationThetaAngleMeasure>${coreMinutia.angle}</biom:ImageLocationThetaAngleMeasure>
    </biom:FingerprintPatternCoreLocation>`;
}

/**
 * Serializes a delta point location into an ANSI/NIST-ITL `<biom:FingerprintPatternDeltaLocation>` structure.
 * Dynamically handles up to three standardized orientation angles (Field 09.140 / 09.141).
 *
 * @param deltaMinutia - The source delta point instance supporting primary, secondary, and tertiary angles.
 * @returns Formatted XML segment representing a single delta location node.
 */
function serializeDeltaLocation(deltaMinutia: DeltaMinutia): string {
    let anglesXml = `      <biom:ImageLocationThetaAngleMeasure>${deltaMinutia.angle}</biom:ImageLocationThetaAngleMeasure>`;

    if (deltaMinutia.secondAngle !== undefined) {
        anglesXml += `\n      <biom:ImageLocationThetaAngleMeasure>${deltaMinutia.secondAngle}</biom:ImageLocationThetaAngleMeasure>`;
    }
    if (deltaMinutia.thirdAngle !== undefined) {
        anglesXml += `\n      <biom:ImageLocationThetaAngleMeasure>${deltaMinutia.thirdAngle}</biom:ImageLocationThetaAngleMeasure>`;
    }

    return `    <biom:FingerprintPatternDeltaLocation>
      <biom:PositionHorizontalCoordinateValue>${deltaMinutia.x}</biom:PositionHorizontalCoordinateValue>
      <biom:PositionVerticalCoordinateValue>${deltaMinutia.y}</biom:PositionVerticalCoordinateValue>
${anglesXml}
    </biom:FingerprintPatternDeltaLocation>`;
}

/**
 * Generates a complete Type-9 PackageMinutiaeRecord XML block from an array of polymorphic minutiae.
 * Automatically filters and groups minutiae into standard INCITS, Core, and Delta representations.
 * Optionally includes expert metadata and verification history when provided.
 *
 * @param minutiae - Array of fingerprint minutiae points extending {@link MinutiaBase}.
 * @param idc - Information Designation Character ID to link with the logical record (Field 09.002).
 * @param expertData - Optional expert metadata and verification history to embed in the record.
 * @returns A formatted XML string containing the Type-9 package record structure.
 */
export function serializeToType9AnsiRecordXml(
    minutiae: MinutiaBase[],
    idc: number,
    expertData?: ExpertVerificationData
): string {
    const otherMinutiae = minutiae.filter(
        m => m.minutiaClass === MINUTIA_CLASS.OTHER
    ) as Minutia[];
    const coreMinutiae = minutiae.filter(
        m => m.minutiaClass === MINUTIA_CLASS.CORE
    ) as CoreMinutia[];
    const deltaMinutiae = minutiae.filter(
        m => m.minutiaClass === MINUTIA_CLASS.DELTA
    ) as DeltaMinutia[];

    // Map sub-components to formatted strings with clean line breaks
    const otherXml = otherMinutiae
        .map(m => serializeStandardMinutia(m))
        .join("\n");
    const coreXml = coreMinutiae.map(m => serializeCoreLocation(m)).join("\n");
    const deltaXml = deltaMinutiae
        .map(m => serializeDeltaLocation(m))
        .join("\n");
    const expertMetadataXml = expertData
        ? serializeExpertMetadataXml(expertData)
        : "";

    return `<itl:PackageMinutiaeRecord>
    <biom:RecordCategoryCode>9</biom:RecordCategoryCode>
    <biom:ImageReferenceIdentification>
      <nc:IdentificationID>${idc}</nc:IdentificationID>
    </biom:ImageReferenceIdentification>
    <biom:MinutiaeImpressionCaptureCategoryCode>4</biom:MinutiaeImpressionCaptureCategoryCode>
    <biom:MinutiaeFormatNISTStandardIndicator>false</biom:MinutiaeFormatNISTStandardIndicator>
    <biom:INCITSMinutiae>
      <biom:MinutiaeQuantity>${otherMinutiae.length}</biom:MinutiaeQuantity>${otherXml ? `\n${otherXml}` : ""}
    </biom:INCITSMinutiae>
    ${coreXml ? `${coreXml}` : ""}${deltaXml ? `\n${deltaXml}` : ""}${expertMetadataXml ? `\n${expertMetadataXml}` : ""}
  </itl:PackageMinutiaeRecord>`;
}
