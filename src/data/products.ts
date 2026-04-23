export type ProductId = "hoodie" | "tshirt" | "cap" | "bottle";

export interface ProductColor {
  name: string;
  hex: string;
}

export interface ProductDef {
  id: ProductId;
  name: string;
  price: number;
  description: string;
  modelUrl: string;
  sizes: string[];
  colors: ProductColor[];
  /** When true, the model uses its baked texture and the color picker is hidden. */
  disableColorTint?: boolean;
  /** Decal projection settings. */
  decalScale?: number;
  decalPosition?: [number, number, number];
  textureSettings?: {
    repeat?: [number, number];
    center?: [number, number];
    offset?: [number, number];
    flipX?: boolean;
  };
}

const APPAREL_COLORS: ProductColor[] = [
  { name: "Black", hex: "#111111" },
  { name: "White", hex: "#F0F0F0" },
  { name: "Smoke Grey", hex: "#6b7280" },
  { name: "Violet", hex: "#7c3aed" },
  { name: "Ember", hex: "#ff6a00" },
  { name: "Deep Purple", hex: "#4c1d95" },
  { name: "Mist", hex: "#cbd5e1" },
  { name: "Obsidian", hex: "#1a1a2e" },
  { name: "Cream", hex: "#f5f0e6" },
];

export const PRODUCTS: Record<ProductId, ProductDef> = {
  hoodie: {
    id: "hoodie",
    name: "Smokeless Hoodie",
    price: 89.0,
    description: "Heavyweight hoodie summoned from the smokeless fire. Wear your wish.",
    modelUrl: "/models/hoodie.glb",
    sizes: ["S", "M", "L", "XL", "XXL"],
    colors: APPAREL_COLORS,
    decalScale: 0.25,
    decalPosition: [0, 0.2, 0.15],
  },
  tshirt: {
    id: "tshirt",
    name: "Manifest Tee",
    price: 49.0,
    description: "Premium cotton tee. Manifest your style with a custom AI-generated print.",
    modelUrl: "/models/tshirt.glb",
    sizes: ["S", "M", "L", "XL", "XXL"],
    colors: APPAREL_COLORS,
    decalScale: 0.25,
    decalPosition: [0, 0.2, 0.15],
  },
  cap: {
    id: "cap",
    name: "Ember Cap",
    price: 34.0,
    description: "Structured cap with a baked textured finish — the canvas speaks for itself.",
    modelUrl: "/models/cap.glb",
    sizes: ["One Size"],
    colors: [],
    disableColorTint: true,
    decalScale: 0.15,
    decalPosition: [0, 0.05, 0.2],
  },
  bottle: {
    id: "bottle",
    name: "Genie Flask",
    price: 29.0,
    description: "Insulated stainless steel flask. Keep your potions cold for 24 hours.",
    modelUrl: "/models/bottle.glb",
    sizes: ["500ml"],
    colors: [
      { name: "Black", hex: "#111111" },
      { name: "White", hex: "#F0F0F0" },
    ],
    decalScale: 0.2,
    decalPosition: [0, 0.1, 0.15],
  },
};

export const PRODUCT_LIST: ProductDef[] = [PRODUCTS.hoodie, PRODUCTS.tshirt, PRODUCTS.cap, PRODUCTS.bottle];
