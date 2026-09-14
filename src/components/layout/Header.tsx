import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ShoppingBag, Menu, X, Sparkles, User as UserIcon, LogOut, Shield, CreditCard } from "lucide-react";
import JinnLogo from "@/components/JinnLogo";
import { useCart } from "@/lib/cart";
import { useAuth } from "@/lib/auth";
import { useCredits } from "@/lib/credits";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const navLinks = [
  { name: "Home", href: "/" },
  { name: "Shop", href: "/shop" },
  { name: "Pricing", href: "/pricing" },
  { name: "Contact", href: "/contact" },
];

const Header = () => {
  const location = useLocation();
  const nav = useNavigate();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { totalItems, setIsOpen } = useCart();
  const { user, isAdmin, signOut } = useAuth();
  const { balance } = useCredits();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
        scrolled || isMenuOpen ? "glass-card border-b border-border/30" : "bg-transparent border-b border-transparent"
      }`}
    >
      <div className="container mx-auto px-4">
        <div className="relative flex items-center justify-between gap-2 h-20">
          {/* Left: page navigation (desktop/tablet) */}
          <div className="flex flex-1 min-w-0 items-center md:pr-16 lg:pr-24">
            <div id="header-left-slot" className="flex items-center min-w-[48px] md:min-w-0 md:mr-4" />
            <nav className="hidden md:flex items-center gap-4 lg:gap-8">
              {navLinks.map((link) => (
                <Link
                  key={link.name}
                  to={link.href}
                  className={`font-display text-xs lg:text-sm uppercase tracking-widest whitespace-nowrap transition-colors duration-300 ${
                    location.pathname === link.href ? "text-foreground" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {link.name}
                </Link>
              ))}
            </nav>
          </div>

          {/* Center: logo */}
          <Link
            to="/"
            className="absolute left-1/2 -translate-x-1/2 shrink-0"
            aria-label="Jinn home"
          >
            <motion.div whileHover={{ scale: 1.05 }} transition={{ duration: 0.2 }}>
              <JinnLogo className="h-16 md:h-[4.5rem] lg:h-20 w-auto" />
            </motion.div>
          </Link>

          {/* Right: credits + actions */}
          <div className="flex flex-1 min-w-0 items-center justify-end gap-2 md:gap-3 lg:gap-4 md:pl-16 lg:pl-24">
            {/* Credits badge for logged-in users */}
            {user && balance !== null && (
              <Link
                to="/pricing"
                className="hidden sm:inline-flex items-center gap-1.5 px-3 h-8 rounded-full bg-gradient-to-r from-jinn-ember/20 to-jinn-ember-glow/20 border border-jinn-ember/40 text-jinn-ember-glow hover:scale-105 transition-transform"
                title="Your credits — click to buy more"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span className="text-xs font-display font-bold tabular-nums">{balance.toLocaleString()}</span>
              </Link>
            )}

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

            {/* Auth: avatar dropdown OR sign in */}
            {user ? (
              <DropdownMenu>
                <DropdownMenuTrigger className="w-9 h-9 rounded-full bg-gradient-to-br from-jinn-violet to-jinn-ember flex items-center justify-center text-primary-foreground hover:scale-105 transition-transform">
                  <span className="text-xs font-bold uppercase">
                    {(user.user_metadata?.full_name?.[0] ?? user.email?.[0] ?? "U")}
                  </span>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel className="truncate">{user.email}</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => nav("/account")}>
                    <UserIcon className="w-4 h-4 mr-2" /> My account
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => nav("/pricing")}>
                    <CreditCard className="w-4 h-4 mr-2" /> Buy credits
                  </DropdownMenuItem>
                  {isAdmin && (
                    <DropdownMenuItem onClick={() => nav("/admin")}>
                      <Shield className="w-4 h-4 mr-2" /> Admin
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => signOut().then(() => nav("/"))}>
                    <LogOut className="w-4 h-4 mr-2" /> Sign out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <Link
                to="/auth"
                className="hidden sm:inline-flex items-center px-4 h-9 rounded-full bg-gradient-to-r from-jinn-violet to-jinn-violet-glow text-primary-foreground text-xs font-display uppercase tracking-wider hover:scale-105 transition-transform"
              >
                Sign in
              </Link>
            )}

            <button
              className="md:hidden p-2 text-foreground"
              onClick={() => setIsMenuOpen(!isMenuOpen)}
              aria-label="Toggle menu"
            >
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
              {navLinks.map((link) => (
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
              {!user && (
                <Link
                  to="/auth"
                  onClick={() => setIsMenuOpen(false)}
                  className="font-display text-lg uppercase tracking-widest py-2 text-primary"
                >Sign in</Link>
              )}
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
};

export default Header;
