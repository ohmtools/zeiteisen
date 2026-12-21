import { useId } from "react";
import { ChevronsUpDown } from "lucide-react";
import { cn } from "cn";
import { m } from "@/i18n";
import { Button } from "@/components/ui/button";

// The app's logo (`public/logo.svg`, inline so it is there without a fetch),
// first in the header: the glyph without a backdrop, cropped to it. Its ink
// is the text colour, lit from above on both grounds (the lighter end is on
// top); the shadow is fainter on the light one.
export function AppLogo({ className }: { className?: string }) {
  const id = useId();
  return (
    <svg aria-hidden viewBox="56 60 400 400" className={cn("size-7 shrink-0", className)}>
      <defs>
        <linearGradient
          id={`${id}ink`}
          gradientUnits="userSpaceOnUse"
          x1="0"
          y1="96"
          x2="0"
          y2="416"
        >
          <stop
            offset="0"
            stopColor="currentColor"
            className="[stop-opacity:0.8] dark:[stop-opacity:1]"
          />
          <stop offset="1" stopColor="currentColor" className="dark:[stop-opacity:0.86]" />
        </linearGradient>
        <linearGradient id={`${id}red`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#F04444" />
          <stop offset="1" stopColor="#C81E1E" />
        </linearGradient>
        <linearGradient id={`${id}orange`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FB923C" />
          <stop offset="1" stopColor="#EA580C" />
        </linearGradient>
        <linearGradient id={`${id}blue`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4C8DF6" />
          <stop offset="1" stopColor="#1D4ED8" />
        </linearGradient>
      </defs>
      <g transform="translate(0 6)">
        <g className="opacity-[0.14] dark:opacity-[0.32]" transform="translate(0 8)">
          <circle cx="256" cy="286" r="140" fill="none" stroke="#000000" strokeWidth="32" />
          <rect x="178" y="212" width="66" height="68" rx="14" />
          <rect x="178" y="292" width="66" height="68" rx="14" />
          <rect x="258" y="212" width="76" height="148" rx="14" />
        </g>
        <path d="M256 150V92" stroke={`url(#${id}ink)`} strokeWidth="24" />
        <circle cx="256" cy="286" r="140" fill="none" stroke={`url(#${id}ink)`} strokeWidth="32" />
        <circle cx="256" cy="88" r="30" fill={`url(#${id}red)`} />
        <rect x="178" y="212" width="66" height="68" rx="14" fill={`url(#${id}ink)`} />
        <rect x="178" y="292" width="66" height="68" rx="14" fill={`url(#${id}blue)`} />
        <rect x="258" y="212" width="76" height="148" rx="14" fill={`url(#${id}orange)`} />
      </g>
    </svg>
  );
}

// What the profile menu's trigger shows: the active profile's name and the
// up-down chevrons (the logo stands before it, `HeaderBrand`). Also the
// disabled look-alike App shows while the menu (deferred chunk) loads, so
// nothing shifts.
export function ProfileTriggerContent({ name }: { name: string }) {
  return (
    <>
      <span className="truncate font-semibold" title={name}>
        {name}
      </span>
      <ChevronsUpDown className="text-muted-foreground" />
    </>
  );
}

// A long name truncates instead of pushing the header's buttons over each
// other or off the screen: on phones `shrink` does it (buttons do not shrink by
// default), from compact on the shell keeps the brand's width, so the trigger
// is capped. 7rem on `short` screens: one row holds everything from 740px on.
export const PROFILE_TRIGGER =
  "-ml-2 h-9 min-w-0 shrink gap-2 px-2 text-sm compact:max-w-56 wide:max-w-80 short:max-w-28";

export function ProfileTriggerFallback({ name }: { name: string }) {
  return (
    <Button variant="ghost" className={PROFILE_TRIGGER} disabled aria-label={m.profile_menu()}>
      <ProfileTriggerContent name={name} />
    </Button>
  );
}
