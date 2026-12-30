import { MetadataRoute } from "next";
import { ALL_LAB_IDS as LAB_IDS } from "@/lib/catalog";

const BASE_URL = "https://kubeforge.kartikeytripathi.in";


export default function sitemap(): MetadataRoute.Sitemap {
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: BASE_URL,                     priority: 1.0,  changeFrequency: "weekly"  },
    { url: `${BASE_URL}/curriculum`,     priority: 0.9,  changeFrequency: "weekly"  },
    { url: `${BASE_URL}/progress`,       priority: 0.5,  changeFrequency: "monthly" },
    { url: `${BASE_URL}/settings`,       priority: 0.3,  changeFrequency: "monthly" },
    { url: `${BASE_URL}/privacy`,        priority: 0.2,  changeFrequency: "yearly"  },
    { url: `${BASE_URL}/tos`,           priority: 0.2,  changeFrequency: "yearly"  },
  ];

  const labRoutes: MetadataRoute.Sitemap = LAB_IDS.map((id) => ({
    url: `${BASE_URL}/lesson/${id}`,
    priority: 0.7,
    changeFrequency: "monthly" as const,
  }));

  return [...staticRoutes, ...labRoutes];
}
