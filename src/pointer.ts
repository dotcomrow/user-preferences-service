const MAX_POINTER_DEPTH = 32;
const MAX_SEGMENT_LENGTH = 128;

export function parseJsonPointer(pointer: string): string[] {
  if (!pointer.startsWith("/")) {
    throw Object.assign(new Error("preference_path_must_be_json_pointer"), { statusCode: 400 });
  }
  const segments = pointer.slice(1).split("/").map((segment) => {
    if (/~(?:[^01]|$)/.test(segment)) {
      throw Object.assign(new Error("preference_path_has_invalid_escape"), { statusCode: 400 });
    }
    const decoded = segment.replace(/~1/g, "/").replace(/~0/g, "~");
    if (!decoded || decoded.length > MAX_SEGMENT_LENGTH || decoded.includes("\u0000")) {
      throw Object.assign(new Error("preference_path_segment_invalid"), { statusCode: 400 });
    }
    return decoded;
  });
  if (segments.length > MAX_POINTER_DEPTH) {
    throw Object.assign(new Error("preference_path_too_deep"), { statusCode: 400 });
  }
  return segments;
}
