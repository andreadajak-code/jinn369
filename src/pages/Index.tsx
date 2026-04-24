import { Suspense } from "react";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";

import Hero3DCarousel from "@/components/3d/Hero3DCarousel";
import HomeProductsShowcase from "@/components/HomeProductsShowcase";
import HomeProcessSteps from "@/components/HomeProcessSteps";
import ScrollReveal from "@/components/ScrollReveal";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Wand2 } from "lucide-react";

const Index = () => {
  return (
    <div className="min-h-screen overflow-x-hidden relative">
      <Header />
      <main className="relative z-10">
        {/* Hero */}
        <section className="min-h-screen flex items-center lg:px-4 pt-24 pb-12">
          <div className="container mx-auto grid lg:grid-cols-2 gap-8 items-center">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 1, delay: 0.2 }}
              className="relative h-[500px] lg:h-[600px] w-screen lg:w-full -mx-4 lg:mx-0 order-1 lg:order-2"
            >
              <Suspense fallback={null}>
                <Hero3DCarousel />
              </Suspense>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8 }}
              className="text-center lg:text-left px-4 lg:px-0 order-2 lg:order-1"
            >
              <h1 className="text-5xl md:text-7xl lg:text-8xl font-display mb-6 leading-tight">
                Wear your <span className="text-gradient-violet">imagination</span>
              </h1>
              <p className="text-lg md:text-xl text-muted-foreground max-w-2xl mx-auto lg:mx-0 mb-10">
                Jinn manifests your creative will into premium apparel. Dream it. Wear it.
              </p>
              <div className="flex flex-col sm:flex-row gap-4 justify-center lg:justify-start">
                <Link to="/shop" className="btn-primary inline-flex items-center justify-center gap-2">
                  <Wand2 className="w-4 h-4" /> Start Creating
                </Link>
              </div>
            </motion.div>
          </div>
        </section>

        {/* Scroll-driven 3D products showcase */}
        <HomeProductsShowcase />

        {/* 3D scrollytelling: 3 steps with cap front-and-center */}
        <HomeProcessSteps />

        {/* CTA to shop */}
        <section className="py-24 relative z-10">
          <div className="container mx-auto px-4">
            <ScrollReveal direction="scale" className="text-center">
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
