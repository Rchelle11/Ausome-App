import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "LittleSteps — Child Development & Parent Support",
    short_name: "LittleSteps",
    description: "Track milestones, communication, routines and calm-down strategies for your child, with parent education and an AI assistant.",
    id: "/dashboard",
    start_url: "/dashboard",
    scope: "/",
    lang: "en",
    categories: ["health", "lifestyle", "education"],
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    background_color: "#FFF9F2",
    theme_color: "#9B83C9",
    orientation: "portrait",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icons/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
    shortcuts: [
      { name: "What to do now", short_name: "Help now", url: "/help-now", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "My Child", short_name: "My Child", url: "/my-child", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Daily journal", short_name: "Journal", url: "/tracker", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Find a Specialist", short_name: "Specialists", url: "/specialists", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
