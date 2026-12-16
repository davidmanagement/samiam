import { Landing } from "@samiam/ui";

// The GitHub Pages copy is a static mirror. The live app runs on Vercel, so every
// call to action points there. (Until Dec 16, 2026 this page still said the app
// "isn't open to the public yet" and sent visitors to the source repository.)
const APP = "https://samiam-gamma.vercel.app";

export default function Page() {
  return (
    <Landing
      primaryCta={{ href: `${APP}/signup`, label: "Create your account" }}
      secondaryCta={{ href: "#principles", label: "How we keep it honest" }}
      statusNote="Early access · 18+ · Free plan, no card needed"
      navLinks={[{ href: `${APP}/pricing`, label: "Pricing" }]}
      footerLinks={[
        { href: APP, label: "Open SamIAm" },
        { href: `${APP}/safety`, label: "Safety" },
        { href: `${APP}/contact`, label: "Contact" },
        { href: "https://humilitycode.github.io/", label: "The Humility Code" },
      ]}
    />
  );
}
