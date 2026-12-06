import { useState, type ComponentType } from "react";
import { View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { cssInterop } from "nativewind";

// Lets `className="fill-surface"` set the path fill, so the edge follows the theme token.
cssInterop(Path, { className: { target: false, nativeStyleToProp: { fill: true } } });
const TintedPath = Path as unknown as ComponentType<{ d: string; className?: string }>;

const TOOTH = 16; // width of one tooth; DESIGN.md §5.2 asks for 8 px teeth (height)
const DEPTH = 8;

/**
 * The torn-receipt bottom edge (DESIGN.md §5.2). Only on the payment detail sheet, the tag sheet
 * and the monthly recap card. Draw it right under a surface of the same colour.
 */
export function ReceiptEdge({ className = "fill-surface" }: { className?: string }) {
  const [width, setWidth] = useState(0);
  const teeth = Math.max(1, Math.ceil(width / TOOTH));
  let d = `M0 0 H${width} V0`;
  for (let i = teeth; i > 0; i--) {
    const x = i * TOOTH;
    d += ` L${x - TOOTH / 2} ${DEPTH} L${x - TOOTH} 0`;
  }
  d += " Z";
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{ height: DEPTH }}
    >
      {width > 0 && (
        <Svg width={width} height={DEPTH}>
          <TintedPath d={d} className={className} />
        </Svg>
      )}
    </View>
  );
}
