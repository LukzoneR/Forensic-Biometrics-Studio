/**
 * @file XML serialization and deserialization utility for fingerprint minutiae data conforming to the
 * "ANSI/NIST-ITL 1-2011: UPDATE 2015" standard (specifically Type-9 PackageMinutiaeRecord),
 * extended with forensic expert metadata and verification history.
 */

import {
    normalizeConfidenceLevel,
    sanitizeExpertMetadata,
    sanitizeVerificationHistoryEntry,
} from "@/lib/stores/ExpertMetadata/expertMetadataValidation";
import { DeltaMinutia } from "./DeltaMinutia";
import { CoreMinutia } from "./CoreMinutia";
import { Minutia } from "./Minutia";
import { MINUTIA_CLASS, MinutiaBase } from "./MinutiaBase";
import {
    ExpertMetadata,
    MinutiaType,
    VerificationHistoryEntry,
} from "./InterpolMinutiaeTypes";

export const EXPERT_METADATA_NAMESPACE =
    "http://biometrics-studio.org/ns/expert-metadata/1.0";

const ITL_NAMESPACE = "http://biometrics.nist.gov/standard/2011";
const BIOM_NAMESPACE = "http://niem.gov/niem/biometrics/1.0";
const NC_NAMESPACE = "http://niem.gov/niem/niem-core/2.0";

export interface DeserializedType9Record {
    idc: number;
    minutiae: MinutiaBase[];
    expertMetadata?: ExpertMetadata;
}

/**
 * Escapes XML special characters so free-form text values (e.g. expert notes)
 * never corrupt XML structure.
 */
export function escapeXml(value: string): string {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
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
 * Serializes a single verification history record into a `<fbs:VerificationEntry>` XML block.
 */
function serializeVerificationEntry(entry: VerificationHistoryEntry): string {
    const sanitized = sanitizeVerificationHistoryEntry(entry);
    return `        <fbs:VerificationEntry>
          <fbs:EntryID>${escapeXml(sanitized.id)}</fbs:EntryID>
          <fbs:ExpertIdentifier>${escapeXml(sanitized.expertId)}</fbs:ExpertIdentifier>
          <fbs:AnalysisDate>${escapeXml(sanitized.analysisDate)}</fbs:AnalysisDate>
          <fbs:ConfidenceLevel>${sanitized.confidenceLevel}</fbs:ConfidenceLevel>
          <fbs:Note>${escapeXml(sanitized.note)}</fbs:Note>
          <fbs:RecordedAt>${escapeXml(sanitized.recordedAt)}</fbs:RecordedAt>
        </fbs:VerificationEntry>`;
}

/**
 * Serializes forensic expert metadata and verification history into a `<fbs:ExpertMetadata>` XML section.
 *
 * @param expertMetadata - Expert metadata and verification history to serialize.
 * @returns Formatted XML segment representing the `<fbs:ExpertMetadata>` node.
 */
export function serializeExpertMetadataXml(
    expertMetadata: ExpertMetadata
): string {
    const sanitized = sanitizeExpertMetadata(expertMetadata);
    const historyEntriesXml = sanitized.verificationHistory
        .map(entry => serializeVerificationEntry(entry))
        .join("\n");

    const historySection =
        sanitized.verificationHistory.length > 0
            ? `\n      <fbs:VerificationHistory>\n${historyEntriesXml}\n      </fbs:VerificationHistory>`
            : "\n      <fbs:VerificationHistory />";

    return `    <fbs:ExpertMetadata xmlns:fbs="${EXPERT_METADATA_NAMESPACE}">
      <fbs:ExpertIdentifier>${escapeXml(sanitized.expertId)}</fbs:ExpertIdentifier>
      <fbs:AnalysisDate>${escapeXml(sanitized.analysisDate)}</fbs:AnalysisDate>
      <fbs:ConfidenceLevel>${sanitized.confidenceLevel}</fbs:ConfidenceLevel>
      <fbs:Note>${escapeXml(sanitized.note)}</fbs:Note>${historySection}
    </fbs:ExpertMetadata>`;
}

/**
 * Generates a complete Type-9 PackageMinutiaeRecord XML block from an array of polymorphic minutiae
 * and optional forensic expert metadata.
 * Automatically filters and groups minutiae into standard INCITS, Core, and Delta representations.
 *
 * @param minutiae - Array of fingerprint minutiae points extending {@link MinutiaBase}.
 * @param idc - Information Designation Character ID to link with the logical record (Field 09.002).
 * @param expertMetadata - Optional forensic expert metadata and verification history.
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
        ? serializeExpertMetadataXml(expertMetadata)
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

function matchesLocalName(element: Element, localName: string): boolean {
    return (
        element.localName === localName ||
        element.tagName === localName ||
        element.tagName.endsWith(`:${localName}`)
    );
}

function getDirectChildren(parent: Element, localName: string): Element[] {
    return Array.from(parent.children).filter(child =>
        matchesLocalName(child, localName)
    );
}

function getDirectChildText(parent: Element, localName: string): string | null {
    const child = getDirectChildren(parent, localName)[0];
    return child ? child.textContent ?? "" : null;
}

function findElementsByLocalName(
    root: Document | Element,
    localName: string
): Element[] {
    const nsMatches = Array.from(root.getElementsByTagNameNS("*", localName));
    if (nsMatches.length > 0) {
        return nsMatches;
    }

    const plainMatches = Array.from(root.getElementsByTagName(localName));
    if (plainMatches.length > 0) {
        return plainMatches;
    }

    const fbsMatches = Array.from(
        root.getElementsByTagName(`fbs:${localName}`)
    );
    if (fbsMatches.length > 0) {
        return fbsMatches;
    }

    const biomMatches = Array.from(
        root.getElementsByTagName(`biom:${localName}`)
    );
    if (biomMatches.length > 0) {
        return biomMatches;
    }

    return Array.from(root.getElementsByTagName(`nc:${localName}`));
}

function parseXmlDocument(xml: string): Document {
    const parser = new DOMParser();
    const doc = parser.parseFromString(xml, "text/xml");
    if (!doc.querySelector("parsererror")) {
        return doc;
    }

    // Support XML fragments (such as standalone <itl:PackageMinutiaeRecord>) that omit namespace declarations
    if (!xml.trimStart().startsWith("<?xml")) {
        const wrappedXml = `<root xmlns:itl="${ITL_NAMESPACE}" xmlns:biom="${BIOM_NAMESPACE}" xmlns:nc="${NC_NAMESPACE}" xmlns:fbs="${EXPERT_METADATA_NAMESPACE}">${xml}</root>`;
        const wrappedDoc = parser.parseFromString(wrappedXml, "text/xml");
        if (!wrappedDoc.querySelector("parsererror")) {
            return wrappedDoc;
        }
    }

    throw new Error("Invalid XML document: failed to parse XML content.");
}

function parseMinutiaType(raw: string | null): MinutiaType {
    const parsed = raw !== null ? Number.parseInt(raw.trim(), 10) : Number.NaN;
    switch (parsed) {
        case MinutiaType.RidgeEnding:
            return MinutiaType.RidgeEnding;
        case MinutiaType.RidgeBifurcation:
            return MinutiaType.RidgeBifurcation;
        default:
            return MinutiaType.Other;
    }
}

/**
 * Deserializes forensic expert metadata and verification history from an XML string,
 * Document, or Element.
 *
 * Returns `null` when the XML does not contain an `<fbs:ExpertMetadata>` section,
 * preserving full backwards compatibility with legacy XML files.
 */
export function deserializeExpertMetadataFromXml(
    source: string | Document | Element
): ExpertMetadata | null {
    const root: Document | Element =
        typeof source === "string" ? parseXmlDocument(source) : source;

    const metadataNode =
        "tagName" in root && matchesLocalName(root, "ExpertMetadata")
            ? root
            : findElementsByLocalName(root, "ExpertMetadata")[0];

    if (!metadataNode) {
        return null;
    }

    const expertId = getDirectChildText(metadataNode, "ExpertIdentifier") ?? "";
    const analysisDate = getDirectChildText(metadataNode, "AnalysisDate") ?? "";
    const confidenceRaw = getDirectChildText(metadataNode, "ConfidenceLevel");
    const note = getDirectChildText(metadataNode, "Note") ?? "";

    const historyNode = getDirectChildren(
        metadataNode,
        "VerificationHistory"
    )[0];
    const entryNodes = historyNode
        ? getDirectChildren(historyNode, "VerificationEntry")
        : [];

    const verificationHistory: VerificationHistoryEntry[] = entryNodes.map(
        entryNode =>
            sanitizeVerificationHistoryEntry({
                id: getDirectChildText(entryNode, "EntryID") ?? "",
                expertId:
                    getDirectChildText(entryNode, "ExpertIdentifier") ?? "",
                analysisDate:
                    getDirectChildText(entryNode, "AnalysisDate") ?? "",
                confidenceLevel: normalizeConfidenceLevel(
                    getDirectChildText(entryNode, "ConfidenceLevel")
                ),
                note: getDirectChildText(entryNode, "Note") ?? "",
                recordedAt: getDirectChildText(entryNode, "RecordedAt") ?? "",
            })
    );

    return sanitizeExpertMetadata({
        expertId,
        analysisDate,
        confidenceLevel: normalizeConfidenceLevel(confidenceRaw),
        note,
        verificationHistory,
    });
}

/**
 * Deserializes a Type-9 PackageMinutiaeRecord XML string into minutiae objects, IDC,
 * and optional forensic expert metadata (omitted when not present in legacy XML files).
 */
export function deserializeType9AnsiRecordXml(
    xml: string
): DeserializedType9Record {
    const doc = parseXmlDocument(xml);

    const imageRefNode = findElementsByLocalName(
        doc,
        "ImageReferenceIdentification"
    )[0];
    const idcRaw = imageRefNode
        ? findElementsByLocalName(imageRefNode, "IdentificationID")[0]
              ?.textContent ?? "0"
        : "0";
    const idc = Number.parseInt(idcRaw.trim(), 10) || 0;

    const minutiae: MinutiaBase[] = [];

    const standardNodes = findElementsByLocalName(doc, "INCITSMinutia");
    standardNodes.forEach((node, index) => {
        const idNode = findElementsByLocalName(node, "IdentificationID")[0];
        const xNode = findElementsByLocalName(
            node,
            "PositionHorizontalCoordinateValue"
        )[0];
        const yNode = findElementsByLocalName(
            node,
            "PositionVerticalCoordinateValue"
        )[0];
        const angleNode = findElementsByLocalName(
            node,
            "ImageLocationThetaAngleMeasure"
        )[0];
        const categoryNode = findElementsByLocalName(
            node,
            "INCITSMinutiaCategoryCode"
        )[0];
        const qualityNode = findElementsByLocalName(
            node,
            "MinutiaQualityValue"
        )[0];

        const id = Number.parseInt(idNode?.textContent?.trim() ?? "", 10);
        const x = Number.parseInt(xNode?.textContent?.trim() ?? "0", 10) || 0;
        const y = Number.parseInt(yNode?.textContent?.trim() ?? "0", 10) || 0;
        const angle =
            Number.parseInt(angleNode?.textContent?.trim() ?? "0", 10) || 0;
        const type = parseMinutiaType(categoryNode?.textContent ?? null);
        const quality =
            Number.parseInt(qualityNode?.textContent?.trim() ?? "0", 10) || 0;

        minutiae.push(
            new Minutia(
                x,
                y,
                angle,
                Number.isFinite(id) ? id : index + 1,
                type,
                quality
            )
        );
    });

    const coreNodes = findElementsByLocalName(
        doc,
        "FingerprintPatternCoreLocation"
    );
    coreNodes.forEach(node => {
        const x =
            Number.parseInt(
                getDirectChildText(node, "PositionHorizontalCoordinateValue") ??
                    "0",
                10
            ) || 0;
        const y =
            Number.parseInt(
                getDirectChildText(node, "PositionVerticalCoordinateValue") ??
                    "0",
                10
            ) || 0;
        const angle =
            Number.parseInt(
                getDirectChildText(node, "ImageLocationThetaAngleMeasure") ??
                    "0",
                10
            ) || 0;

        minutiae.push(new CoreMinutia(x, y, angle));
    });

    const deltaNodes = findElementsByLocalName(
        doc,
        "FingerprintPatternDeltaLocation"
    );
    deltaNodes.forEach(node => {
        const x =
            Number.parseInt(
                getDirectChildText(node, "PositionHorizontalCoordinateValue") ??
                    "0",
                10
            ) || 0;
        const y =
            Number.parseInt(
                getDirectChildText(node, "PositionVerticalCoordinateValue") ??
                    "0",
                10
            ) || 0;
        const angleNodes = getDirectChildren(
            node,
            "ImageLocationThetaAngleMeasure"
        );
        const primaryAngle =
            Number.parseInt(angleNodes[0]?.textContent?.trim() ?? "0", 10) || 0;

        const delta = new DeltaMinutia(x, y, primaryAngle);
        const secondAngleText = angleNodes[1]?.textContent;
        if (typeof secondAngleText === "string") {
            const parsedSecond = Number.parseInt(secondAngleText.trim(), 10);
            if (Number.isFinite(parsedSecond)) {
                delta.secondAngle = parsedSecond;
            }
        }
        const thirdAngleText = angleNodes[2]?.textContent;
        if (typeof thirdAngleText === "string") {
            const parsedThird = Number.parseInt(thirdAngleText.trim(), 10);
            if (Number.isFinite(parsedThird)) {
                delta.thirdAngle = parsedThird;
            }
        }

        minutiae.push(delta);
    });

    const expertMetadata = deserializeExpertMetadataFromXml(doc);

    return expertMetadata
        ? { idc, minutiae, expertMetadata }
        : { idc, minutiae };
}
