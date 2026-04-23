import { useState } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import MysticalBackground from "@/components/3d/MysticalBackground";

const Contact = () => {
  const [form, setForm] = useState({ name: "", email: "", message: "" });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    toast.success("Message sent! We'll get back to you soon.");
    setForm({ name: "", email: "", message: "" });
  };

  return (
    <div className="min-h-screen bg-background relative">
      <MysticalBackground />
      <Header />
      <main className="pt-20 relative z-10">
        <div className="px-5 md:px-12 lg:px-20 py-10 md:py-16 max-w-2xl mx-auto">
          <motion.h1
            className="text-4xl md:text-6xl font-display mb-4"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
          >
            Get in <span className="text-gradient-violet">Touch</span>
          </motion.h1>
          <motion.p
            className="text-muted-foreground text-base mb-10"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
          >
            Questions, custom orders, or just want to say hi? Send us a whisper.
          </motion.p>

          <motion.form
            onSubmit={handleSubmit}
            className="space-y-6 glass-card p-8 rounded-lg"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
          >
            <div>
              <label className="font-display uppercase text-xs tracking-widest block mb-2">Name</label>
              <input
                type="text"
                value={form.name}
                onChange={e => setForm({ ...form, name: e.target.value })}
                className="w-full bg-background/50 border border-border px-4 py-3 text-sm text-foreground focus:outline-none focus:border-primary transition-colors rounded"
                required
              />
            </div>
            <div>
              <label className="font-display uppercase text-xs tracking-widest block mb-2">Email</label>
              <input
                type="email"
                value={form.email}
                onChange={e => setForm({ ...form, email: e.target.value })}
                className="w-full bg-background/50 border border-border px-4 py-3 text-sm text-foreground focus:outline-none focus:border-primary transition-colors rounded"
                required
              />
            </div>
            <div>
              <label className="font-display uppercase text-xs tracking-widest block mb-2">Message</label>
              <textarea
                value={form.message}
                onChange={e => setForm({ ...form, message: e.target.value })}
                rows={5}
                className="w-full bg-background/50 border border-border px-4 py-3 text-sm text-foreground focus:outline-none focus:border-primary transition-colors resize-none rounded"
                required
              />
            </div>
            <button type="submit" className="btn-primary w-full">Send Message</button>
          </motion.form>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default Contact;
