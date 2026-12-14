/**
 * @file XML serialization utility for fingerprint minutiae data conforming to the
 * "ANSI/NIST-ITL 1-2011: UPDATE 2015" standard (specifically Type-9 PackageMinutiaeRecord).
 */

import { ExpertMetadata, VerificationHistoryEntry } from "@/lib/types/types";
import {
    getTodayIsoDate,
    isValidIsoDate,
    normalizeConfidenceLevel,
} from "@/lib/expert-metadata/expertMetadataService";
import { DeltaMinutia } from "./DeltaMinutia";
import { CoreMinutia } from "./CoreMinutia";
import { Minutia } from "./Minutia";
import { MINUTIA_CLASS, MinutiaBase } from "./MinutiaBase";

function escapeXml(value: string): string {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
}

function findElementsByLocalName(
    root: Document | Element,
    localName: string
): Element[] {
    const nsNodes = Array.from(root.getElementsByTagNameNS("*", localName));
    if (nsNodes.length > 0) return nsNodes;

    const plainNodes = Array.from(root.getElementsByTagName(localName));
    if (plainNodes.length > 0) return plainNodes;

    return Array.from(root.getElementsByTagName(`biom:${localName}`));
}

function getDirectChildText(parent: Element, localName: string): string | null {
    const match = Array.from(parent.children).find(
        child =>
            child.localName === localName ||
            child.tagName === localName ||
            child.tagName === `biom:${localName}`
    );
    return match ? match.textContent : null;
}

function parseXmlDocument(xml: string): Document | null {
    const parser = new DOMParser();
    const doc = parser.parseFromString(xml, "text/xml");
    if (!doc.querySelector("parsererror")) {
        return doc;
    }

    // Support standalone Type-9 fragments without root namespace declarations
    const wrappedXml = `<itl:FragmentRoot
        xmlns:itl="http://biometrics.nist.gov/standard/2011"
        xmlns:biom="http://niem.gov/niem/biometrics/1.0"
        xmlns:nc="http://niem.gov/niem/niem-core/2.0">${xml}</itl:FragmentRoot>`;
    const wrappedDoc = parser.parseFromString(wrappedXml, "text/xml");
    if (wrappedDoc.querySelector("parsererror")) {
        return null;
    }

    return wrappedDoc;
}

function serializeVerificationEntryXml(
    entry: VerificationHistoryEntry
): string {
    return `        <biom:VerificationEntry>
          <biom:VerificationID>${escapeXml(entry.id)}</biom:VerificationID>
          <biom:ExpertIdentifier>${escapeXml(entry.expertIdentifier)}</biom:ExpertIdentifier>
          <biom:AnalysisDate>${escapeXml(entry.analysisDate)}</biom:AnalysisDate>
          <biom:ConfidenceLevel>${normalizeConfidenceLevel(entry.confidenceLevel)}</biom:ConfidenceLevel>
          <biom:ExpertNote>${escapeXml(entry.note)}</biom:ExpertNote>
          <biom:RecordedAt>${escapeXml(entry.recordedAt)}</biom:RecordedAt>
        </biom:VerificationEntry>`;
}

/**
 * Serializes expert metadata and verification history into an XML `<biom:ExpertMetadata>` block.
 *
 * @param metadata - Expert metadata and verification history for the analyzed trace.
 * @returns Formatted XML segment representing the expert metadata block.
 */
export function serializeExpertMetadataXml(metadata: ExpertMetadata): string {
    const historyEntriesXml = metadata.verificationHistory
        .map(entry => serializeVerificationEntryXml(entry))
        .join("\n");

    const historyBlock = historyEntriesXml
        ? `\n      <biom:VerificationHistory>\n${historyEntriesXml}\n      </biom:VerificationHistory>`
        : `\n      <biom:VerificationHistory />`;

    return `    <biom:ExpertMetadata>
      <biom:ExpertIdentifier>${escapeXml(metadata.expertIdentifier)}</biom:ExpertIdentifier>
      <biom:AnalysisDate>${escapeXml(metadata.analysisDate)}</biom:AnalysisDate>
      <biom:ConfidenceLevel>${normalizeConfidenceLevel(metadata.confidenceLevel)}</biom:ConfidenceLevel>
      <biom:ExpertNote>${escapeXml(metadata.note)}</biom:ExpertNote>${historyBlock}
    </biom:ExpertMetadata>`;
}

/**
 * Deserializes `<biom:ExpertMetadata>` from an ANSI/NIST XML document or fragment string.
 * Returns `null` when the XML does not contain an expert metadata section (backward compatibility).
 *
 * @param source - Parsed XML Document or raw XML string.
 * @returns Parsed {@link ExpertMetadata} or `null` if absent/unparseable.
 */
export function deserializeExpertMetadataFromXml(
    source: string | Document
): ExpertMetadata | null {
    const xmlDoc =
        typeof source === "string" ? parseXmlDocument(source) : source;
    if (!xmlDoc) return null;

    const metadataNode = findElementsByLocalName(xmlDoc, "ExpertMetadata")[0];
    if (!metadataNode) {
        return null;
    }

    const rawIdentifier = getDirectChildText(metadataNode, "ExpertIdentifier");
    const rawDate = getDirectChildText(metadataNode, "AnalysisDate");
    const rawConfidence = getDirectChildText(metadataNode, "ConfidenceLevel");
    const rawNote = getDirectChildText(metadataNode, "ExpertNote");

    const analysisDate =
        rawDate && isValidIsoDate(rawDate) ? rawDate.trim() : getTodayIsoDate();

    const entryNodes = findElementsByLocalName(
        metadataNode,
        "VerificationEntry"
    );
    const verificationHistory: VerificationHistoryEntry[] = entryNodes.map(
        (entryNode, index) => {
            const entryId =
                getDirectChildText(entryNode, "VerificationID")?.trim() ||
                `imported-${index + 1}`;
            const entryExpert =
                getDirectChildText(entryNode, "ExpertIdentifier")?.trim() ?? "";
            const entryRawDate = getDirectChildText(entryNode, "AnalysisDate");
            const entryDate =
                entryRawDate && isValidIsoDate(entryRawDate)
                    ? entryRawDate.trim()
                    : analysisDate;
            const entryConfidence = normalizeConfidenceLevel(
                getDirectChildText(entryNode, "ConfidenceLevel")
            );
            const entryNote = getDirectChildText(entryNode, "ExpertNote") ?? "";
            const entryRecordedAt =
                getDirectChildText(entryNode, "RecordedAt")?.trim() ||
                new Date().toISOString();

            return {
                id: entryId,
                expertIdentifier: entryExpert,
                analysisDate: entryDate,
                confidenceLevel: entryConfidence,
                note: entryNote,
                recordedAt: entryRecordedAt,
            };
        }
    );

    return {
        expertIdentifier: rawIdentifier?.trim() ?? "",
        analysisDate,
        confidenceLevel: normalizeConfidenceLevel(rawConfidence),
        note: rawNote ?? "",
        verificationHistory,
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
 *
 * @param minutiae - Array of fingerprint minutiae points extending {@link MinutiaBase}.
 * @param idc - Information Designation Character ID to link with the logical record (Field 09.002).
 * @returns A formatted XML string containing the Type-9 package record structure.
 */
export function serializeToType9AnsiRecordXml(
    minutiae: MinutiaBase[],
    idc: number,
    expertMetadata?: ExpertMetadata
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
    const expertMetadataXml = expertMetadata
        ? `\n${serializeExpertMetadataXml(expertMetadata)}`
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
    ${coreXml ? `${coreXml}` : ""}${deltaXml ? `\n${deltaXml}` : ""}${expertMetadataXml}
  </itl:PackageMinutiaeRecord>`;
}
