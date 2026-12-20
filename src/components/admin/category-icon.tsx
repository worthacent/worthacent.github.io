import {
  Baby,
  BookOpen,
  Briefcase,
  Car,
  Dumbbell,
  Flower,
  Gamepad2,
  Gem,
  Gift,
  GraduationCap,
  HeartPulse,
  House,
  Laptop,
  Music,
  PawPrint,
  Plane,
  Shirt,
  ShoppingBag,
  Smartphone,
  Sofa,
  Sparkles,
  Tv,
  Utensils,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import type { CategoryIconKey } from "@/config/category-icons";

/** The fixed category icon set (config/category-icons.ts). Unknown or empty keys draw nothing. */
const ICONS: Record<CategoryIconKey, LucideIcon> = {
  "shopping-bag": ShoppingBag,
  shirt: Shirt,
  gem: Gem,
  sparkles: Sparkles,
  "heart-pulse": HeartPulse,
  laptop: Laptop,
  smartphone: Smartphone,
  tv: Tv,
  "gamepad-2": Gamepad2,
  house: House,
  sofa: Sofa,
  flower: Flower,
  wrench: Wrench,
  utensils: Utensils,
  dumbbell: Dumbbell,
  plane: Plane,
  car: Car,
  baby: Baby,
  "paw-print": PawPrint,
  "book-open": BookOpen,
  music: Music,
  gift: Gift,
  briefcase: Briefcase,
  "graduation-cap": GraduationCap,
};

export function CategoryIcon({ name, className }: { name?: string; className?: string }) {
  const Icon = name ? ICONS[name as CategoryIconKey] : undefined;
  return Icon ? <Icon aria-hidden="true" className={className} /> : null;
}
