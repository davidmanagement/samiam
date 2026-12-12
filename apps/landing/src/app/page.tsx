import { Landing } from "@samiam/ui";

const REPO = "https://github.com/davidmanagement/samiam";

export default function Page() {
  return (
    <Landing
      primaryCta={{ href: REPO, label: "Follow the build" }}
      secondaryCta={{ href: "#principles", label: "How we keep it honest" }}
      statusNote="In early development. The app isn't open to the public yet; watch the repository for the private beta."
    />
  );
}
