import { describe, it, expect } from "vitest";
import { sniffOfficeKind } from "@/lib/resource-library/storage";

function localHeader(nameLen: number, dataLen: number): Buffer {
  const h = Buffer.alloc(30);
  h.writeUInt32LE(0x04034b50, 0); // local header sig
  h.writeUInt16LE(20, 4);  // version needed
  h.writeUInt16LE(0, 8);   // flags
  h.writeUInt16LE(0, 10);  // compression method = stored
  h.writeUInt16LE(0, 12);  // mod time
  h.writeUInt16LE(0, 14);  // mod date
  h.writeUInt32LE(0, 16);  // crc
  h.writeUInt32LE(dataLen, 20);  // compressed size
  h.writeUInt32LE(dataLen, 24);  // uncompressed size
  h.writeUInt16LE(nameLen, 26);  // name length
  h.writeUInt16LE(0, 28);        // extra length
  return h;
}

function cdHeader(nameLen: number, localOffset: number, dataLen: number): Buffer {
  const h = Buffer.alloc(46);
  h.writeUInt32LE(0x02014b50, 0); // central dir sig
  h.writeUInt16LE(20, 4);  // version made by
  h.writeUInt16LE(20, 6);  // version needed
  h.writeUInt16LE(0, 8);   // flags
  h.writeUInt16LE(0, 10);  // compression method
  h.writeUInt16LE(0, 12);  // mod time
  h.writeUInt16LE(0, 14);  // mod date
  h.writeUInt32LE(0, 16);  // crc
  h.writeUInt32LE(dataLen, 20);  // compressed size
  h.writeUInt32LE(dataLen, 24);  // uncompressed size
  h.writeUInt16LE(nameLen, 28);  // name length
  h.writeUInt16LE(0, 30);  // extra length
  h.writeUInt16LE(0, 32);  // comment length
  h.writeUInt16LE(0, 34);  // disk start
  h.writeUInt16LE(0, 36);  // internal attrs
  h.writeUInt32LE(0, 38);  // external attrs
  h.writeUInt32LE(localOffset, 42); // local header offset
  return h;
}

function eocd(cdSize: number, cdOffset: number): Buffer {
  const h = Buffer.alloc(22);
  h.writeUInt32LE(0x06054b50, 0); // EOCD sig
  h.writeUInt16LE(0, 4);  // disk number
  h.writeUInt16LE(0, 6);  // disk with central directory
  h.writeUInt16LE(1, 8);  // entries this disk
  h.writeUInt16LE(1, 10); // total entries
  h.writeUInt32LE(cdSize, 12);  // size of central directory
  h.writeUInt32LE(cdOffset, 16); // offset of central directory
  h.writeUInt16LE(0, 20); // comment length
  return h;
}

function buildZip(xml: Buffer): Buffer {
  const name = Buffer.from("[Content_Types].xml", "utf8");
  const nameLen = name.length;
  const local = localHeader(nameLen, xml.length);
  const data = xml;
  const cdOffset = local.length + name.length + data.length;
  const cd = cdHeader(nameLen, 0, xml.length);
  const cdSize = cd.length + nameLen;
  const e = eocd(cdSize, cdOffset);
  return Buffer.concat([local, name, data, cd, name, e]);
}

describe("Office file detection via Content_Types.xml", () => {
  it("detects docx from wordprocessingml", () => {
    const xml = Buffer.from(`<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>`);
    const zip = buildZip(xml);
    expect(sniffOfficeKind(zip)).toEqual({ ext: "docx", kind: "document" });
  });

  it("detects pptx from presentationml", () => {
    const xml = Buffer.from(`<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>`);
    const zip = buildZip(xml);
    expect(sniffOfficeKind(zip)).toEqual({ ext: "pptx", kind: "presentation" });
  });

  it("detects xlsx from spreadsheetml", () => {
    const xml = Buffer.from(`<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>`);
    const zip = buildZip(xml);
    expect(sniffOfficeKind(zip)).toEqual({ ext: "xlsx", kind: "spreadsheet" });
  });

  it("returns null for zip without Office content types", () => {
    const xml = Buffer.from("<Types />");
    const zip = buildZip(xml);
    expect(sniffOfficeKind(zip)).toBeNull();
  });

  it("returns null for non-zip buffer", () => {
    expect(sniffOfficeKind(Buffer.from([0x25, 0x50, 0x44, 0x46]))).toBeNull();
  });
});
