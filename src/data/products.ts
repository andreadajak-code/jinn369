export type ProductId = "hoodie" | "tshirt" | "cap" | "bottle";

export interface ProductColor { name: string; hex: string; }

export interface ProductDef {
  id: ProductId;
  name: string;
  price: number;
  description: string;
  sizes: string[];
  colors: ProductColor[];
}

const APPAREL_COLORS: ProductColor[] = [
  { name: "Black", hex: "#231f20" },
  { name: "White", hex: "#ffffff" },
  { name: "Mint", hex: "#a7f3d0" },
  { name: "Purple", hex: "#7c3aed" },
  { name: "Cyan", hex: "#22d3ee" },
  { name: "Green", hex: "#22c55e" },
];

export const PRODUCTS: Record<ProductId, ProductDef> = {
  hoodie: {
    id: "hoodie", name: "Smokeless Hoodie", price: 89.0,
    description: "Heavyweight hoodie summoned from the smokeless fire. Wear your wish.",
    sizes: ["S", "M", "L", "XL", "XXL"], colors: APPAREL_COLORS,
  },
  tshirt: {
    id: "tshirt", name: "Manifest Tee", price: 49.0,
    description: "Premium cotton tee. Manifest your style with a custom AI-generated print.",
    sizes: ["S", "M", "L", "XL", "XXL"], colors: APPAREL_COLORS,
  },
  cap: {
    id: "cap", name: "Ember Cap", price: 34.0,
    description: "Structured cap with a baked textured finish — the canvas speaks for itself.",
    sizes: ["One Size"], colors: [],
  },
  bottle: {
    id: "bottle", name: "Genie Flask", price: 29.0,
    description: "Insulated stainless steel flask. Keep your potions cold for 24 hours.",
    sizes: ["500ml"],
    colors: [
      { name: "Black", hex: "#231f20" },
      { name: "White", hex: "#ffffff" },
    ],
  },
};

export const PRODUCT_LIST: ProductDef[] = [PRODUCTS.hoodie, PRODUCTS.tshirt, PRODUCTS.cap, PRODUCTS.bottle];
