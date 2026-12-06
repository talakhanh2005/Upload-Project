import { detectAudioMime } from "./audio-signature.js";

describe("audio recording signature detection", () => {
  it.each([
    [Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), "audio/webm"],
    [Buffer.from([0, 0, 0, 0, 0x66, 0x74, 0x79, 0x70]), "audio/mp4"],
    [Buffer.from("OggS"), "audio/ogg"],
    [Buffer.from("RIFF0000WAVE"), "audio/wav"],
    [Buffer.from("caff0000"), "audio/x-caf"],
    [Buffer.from([0xff, 0xf1, 0x50, 0x80]), "audio/aac"],
    [Buffer.from("ID3"), "audio/mpeg"],
  ])("detects browser audio from its bytes", (bytes, expected) => {
    expect(detectAudioMime(bytes)).toBe(expected);
  });

  it("detects MP4 when a harmless leading box precedes ftyp", () => {
    expect(detectAudioMime(Buffer.from("00000000ftypM4A "))).toBe("audio/mp4");
  });

  it("rejects a MIME claim with no supported audio signature", () => {
    expect(detectAudioMime(Buffer.from("not audio"))).toBeNull();
  });
});
