/**
 * Every lucide icon the app uses, wired so NativeWind classes set their colour
 * (e.g. className="text-secondary"), which keeps icons on theme in light and dark.
 */
import { cssInterop } from "nativewind";
import {
  Calendar,
  ChartColumn,
  Check,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  Delete,
  Fingerprint,
  House,
  Lock,
  Pencil,
  Plus,
  ReceiptText,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Store,
  Trash2,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react-native";

const icons = {
  Calendar,
  ChartColumn,
  Check,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  Delete,
  Fingerprint,
  House,
  Lock,
  Pencil,
  Plus,
  ReceiptText,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Store,
  Trash2,
  Wallet,
  X,
};

for (const icon of Object.values(icons) as LucideIcon[]) {
  cssInterop(icon, { className: { target: "style", nativeStyleToProp: { color: true, opacity: true } } });
}

export {
  Calendar,
  ChartColumn,
  Check,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  Delete,
  Fingerprint,
  House,
  Lock,
  Pencil,
  Plus,
  ReceiptText,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Store,
  Trash2,
  Wallet,
  X,
};
