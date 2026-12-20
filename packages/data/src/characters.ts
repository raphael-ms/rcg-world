export interface CharacterDef {
  index: number;
  id: CharacterId;
  name: string;
  nickname: string;
  /** Team colour, painted on the shoes. Used for HUD, tags and results. */
  color: string;
  /** The group's inside jokes: shown in a speech bubble when the character wins. */
  catchphrases: readonly string[];
}

export const CHARACTER_IDS = [
  "calebe",
  "rodrigo",
  "beto",
  "marcus",
  "almerindo",
  "raphael",
  "arthur",
  "guilherme",
  "hadam",
] as const;

export type CharacterId = (typeof CHARACTER_IDS)[number];

export const CHARACTERS: readonly CharacterDef[] = [
  { index: 0, id: "calebe", name: "Calebe", nickname: "Crad", color: "#e5483e", catchphrases: [] },
  { index: 1, id: "rodrigo", name: "Rodrigo", nickname: "Digowns", color: "#f2c230", catchphrases: [] },
  { index: 2, id: "beto", name: "Beto", nickname: "Ryuzaki", color: "#36c6e0", catchphrases: ["Bettttiiiiinnsss!"] },
  { index: 3, id: "marcus", name: "Marcus", nickname: "SukraN", color: "#4ccb5a", catchphrases: ["AAAAAAAAAAAAII", "Habeas Corpus!"] },
  { index: 4, id: "almerindo", name: "Almerindo", nickname: "KhyonN", color: "#f08a2c", catchphrases: ["Eu sou o Khyoooooooooon"] },
  { index: 5, id: "raphael", name: "Raphael", nickname: "Strancewise", color: "#a160e8", catchphrases: [] },
  { index: 6, id: "arthur", name: "Arthur", nickname: "Zarken e Bufallo Animal", color: "#ff6fae", catchphrases: ["Aaaaaarrrrgh, eu sou um búfalo animal!"] },
  { index: 7, id: "guilherme", name: "Guilherme", nickname: "Peppahype", color: "#b6e33a", catchphrases: ["Tá rotacionando"] },
  { index: 8, id: "hadam", name: "Hadam", nickname: "Herzog", color: "#3b6cf0", catchphrases: [] },
];

export function characterById(id: CharacterId): CharacterDef {
  const c = CHARACTERS.find((ch) => ch.id === id);
  if (!c) throw new Error(`unknown character ${id}`);
  return c;
}

/** Sprite sheet layout of the character atlas. */
export const SPRITE = {
  frameWidth: 24,
  frameHeight: 32,
  framesPerAnimation: 4,
  characterStride: 96,
  fps: 8,
  avatarSize: 32,
  avatarStride: 64,
} as const;

export const ANIMATIONS = [
  { key: "walk_down", loop: true },
  { key: "walk_up", loop: true },
  { key: "walk_left", loop: true },
  { key: "walk_right", loop: true },
  { key: "bomb", loop: false },
  { key: "victory", loop: true },
  { key: "defeat", loop: false },
] as const;

export type AnimationKey = (typeof ANIMATIONS)[number]["key"];
