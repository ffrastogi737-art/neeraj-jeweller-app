// Every module of the platform. Only "live" ones do anything; the rest are clearly marked Coming soon.
export type ModuleStatus = "live" | "soon";
export type Module = { id: string; label: string; path: string; status: ModuleStatus; group: string; summary: string };

const soon = (id: string, label: string, group: string, summary: string): Module =>
  ({ id, label, path: `/m/${id}`, status: "soon", group, summary });

export const MODULES: Module[] = [
  { id: "dashboard", label: "Master Dashboard", path: "/", status: "live", group: "Overview", summary: "Both businesses at a glance." },
  soon("ai-manager", "AI Marketing Manager", "Overview", "Plans marketing work and coordinates the specialist AI agents."),
  soon("agents", "AI Agent Activity", "Overview", "Shows what each AI agent is doing, with every step logged."),
  soon("approvals", "Approval Centre", "Overview", "Review and approve high-impact actions before anything is published."),

  { id: "catalogue", label: "Product Catalogue", path: "/products", status: "live", group: "Products", summary: "Products, photos and details for each business." },
  { id: "categories", label: "Categories", path: "/categories", status: "live", group: "Products", summary: "Categories and subcategories per business." },
  { id: "memory", label: "Product Memory", path: "/memory", status: "live", group: "Products", summary: "Verified facts, AI suggestions and missing details per product." },

  soon("content", "AI Content Studio", "Create", "Captions, hashtags and scripts written from verified product facts."),
  soon("image-edit", "Image Editing Studio", "Create", "Lighting and background fixes that never alter the jewellery itself."),
  soon("image-gen", "AI Image Generation", "Create", "Festive and promotional graphics, always labelled as AI-generated."),
  soon("video", "Video Production Studio", "Create", "Reels edited from real showroom footage."),

  soon("calendar", "Marketing Calendar", "Plan & publish", "Daily, weekly and festival planning."),
  soon("campaigns", "Campaign Manager", "Plan & publish", "Festival and occasion campaigns with approval gates."),
  soon("social", "Social Media Manager", "Plan & publish", "Instagram, Facebook and Google Business Profile publishing."),

  soon("analytics", "Analytics", "Insights", "Reach and engagement from official platform data only."),
  soon("competitors", "Competitor Intelligence", "Insights", "Trends from permitted public information."),
  soon("reports", "Weekly Reports", "Insights", "Per-business and combined weekly summaries."),

  soon("automation", "Automation Settings", "Settings", "What runs automatically and what needs your approval."),
  soon("accounts", "Connected Accounts", "Settings", "Each business connects its own social accounts."),
];

export const GROUPS = [...new Set(MODULES.map((m) => m.group))];
export const moduleById = (id: string) => MODULES.find((m) => m.id === id);
