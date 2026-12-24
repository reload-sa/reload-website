import type { MetadataRoute } from "next";

// Name, colours and icons used when Reload is saved to a phone's home screen.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Reload | ريلود",
    short_name: "Reload",
    description:
      "تطبيق جوال لموظف المبيعات، يشتغل فوق الـCRM حق شركتك. A mobile app for sales reps, on top of your company's CRM.",
    lang: "ar",
    dir: "rtl",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#5669e0",
    icons: [
      { src: "/brand/reload-icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/reload-icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/brand/reload-icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
