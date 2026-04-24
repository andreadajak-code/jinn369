import { Link } from "react-router-dom";
import jinnLogo from "@/assets/jinn-logo.svg";

const Footer = () => (
  <footer className="relative border-t border-border/30">
    <div className="container mx-auto px-4 pt-16 pb-10 relative z-10">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-12 mb-12 items-center text-center">
        <div className="flex justify-center md:justify-start">
          <p className="text-muted-foreground max-w-xs">
            Manifest your creative will into reality. Premium apparel summoned from the smokeless fire.
          </p>
        </div>
        <div className="flex justify-center">
          <Link to="/">
            <img src={jinnLogo} alt="Jinn" className="h-12" />
          </Link>
        </div>
        <div className="flex justify-center md:justify-end">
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
