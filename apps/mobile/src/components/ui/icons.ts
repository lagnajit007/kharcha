/**
 * Every lucide icon the app uses, wired so NativeWind classes set their colour
 * (e.g. className="text-secondary"), which keeps icons on theme in light and dark.
 */
import { cssInterop } from "nativewind";
import {
  ChartColumn,
  ChevronRight,
  CircleCheck,
  Delete,
  Fingerprint,
  House,
  Lock,
  Pencil,
  Plus,
  ReceiptText,
  Search,
  Settings,
  ShieldCheck,
  Smartphone,
  Trash2,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react-native";

const icons = {
  ChartColumn,
  ChevronRight,
  CircleCheck,
  Delete,
  Fingerprint,
  House,
  Lock,
  Pencil,
  Plus,
  ReceiptText,
  Search,
  Settings,
  ShieldCheck,
  Smartphone,
  Trash2,
  Wallet,
  X,
};

for (const icon of Object.values(icons) as LucideIcon[]) {
  cssInterop(icon, { className: { target: "style", nativeStyleToProp: { color: true, opacity: true } } });
}

export {
  ChartColumn,
  ChevronRight,
  CircleCheck,
  Delete,
  Fingerprint,
  House,
  Lock,
  Pencil,
  Plus,
  ReceiptText,
  Search,
  Settings,
  ShieldCheck,
  Smartphone,
  Trash2,
  Wallet,
  X,
};
