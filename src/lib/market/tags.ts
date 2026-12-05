/** Visual Search chips: kinds of place or service only. No health outcomes (docs/HEALTH.md). */
export type TagKey =
  | "gym"
  | "sauna"
  | "soak"
  | "float"
  | "recovery"
  | "labs"
  | "martial"
  | "skin";

export const VISUAL_TAGS: {
  key: TagKey;
  label: string;
  hint: string;
  kinds: string[];
  match: string[];
}[] = [
  { key: "gym", label: "Workout", hint: "Floor, PT, classes", kinds: ["gym"], match: ["gym", "hiit", "pt", "classes", "coaching"] },
  { key: "sauna", label: "Sauna", hint: "Heat, infrared, steam", kinds: ["sauna_studio", "korean_spa"], match: ["sauna", "infrared", "steam", "halo"] },
  { key: "soak", label: "Soak", hint: "Private tubs", kinds: ["bathhouse"], match: ["soak", "plunge"] },
  { key: "float", label: "Float", hint: "Rest tanks", kinds: ["float_lab"], match: ["float", "rest"] },
  { key: "recovery", label: "Cold & contrast", hint: "Cryo, plunge, contrast", kinds: [], match: ["cryo", "contrast", "compression", "plunge", "recovery"] },
  { key: "labs", label: "Labs", hint: "DEXA, scans", kinds: ["biotech"], match: ["labs", "dexa", "vo2", "iv", "hbot"] },
  { key: "martial", label: "Martial", hint: "Mat, belts", kinds: ["martial"], match: ["classes", "mat"] },
  { key: "skin", label: "Skin", hint: "Med spa", kinds: ["medspa"], match: ["facial", "skin", "laser"] },
];

export function placeMatchesTag(
  place: { kind: string; tags: string[] },
  key: string,
) {
  const tag = VISUAL_TAGS.find((t) => t.key === key);
  if (!tag) return place.tags.includes(key);
  if (tag.kinds.includes(place.kind)) return true;
  return place.tags.some((t) => tag.match.includes(t));
}
