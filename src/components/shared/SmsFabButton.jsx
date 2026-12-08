import React, { useState } from "react";
import { MessageSquare } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

export default function SmsFabButton() {
  const [open, setOpen] = useState(false);

  return (
    <>
      {/* Floating Action Button */}
      <button
        onClick={() => setOpen(true)}
        title="Send SMS"
        className="fixed bottom-24 right-4 z-50 bg-primary text-primary-foreground shadow-lg rounded-full w-12 h-12 flex items-center justify-center hover:bg-primary/90 transition-colors"
        style={{ bottom: "calc(5.5rem + env(safe-area-inset-bottom))" }}
      >
        <MessageSquare className="w-5 h-5" />
      </button>

      {/* Credentials Dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-primary" /> SMS Factory Login
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <p className="text-muted-foreground text-xs">Use these credentials to log in and send SMS messages manually:</p>
            <div className="bg-muted rounded-lg p-3 space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Username</span>
                <span className="font-semibold">K&amp;M Auto Valet</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Password</span>
                <span className="font-semibold font-mono">Nicoleen@2025</span>
              </div>
            </div>
            <Button
              className="w-full"
              onClick={() => {
                window.open("https://smsfactory.co.za/app/#/Sending/SendMessage", "_blank");
                setOpen(false);
              }}
            >
              <MessageSquare className="w-4 h-4 mr-2" /> Open SMS Factory
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}