import { Suspense } from "react";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";

import Hero3DCarousel from "@/components/3d/Hero3DCarousel";
import HomeProductsShowcase from "@/components/HomeProductsShowcase";
import ScrollReveal from "@/components/ScrollReveal";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Sparkles, Wand2, Shirt } from "lucide-react";

const Index = () => {
  return (
    <div className="min-h-screen overflow-x-hidden relative">
      <Header />
      <main className="relative z-10">
        {/* Hero — centered, model + button only */}
        <section className="min-h-screen flex flex-col items-center justify-center px-4 pt-24 pb-12">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 1, delay: 0.2 }}
            className="relative h-[60vh] sm:h-[65vh] md:h-[70vh] w-screen sm:w-full max-w-none sm:max-w-5xl -mx-4 sm:mx-0"
          >
            <Suspense fallback={null}>
              <Hero3DCarousel />
            </Suspense>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.4 }}
            className="mt-6 relative z-20"
          >
            <Link to="/shop" className="btn-primary inline-flex items-center justify-center gap-2">
              <Wand2 className="w-4 h-4" /> Start Creating
            </Link>
          </motion.div>
        </section>

        {/* Scroll-driven 3D products showcase */}
        <HomeProductsShowcase />

        {/* Features — scroll-driven reveals */}
        <section className="py-24 relative z-10">
          <div className="container mx-auto px-4">
            <ScrollReveal direction="up" className="text-center mb-16">
              <h2 className="text-4xl md:text-5xl font-display mb-4">Three wishes, infinite designs</h2>
              <p className="text-muted-foreground max-w-2xl mx-auto">From thought to garment in seconds.</p>
            </ScrollReveal>
            <div className="grid md:grid-cols-3 gap-6">
              {[
                { icon: Wand2, title: "Imagine", desc: "Dream up any design — abstract, literal, surreal.", dir: "left" as const },
                { icon: Sparkles, title: "Manifest", desc: "Jinn conjures your wish.", dir: "up" as const },
                { icon: Shirt, title: "Preview & edit", desc: "Preview projected on the product in 3D with full editing options.", dir: "right" as const },
              ].map((f, i) => (
                <ScrollReveal key={f.title} direction={f.dir} delay={i * 0.05} className="glass-card p-8 rounded-lg">
                  <f.icon className="w-8 h-8 text-primary mb-4" />
                  <h3 className="text-xl font-display mb-2">{f.title}</h3>
                  <p className="text-muted-foreground text-sm">{f.desc}</p>
                </ScrollReveal>
              ))}
            </div>
            <ScrollReveal direction="scale" className="text-center mt-12">
              <Link to="/shop" className="btn-primary inline-flex items-center gap-2">
                Enter the Shop <Wand2 className="w-4 h-4" />
              </Link>
            </ScrollReveal>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
};

export default Index;
