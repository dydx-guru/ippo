import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Ippo",
    short_name: "Ippo",
    description: "Say what you have to do. Ippo shows you what to do now.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffc61a",
    theme_color: "#ffc61a",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
