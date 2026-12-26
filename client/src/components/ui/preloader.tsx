import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * The screen while the app starts. The steps of the start each show it, one after the other, so it does not
 * fade in: it has to look like one screen that stays. The bar is styled in globals.css.
 */
export function Preloader({ className, message = "Loading..." }: { className?: string; message?: string }) {
  return (
    <div role="status" className={cn("flex h-dvh w-full flex-col items-center justify-center bg-background px-6 text-center", className)}>
      {/* Black like the logo, so that nothing jumps when the picture arrives */}
      <div className="h-[72px] w-[72px] overflow-hidden rounded-2xl bg-black ring-1 ring-border">
        <Image unoptimized priority src="https://content-provider.pharmacollege.lk/app-icon/android-chrome-192x192.png" alt="" width={72} height={72} className="h-full w-full" />
      </div>
      <p className="mt-5 font-headline text-xl font-semibold text-foreground">SOS App</p>
      <p className="mt-0.5 text-sm text-muted-foreground">Ceylon Pharma College</p>
      <div aria-hidden className="mt-8 h-1 w-44 overflow-hidden rounded-full bg-primary/15">
        <div className="preloader-bar h-full w-2/5 rounded-full bg-primary" />
      </div>
      <p className="mt-4 text-sm text-muted-foreground">{message}</p>
    </div>
  );
}
