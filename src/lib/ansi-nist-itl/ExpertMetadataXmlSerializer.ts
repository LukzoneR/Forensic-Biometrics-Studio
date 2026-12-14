/**
 * @file XML serialization and deserialization utilities for expert metadata
 * and biometric trace verification history within ANSI/NIST-ITL XML packages.
 */

import {
    ExpertMetadata,
    TraceVerificationData,
    VerificationHistoryEntry,
    sanitizeVerificationData,
} from "@/lib/expert-metadata";

export const FBS_METADATA_NAMESPACE =
    "http://biometrics-studio.org/ns/expert-metadata/1.0";

const ANSI_NIST_WRAPPER_NAMESPACES = [
    'xmlns:itl="http://biometrics.nist.gov/standard/2011"',
    'xmlns:biom="http://niem.gov/niem/biometrics/1.0"',
    'xmlns:nc="http://niem.gov/niem/niem-core/2.0"',
    `xmlns:fbs="${FBS_METADATA_NAMESPACE}"`,
].join(" ");

export function escapeXml(value: string): string {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
}

function serializeMetadataFields(
    metadata: ExpertMetadata,
    indent: string
): string {
    return [
        `${indent}<fbs:ExpertIdentifier>${escapeXml(metadata.expertId)}</fbs:ExpertIdentifier>`,
        `${indent}<fbs:AnalysisDate>${escapeXml(metadata.analysisDate)}</fbs:AnalysisDate>`,
        `${indent}<fbs:ConfidenceLevel>${metadata.confidenceLevel}</fbs:ConfidenceLevel>`,
        `${indent}<fbs:Note>${escapeXml(metadata.note)}</fbs:Note>`,
    ].join("\n");
}

function serializeHistoryEntry(entry: VerificationHistoryEntry): string {
    return [
        `        <fbs:VerificationEntry>`,
        `          <fbs:EntryID>${escapeXml(entry.id)}</fbs:EntryID>`,
        `          <fbs:RecordedAt>${escapeXml(entry.recordedAt)}</fbs:RecordedAt>`,
        serializeMetadataFields(entry, "          "),
        `        </fbs:VerificationEntry>`,
    ].join("\n");
}

/**
 * Serializes expert metadata and verification history into a self-contained
 * `<fbs:ExpertVerificationData>` XML block. Returns an empty string when no
 * metadata or history entries are present so legacy output remains unchanged.
 */
export function serializeExpertMetadataXml(
    verificationData?: Partial<TraceVerificationData> | null
): string {
    const sanitized = sanitizeVerificationData(verificationData);
    const hasMetadata = sanitized.expertMetadata !== null;
    const hasHistory = sanitized.verificationHistory.length > 0;

    if (!hasMetadata && !hasHistory) {
        return "";
    }

    const sections: string[] = [];

    if (sanitized.expertMetadata !== null) {
        sections.push(
            [
                `      <fbs:ExpertMetadata>`,
                serializeMetadataFields(sanitized.expertMetadata, "        "),
                `      </fbs:ExpertMetadata>`,
            ].join("\n")
        );
    }

    if (hasHistory) {
        const entriesXml = sanitized.verificationHistory
            .map(entry => serializeHistoryEntry(entry))
            .join("\n");
        sections.push(
            [
                `      <fbs:VerificationHistory>`,
                entriesXml,
                `      </fbs:VerificationHistory>`,
            ].join("\n")
        );
    }

    return [
        `    <fbs:ExpertVerificationData xmlns:fbs="${FBS_METADATA_NAMESPACE}">`,
        sections.join("\n"),
        `    </fbs:ExpertVerificationData>`,
    ].join("\n");
}

function findElementsByLocalName(
    root: Document | Element,
    localName: string
): Element[] {
    const byNs = Array.from(root.getElementsByTagNameNS("*", localName));
    if (byNs.length > 0) return byNs;

    const byPrefixed = Array.from(
        root.getElementsByTagName(`fbs:${localName}`)
    );
    if (byPrefixed.length > 0) return byPrefixed;

    return Array.from(root.getElementsByTagName(localName));
}

function getChildText(parent: Element, localName: string): string | null {
    const matches = findElementsByLocalName(parent, localName);
    if (matches.length === 0) return null;
    return matches[0]?.textContent ?? null;
}

function parseConfidenceValue(rawValue: string | null): number {
    if (rawValue === null) return Number.NaN;
    const trimmed = rawValue.trim();
    if (!/^\d+$/.test(trimmed)) return Number.NaN;
    return Number.parseInt(trimmed, 10);
}

function parseMetadataNode(node: Element): Partial<ExpertMetadata> {
    return {
        expertId: getChildText(node, "ExpertIdentifier") ?? "",
        analysisDate: getChildText(node, "AnalysisDate") ?? "",
        confidenceLevel: parseConfidenceValue(
            getChildText(node, "ConfidenceLevel")
        ) as ExpertMetadata["confidenceLevel"],
        note: getChildText(node, "Note") ?? "",
    };
}

function parseHistoryEntryNode(
    node: Element
): Partial<VerificationHistoryEntry> {
    return {
        id: getChildText(node, "EntryID") ?? "",
        recordedAt: getChildText(node, "RecordedAt") ?? "",
        ...parseMetadataNode(node),
    };
}

function hasParserError(doc: Document): boolean {
    return doc.querySelector("parsererror") !== null;
}

function parseXmlStringToDocument(xmlText: string): Document {
    const parser = new DOMParser();
    const parsed = parser.parseFromString(xmlText, "text/xml");
    if (!hasParserError(parsed)) {
        return parsed;
    }

    // Retry wrapping standalone ANSI/NIST fragments that omit root xmlns declarations
    const strippedDeclaration = xmlText.replace(/<\?xml[^?]*\?>\s*/i, "");
    const wrapped = `<fbs:FragmentRoot ${ANSI_NIST_WRAPPER_NAMESPACES}>${strippedDeclaration}</fbs:FragmentRoot>`;
    const wrappedDoc = parser.parseFromString(wrapped, "text/xml");
    if (!hasParserError(wrappedDoc)) {
        return wrappedDoc;
    }

    throw new Error(
        "Invalid XML document provided for metadata deserialization."
    );
}

/**
 * Deserializes expert metadata and verification history from an ANSI/NIST XML
 * string or parsed DOM Document. Returns empty defaults when the metadata
 * section is absent for full backward compatibility with legacy XML files.
 */
export function deserializeExpertMetadataFromXml(
    xmlInput: string | Document
): TraceVerificationData {
    const xmlDoc =
        typeof xmlInput === "string"
            ? parseXmlStringToDocument(xmlInput)
            : xmlInput;

    const sectionNode = findElementsByLocalName(
        xmlDoc,
        "ExpertVerificationData"
    )[0];

    if (!sectionNode) {
        return {
            expertMetadata: null,
            verificationHistory: [],
        };
    }

    const metadataNode = findElementsByLocalName(
        sectionNode,
        "ExpertMetadata"
    )[0];
    const historyContainer = findElementsByLocalName(
        sectionNode,
        "VerificationHistory"
    )[0];
    const historyEntryNodes = historyContainer
        ? findElementsByLocalName(historyContainer, "VerificationEntry")
        : [];

    return sanitizeVerificationData({
        expertMetadata: metadataNode
            ? (parseMetadataNode(metadataNode) as ExpertMetadata)
            : null,
        verificationHistory: historyEntryNodes.map(
            node => parseHistoryEntryNode(node) as VerificationHistoryEntry
        ),
    });
}
