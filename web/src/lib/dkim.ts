import { sha256Hex } from "./webauthn";

export interface ParsedDKIMPreview {
  version: string;
  algorithm: string;
  canonicalization: string;
  domain: string;
  selector: string;
  signedHeaders: string[];
  bodyHash: string;
  sigPreview: string;
  from: string;
  fromEmail: string;
  subject: string;
  date: string;
  hasBodyLenTag: boolean;
  warnings: string[];
}

export async function computeGuardianCommitment(email: string, salt: string): Promise<string> {
  const clean = email.trim().toLowerCase();
  return sha256Hex(`${clean}|${salt}`);
}

export function extractEmailAddr(fromHeader: string): string {
  const s = fromHeader.replace(/\r?\n/g, " ").trim();
  const lt = s.lastIndexOf("<");
  const gt = lt >= 0 ? s.indexOf(">", lt + 1) : -1;
  const inner = lt >= 0 && gt > lt ? s.slice(lt + 1, gt) : s;
  return inner.trim().toLowerCase();
}

export function parseDKIMPreview(rawEML: string): ParsedDKIMPreview | null {
  if (!rawEML.trim()) return null;
  const norm = rawEML.replace(/\r?\n/g, "\r\n");
  const splitIdx = norm.indexOf("\r\n\r\n");
  const hdrBlock = splitIdx >= 0 ? norm.slice(0, splitIdx) : norm;

  const unfolded: Array<{ name: string; lower: string; value: string }> = [];
  for (const line of hdrBlock.split("\r\n")) {
    if (!line) continue;
    if ((line[0] === " " || line[0] === "\t") && unfolded.length > 0) {
      unfolded[unfolded.length - 1].value += " " + line.trim();
      continue;
    }
    const colon = line.indexOf(":");
    if (colon <= 0) continue;
    const name = line.slice(0, colon);
    unfolded.push({
      name,
      lower: name.trim().toLowerCase(),
      value: line.slice(colon + 1).trim(),
    });
  }

  const dkimHdr = unfolded.find((h) => h.lower === "dkim-signature");
  if (!dkimHdr) return null;

  const tags: Record<string, string> = {};
  for (const part of dkimHdr.value.split(";")) {
    const t = part.trim();
    const eq = t.indexOf("=");
    if (eq > 0) {
      tags[t.slice(0, eq).trim()] = t.slice(eq + 1).replace(/\s+/g, "");
    }
  }

  const from = unfolded.find((h) => h.lower === "from")?.value || "";
  const subject = unfolded.find((h) => h.lower === "subject")?.value || "";
  const date = unfolded.find((h) => h.lower === "date")?.value || "";
  const signedHeaders = (tags.h || "")
    .split(":")
    .map((s) => s.toLowerCase())
    .filter(Boolean);

  const warnings: string[] = [];
  if (tags.l) warnings.push("Rejects insecure l= body-length tag on-chain.");
  if (!signedHeaders.includes("from")) warnings.push("RFC 6376 requires 'from' in signed headers (h=).");
  if (!signedHeaders.includes("subject")) warnings.push("Subject must be signed to bind accountID & recovery pubkey.");

  return {
    version: tags.v || "?",
    algorithm: tags.a || "?",
    canonicalization: tags.c || "simple/simple",
    domain: tags.d || "?",
    selector: tags.s || "?",
    signedHeaders,
    bodyHash: tags.bh || "",
    sigPreview: tags.b ? `${tags.b.slice(0, 28)}... (${tags.b.length} b64 chars)` : "",
    from,
    fromEmail: extractEmailAddr(from),
    subject,
    date,
    hasBodyLenTag: Boolean(tags.l),
    warnings,
  };
}

export const SAMPLE_DKIM_EML = [
  "DKIM-Signature: v=1; a=rsa-sha256; c=relaxed/relaxed; d=gmail.com; s=test2026; h=from:to:subject:date:message-id; bh=Zz+W6Z40UQdi0qZSRDQKSk1hWF4Ddp5cm9Rdp44P0tg=; b=jQx1o/u9dCc+KpjTFmFbxW50EmSx7nx7QHiuwEn7F90/aNmuqo9ckiVBPjQRyYRqsjV/UGOlt+Qr4nu3lL66Lt4x8DK3mbeJQWJrQx8wrSiLzBljubi+wXmsiqAHbdb51+DLYloU1/PLTwL1FlE9XPLwYZ4xcbq3hEYxKK6kbIVGqoTkTrgEAvLFXNnEscvm44YAsbjOPxLGBGZzNPsyYrh1Xa9DetQ/qbckTii3nCI7qhYIOZawuR97nuS825OSKEb949Hi70Vn0IFaol4FWx36gBk6AGylpDxQR4Ya/LTiv7ORjYRwzuxJGN4S4EI+e91ZZ7xvqZhb450D2fEN7A==",
  "From: Alice <alice@gmail.com>",
  "To: recovery@signet.gno.land",
  "Subject: SIGNET-RECOVER alice 3c40395c9673cb1d",
  "Date: Mon, 14 Dec 2026 10:00:00 +0000",
  "Message-ID: <final-002@gmail.com>",
  "",
  "Signet recovery authorization final-002",
  "",
].join("\r\n");

export const PRE_SEEDED_ANCHORS = [
  { domain: "proton.me", selector: "protonmail", alg: "rsa-sha256", bits: 2048, source: "TXT protonmail._domainkey.proton.me" },
  { domain: "fastmail.com", selector: "fm1", alg: "rsa-sha256", bits: 2048, source: "TXT fm1._domainkey.fastmail.com" },
  { domain: "outlook.com", selector: "selector1", alg: "rsa-sha256", bits: 2048, source: "TXT selector1._domainkey.outlook.com" },
  { domain: "outlook.com", selector: "selector2", alg: "rsa-sha256", bits: 2048, source: "TXT selector2._domainkey.outlook.com" },
];
