import { Landing } from "@samiam/ui";
import { FOOTER_LINKS } from "@/components/site-shell";
import { WelcomeVideo } from "@/components/welcome-video";
import { getCurrentContext } from "@/lib/server/session";

// The homepage renders for everyone, signed in or not (D-034). Login and sign-up still land on /dashboard.
export default async function Home() {
  const ctx = await getCurrentContext();
  return (
    <Landing
      primaryCta={{ href: "/signup", label: "Create your account" }}
      secondaryCta={{ href: "#principles", label: "How we keep it honest" }}
      headerLink={{ href: "/login", label: "Log in" }}
      statusNote="Early access · 18+ · Free plan, no card needed"
      navLinks={[{ href: "/pricing", label: "Pricing" }]}
      footerLinks={FOOTER_LINKS}
      heroMedia={<WelcomeVideo />}
      signedInCta={ctx ? { href: "/dashboard", label: "Go to your dashboard" } : undefined}
    />
  );
}
