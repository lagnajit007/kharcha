import { Image } from "react-native";

/**
 * Supplied Kharcha shield icon for compact in-app brand placements.
 */
export function KharchaMark({ size = 56 }: { size?: number }) {
  return (
    <Image
      accessible={false}
      source={require("../../../assets/images/icon.png")}
      resizeMode="contain"
      style={{ width: size, height: size }}
    />
  );
}
