export type GimmickKind = "none" | "ball" | "doors" | "warps" | "carts" | "car";

export interface ArenaPalette {
  floor: string;
  floorAlt: string;
  border: string;
  hard: string;
  hardLight: string;
  soft: string;
  softLight: string;
  accent: string;
}

export interface ArenaDef {
  id: string;
  name: string;
  /** Short description of the place, shown in the lobby. */
  blurb: string;
  gimmick: GimmickKind;
  /**
   * Landmark hard blocks in the top-left quadrant, mirrored to the other three.
   * Coordinates are tiles; they work for both 15x13 and 21x13.
   */
  landmarks: readonly { x: number; y: number }[];
  palette: ArenaPalette;
  /** Labels for the tile set, used by the tile generator to pick shapes. */
  look: { hard: string; soft: string };
}

export const ARENAS: readonly ArenaDef[] = [
  {
    id: "castelo",
    name: "Colégio Castelo",
    blurb: "A arena inicial. Sem truques, só bomba.",
    gimmick: "none",
    landmarks: [],
    palette: {
      floor: "#c9b48a", floorAlt: "#bda77c", border: "#6e3b2a", hard: "#9a5b3f", hardLight: "#c07a52",
      soft: "#a47a46", softLight: "#d1a368", accent: "#3f6fb5",
    },
    look: { hard: "lockers", soft: "desk" },
  },
  {
    id: "quadra",
    name: "Quadra da Praça do Visconde",
    blurb: "A bola atravessa a quadra a cada 20 s e empurra as bombas.",
    gimmick: "ball",
    landmarks: [{ x: 3, y: 6 }],
    palette: {
      floor: "#3f8f5a", floorAlt: "#37804f", border: "#2b3a4a", hard: "#dcdcdc", hardLight: "#ffffff",
      soft: "#d2652d", softLight: "#f0904f", accent: "#f4f0e0",
    },
    look: { hard: "goalpost", soft: "cone" },
  },
  {
    id: "visconde",
    name: "Colégio Visconde",
    blurb: "As portas dos corredores abrem e fecham a cada 10 s.",
    gimmick: "doors",
    landmarks: [{ x: 4, y: 3 }],
    palette: {
      floor: "#8fa3b8", floorAlt: "#8397ad", border: "#3a4660", hard: "#e8e1cf", hardLight: "#fffaf0",
      soft: "#8a5a34", softLight: "#b47c4c", accent: "#d9443a",
    },
    look: { hard: "wall", soft: "books" },
  },
  {
    id: "rodo",
    name: "Praça do Rodo",
    blurb: "Dois pontos de ônibus levam você para o outro lado.",
    gimmick: "warps",
    landmarks: [{ x: 3, y: 3 }],
    palette: {
      floor: "#c2b9a3", floorAlt: "#b5ac95", border: "#4b5b3a", hard: "#2f6b34", hardLight: "#4f9a4a",
      soft: "#5f9a3a", softLight: "#86c25a", accent: "#e2c044",
    },
    look: { hard: "tree", soft: "bush" },
  },
  {
    id: "carol-e-ju",
    name: "Carol e Ju",
    blurb: "Carrinhos de compras descem os corredores empurrando tudo.",
    gimmick: "carts",
    landmarks: [{ x: 4, y: 3 }, { x: 4, y: 5 }],
    palette: {
      floor: "#e4dccb", floorAlt: "#d8cfbc", border: "#7b3b3b", hard: "#5a7fa8", hardLight: "#83a6cc",
      soft: "#b98a4e", softLight: "#dcae6e", accent: "#e65a4a",
    },
    look: { hard: "shelf", soft: "crate" },
  },
  {
    id: "extra",
    name: "Estacionamento do Extra",
    blurb: "Um carro passa por uma faixa a cada 25 s. Saia da frente!",
    gimmick: "car",
    landmarks: [{ x: 3, y: 3 }, { x: 3, y: 4 }],
    palette: {
      floor: "#5b5d63", floorAlt: "#53555a", border: "#2a2b30", hard: "#b03a3a", hardLight: "#d65a5a",
      soft: "#b0b6bf", softLight: "#d8dde4", accent: "#f2d03b",
    },
    look: { hard: "car", soft: "trolley" },
  },
];

export function arenaById(id: string): ArenaDef {
  const a = ARENAS.find((x) => x.id === id);
  if (!a) throw new Error(`unknown arena ${id}`);
  return a;
}
