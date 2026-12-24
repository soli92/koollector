import { useWindowDimensions } from "react-native";

import { sizeClass } from "./sizeClass";

export const useSizeClass = () => sizeClass(useWindowDimensions().width);
