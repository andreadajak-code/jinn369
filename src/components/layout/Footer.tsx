import { Link } from "react-router-dom";
import jinnLogo from "@/assets/jinn-logo.svg";

const Footer = () => (
  <footer className="relative bg-card border-t border-border/30">
    <div className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-background to-transparent pointer-events-none" />
    <div className="container mx-auto px-4 pt-20 pb-10 relative z-10">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-12 mb-12">
        <div className="md:col-span-2">
          <Link to="/">
            <img src={jinnLogo} alt="Jinn" className="h-10 mb-6" />
          </Link>
          <p className="text-muted-foreground max-w-md">
            Manifest your creative will into reality. Premium apparel summoned from the smokeless fire.
          </p>
        </div>
        <div>
          <h4 className="font-display text-sm uppercase tracking-widest text-foreground mb-6">Navigate</h4>
          <ul className="space-y-3">
            <li><Link to="/" className="text-muted-foreground hover:text-foreground transition-colors">Home</Link></li>
            <li><Link to="/shop" className="text-muted-foreground hover:text-foreground transition-colors">Shop</Link></li>
            <li><Link to="/contact" className="text-muted-foreground hover:text-foreground transition-colors">Contact</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-border/30 pt-8 text-center">
        <p className="text-muted-foreground text-sm">© {new Date().getFullYear()} Jinn. All rights reserved.</p>
      </div>
    </div>
  </footer>
);

export default Footer;
