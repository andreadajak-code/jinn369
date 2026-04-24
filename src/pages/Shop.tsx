import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ShoppingBag, Check } from "lucide-react";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import MysticalBackground from "@/components/3d/MysticalBackground";
import { ShopScene } from "@/components/3d/ShopScene";
import AIDesignGenerator from "@/components/shop/AIDesignGenerator";
import { Button } from "@/components/ui/button";
import { PRODUCTS, PRODUCT_LIST, type ProductId } from "@/data/products";
import { useCart } from "@/lib/cart";
import { toast } from "sonner";

const Shop = () => {
  const [selected, setSelected] = useState<ProductId>("hoodie");
  const product = PRODUCTS[selected];

  const [color, setColor] = useState<string>(() => product.colors[0]?.hex ?? "#231f20");
  const [size, setSize] = useState<string>(product.sizes[0]);
  const [design, setDesign] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);

  const { addItem } = useCart();

  const handleProductChange = (id: ProductId) => {
    setSelected(id);
    const p = PRODUCTS[id];
    setColor(p.colors[0]?.hex ?? "#231f20");
    setSize(p.sizes[0]);
    setQuantity(1);
  };

  const colorName = useMemo(
    () => product.colors.find((c) => c.hex === color)?.name,
    [product, color],
  );

  const handleAddToCart = () => {
    addItem({
      id: `${product.id}-${color}-${size}-${design ? design.slice(-12) : "blank"}`,
      name: product.name,
      price: product.price,
      size,
      color: colorName,
      quantity,
      image: design || "",
      designUrl: design || undefined,
    });
    toast.success(`${product.name} added to cart`);
  };

  return (
    <div className="min-h-screen bg-background overflow-x-hidden relative">
      <MysticalBackground />
      <Header />
      <main className="pt-28 pb-20 relative z-10">
        <div className="container mx-auto px-4">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="text-center mb-10"
          >
            <p className="text-primary font-display uppercase tracking-[0.3em] text-sm mb-4">The Atelier</p>
            <h1 className="font-display text-4xl md:text-6xl font-bold mb-4">
              <span className="text-gradient-violet">Manifest</span> Your Wear
            </h1>
            <p className="text-muted-foreground max-w-2xl mx-auto">
              Pick a canvas, summon a design with the Jinn, and watch it appear on premium apparel in real time.
            </p>
          </motion.div>

          {/* Product selector tabs */}
          <div className="flex justify-center mb-8">
            <div className="inline-flex rounded-full p-1 glass-card">
              {PRODUCT_LIST.map((p) => (
                <button
                  key={p.id}
                  onClick={() => handleProductChange(p.id)}
                  className={`px-5 py-2 rounded-full font-display uppercase tracking-widest text-xs transition-all ${
                    selected === p.id
                      ? "bg-gradient-to-r from-primary to-primary/70 text-primary-foreground shadow-glow-violet"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {p.name}
                </button>
              ))}
            </div>
          </div>

          {/* Main grid */}
          <div className="grid grid-cols-1 lg:grid-cols-[1fr,420px] gap-8 items-start">
            {/* 3D Viewer */}
            <motion.div
              key={selected}
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.4 }}
              className="relative h-[60vh] min-h-[500px] lg:sticky lg:top-28 rounded-2xl overflow-hidden glass-card"
            >
              <ShopScene
                onSelectProduct={(p) => handleProductChange(p)}
                selectedProduct={selected}
                isCustomizing={true}
                selectedColor={color}
                selectedDesign={design || undefined}
                designs={design ? { front: design, back: design } : undefined}
                activeZone="front"
                mode="customizing"
                hasUserInteracted={true}
              />
            </motion.div>

            {/* Right panel */}
            <div className="space-y-6">
              {/* Product info */}
              <div className="glass-card rounded-2xl p-6">
                <div className="flex items-start justify-between gap-4 mb-3">
                  <div>
                    <h2 className="font-display text-2xl font-semibold">{product.name}</h2>
                    <p className="text-muted-foreground text-sm mt-1">{product.description}</p>
                  </div>
                  <p className="font-display text-2xl text-gradient-ember whitespace-nowrap">
                    €{product.price.toFixed(2)}
                  </p>
                </div>

                {/* Color picker */}
                {product.colors.length > 0 && (
                  <div className="mt-5">
                    <p className="text-xs font-display uppercase tracking-widest text-muted-foreground mb-3">
                      Color {colorName ? `· ${colorName}` : ""}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {product.colors.map((c) => (
                        <button
                          key={c.hex}
                          onClick={() => setColor(c.hex)}
                          aria-label={c.name}
                          className={`w-9 h-9 rounded-full border-2 transition-all flex items-center justify-center ${
                            color === c.hex
                              ? "border-primary scale-110 shadow-glow-violet"
                              : "border-border/50 hover:border-primary/60"
                          }`}
                          style={{ background: c.hex }}
                        >
                          {color === c.hex && (
                            <Check
                              className="w-4 h-4"
                              style={{
                                color:
                                  c.hex === "#ffffff" || c.hex === "#f5f0e6" || c.hex === "#cbd5e1" || c.hex === "#d1d5db"
                                    ? "#000"
                                    : "#fff",
                              }}
                            />
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Size picker */}
                {product.sizes.length > 1 ? (
                  <div className="mt-5">
                    <p className="text-xs font-display uppercase tracking-widest text-muted-foreground mb-3">Size</p>
                    <div className="flex flex-wrap gap-2">
                      {product.sizes.map((s) => (
                        <button
                          key={s}
                          onClick={() => setSize(s)}
                          className={`min-w-[48px] px-3 h-10 rounded-lg border font-display text-sm transition-all ${
                            size === s
                              ? "border-primary bg-primary/10 text-foreground"
                              : "border-border/50 text-muted-foreground hover:text-foreground hover:border-primary/50"
                          }`}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="mt-5 text-xs font-display uppercase tracking-widest text-muted-foreground">
                    Size · {product.sizes[0]}
                  </p>
                )}

                {/* Quantity & Add */}
                <div className="mt-6 flex items-center gap-3">
                  <div className="flex items-center border border-border/50 rounded-lg">
                    <button
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      className="px-3 h-11 text-muted-foreground hover:text-foreground"
                    >
                      −
                    </button>
                    <span className="px-4 font-display">{quantity}</span>
                    <button
                      onClick={() => setQuantity((q) => q + 1)}
                      className="px-3 h-11 text-muted-foreground hover:text-foreground"
                    >
                      +
                    </button>
                  </div>
                  <Button variant="jinn" size="lg" className="flex-1" onClick={handleAddToCart}>
                    <ShoppingBag className="w-4 h-4" /> Add to Cart
                  </Button>
                </div>
              </div>

              {/* AI generator */}
              <AIDesignGenerator
                currentDesign={design}
                onDesignGenerated={setDesign}
                onClear={() => setDesign(null)}
              />
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default Shop;
