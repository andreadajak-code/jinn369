import { useEffect, useState } from "react";
import { Download, Share, X, Smartphone } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import adminIcon from "/admin-icon.png?url";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DECLINED_KEY = "admin_pwa_install_declined";
const SESSION_DISMISSED_KEY = "admin_pwa_install_session_dismissed";

const isStandalone = () =>
  window.matchMedia?.("(display-mode: standalone)").matches ||
  // @ts-ignore iOS Safari
  window.navigator.standalone === true;

const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window as any).MSStream;

const PWAInstallPrompt = () => {
  const [open, setOpen] = useState(false);
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const ios = isIOS();

  useEffect(() => {
    if (isStandalone()) return;
    if (localStorage.getItem(DECLINED_KEY) === "true") return;
    if (sessionStorage.getItem(SESSION_DISMISSED_KEY) === "true") return;

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
      setOpen(true);
    };
    window.addEventListener("beforeinstallprompt", handler);

    // iOS / browsers without beforeinstallprompt: show manual instructions
    const timer = setTimeout(() => {
      if (!isStandalone() && !deferred && ios) setOpen(true);
    }, 800);

    const installed = () => {
      setOpen(false);
      localStorage.setItem(DECLINED_KEY, "true");
    };
    window.addEventListener("appinstalled", installed);

    return () => {
      window.removeEventListener("beforeinstallprompt", handler);
      window.removeEventListener("appinstalled", installed);
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const install = async () => {
    if (!deferred) return;
    await deferred.prompt();
    const choice = await deferred.userChoice;
    if (choice.outcome === "accepted") {
      localStorage.setItem(DECLINED_KEY, "true");
    }
    setOpen(false);
    setDeferred(null);
  };

  const askLater = () => {
    sessionStorage.setItem(SESSION_DISMISSED_KEY, "true");
    setOpen(false);
  };

  const dontAskAgain = () => {
    localStorage.setItem(DECLINED_KEY, "true");
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && askLater()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <img src={adminIcon} alt="" width={56} height={56} className="rounded-2xl shadow-lg" />
            <div>
              <DialogTitle className="font-display text-xl">Install Jinn Admin</DialogTitle>
              <DialogDescription className="text-xs">Manage your store from your home screen.</DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-3 text-sm">
          <div className="flex items-start gap-3 p-3 rounded-xl bg-card/50">
            <Smartphone className="w-5 h-5 text-primary mt-0.5 shrink-0" />
            <div>
              <div className="font-medium">One tap to your store</div>
              <p className="text-xs text-muted-foreground">Launch the dashboard like a native app — full-screen, fast, distraction-free.</p>
            </div>
          </div>

          {ios && !deferred && (
            <div className="p-3 rounded-xl bg-card/50 space-y-2">
              <div className="font-medium flex items-center gap-2">
                <Share className="w-4 h-4" /> Install on iPhone / iPad
              </div>
              <ol className="text-xs text-muted-foreground space-y-1 list-decimal list-inside">
                <li>Tap the <strong>Share</strong> icon in Safari's toolbar.</li>
                <li>Choose <strong>Add to Home Screen</strong>.</li>
                <li>Tap <strong>Add</strong> in the top-right.</li>
              </ol>
            </div>
          )}
        </div>

        <DialogFooter className="flex-col sm:flex-col gap-2">
          {deferred && (
            <Button variant="jinn" className="w-full" onClick={install}>
              <Download className="w-4 h-4 mr-2" /> Install now
            </Button>
          )}
          <div className="flex gap-2 w-full">
            <Button variant="outline" className="flex-1" onClick={askLater}>
              Maybe later
            </Button>
            <Button variant="ghost" className="flex-1 text-muted-foreground" onClick={dontAskAgain}>
              <X className="w-4 h-4 mr-1" /> Don't ask again
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default PWAInstallPrompt;
