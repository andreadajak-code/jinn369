import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ShoppingBag, Menu, X } from "lucide-react";
import jinnLogo from "@/assets/jinn-logo.svg";
import { useCart } from "@/lib/cart";

const leftLinks = [
  { name: "Home", href: "/" },
  { name: "Shop", href: "/shop" },
];
const rightLinks = [{ name: "Contact", href: "/contact" }];

const Header = () => {
  const location = useLocation();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const { totalItems, setIsOpen } = useCart();

  return (
    <header className="fixed top-0 left-0 right-0 z-50 glass-card border-b border-border/30">
      <div className="container mx-auto px-4">
        <div className="flex items-center justify-between h-20">
          <nav className="hidden md:flex items-center gap-8">
            {leftLinks.map((link) => (
              <Link
                key={link.name}
                to={link.href}
                className={`font-display text-sm uppercase tracking-widest transition-colors duration-300 ${
                  location.pathname === link.href ? "text-foreground" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {link.name}
              </Link>
            ))}
          </nav>

          <Link to="/" className="absolute left-1/2 -translate-x-1/2">
            <motion.img src={jinnLogo} alt="Jinn" className="h-12 w-auto" whileHover={{ scale: 1.05 }} transition={{ duration: 0.2 }} />
          </Link>

          <nav className="hidden md:flex items-center gap-8">
            {rightLinks.map((link) => (
              <Link
                key={link.name}
                to={link.href}
                className={`font-display text-sm uppercase tracking-widest transition-colors duration-300 ${
                  location.pathname === link.href ? "text-foreground" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {link.name}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-4">
            <button
              onClick={() => setIsOpen(true)}
              className="relative p-2 text-muted-foreground hover:text-foreground transition-colors"
              aria-label="Open cart"
            >
              <ShoppingBag className="w-5 h-5" />
              {totalItems > 0 && (
                <span className="absolute -top-1 -right-1 w-5 h-5 bg-jinn-ember text-xs font-bold rounded-full flex items-center justify-center text-foreground">
                  {totalItems}
                </span>
              )}
            </button>

            <button className="md:hidden p-2 text-foreground" onClick={() => setIsMenuOpen(!isMenuOpen)} aria-label="Toggle menu">
              {isMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </div>

      <AnimatePresence>
        {isMenuOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="md:hidden glass-card border-t border-border/30"
          >
            <nav className="container mx-auto px-4 py-6 flex flex-col gap-4">
              {[...leftLinks, ...rightLinks].map((link) => (
                <Link
                  key={link.name}
                  to={link.href}
                  onClick={() => setIsMenuOpen(false)}
                  className={`font-display text-lg uppercase tracking-widest py-2 ${
                    location.pathname === link.href ? "text-foreground" : "text-muted-foreground"
                  }`}
                >
                  {link.name}
                </Link>
              ))}
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
};

export default Header;
