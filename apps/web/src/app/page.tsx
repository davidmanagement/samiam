import { Landing } from "@samiam/ui";
import { redirect } from "next/navigation";
import { WelcomeVideo } from "@/components/welcome-video";
import { getCurrentContext } from "@/lib/server/session";

export default async function Home() {
  const ctx = await getCurrentContext();
  if (ctx) redirect("/dashboard");
  return (
    <Landing
      primaryCta={{ href: "/signup", label: "Create your account" }}
      secondaryCta={{ href: "#principles", label: "How we keep it honest" }}
      headerLink={{ href: "/login", label: "Log in" }}
      statusNote="Early access · 18+ · Free while in beta"
      heroMedia={<WelcomeVideo />}
    />
  );
}
