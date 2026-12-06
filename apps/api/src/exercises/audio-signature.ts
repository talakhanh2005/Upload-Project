export function detectAudioMime(bytes: Buffer): string | null {
  if (bytes.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3])))
    return "audio/webm";
  if (bytes.subarray(0, 64).indexOf(Buffer.from("ftyp")) >= 4)
    return "audio/mp4";
  if (bytes.subarray(0, 4).toString() === "OggS") return "audio/ogg";
  if (
    bytes.subarray(0, 4).toString() === "RIFF" &&
    bytes.subarray(8, 12).toString() === "WAVE"
  )
    return "audio/wav";
  if (bytes.subarray(0, 4).toString() === "caff") return "audio/x-caf";
  if (bytes[0] === 0xff && (bytes[1] & 0xf6) === 0xf0) return "audio/aac";
  if (
    bytes.subarray(0, 3).toString() === "ID3" ||
    (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)
  )
    return "audio/mpeg";
  return null;
}
